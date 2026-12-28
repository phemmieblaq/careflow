import type { AccountEmail } from "../email-template.js";
import { checkFactor } from "./mfa.js";
import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { pool } from "../config/db.js";
import { Problem, transaction, text } from "../shared/http.js";
import { sendMail } from "../mail.js";
import { verifyPassword, hashPassword } from "./password.js";
import { authenticate } from "./session.js";

export const recovery = Router();
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const invalid = () => new Problem(400, "Invalid or expired recovery code.");
const buckets = new Map<string, number>();
setInterval(() => buckets.clear(), 15 * 60 * 1000).unref();
function limited(key: string, limit: number) {
  const count = (buckets.get(key) ?? 0) + 1;
  buckets.set(key, count);
  return count > limit;
}
let working = 0;
async function bounded<T>(job: () => Promise<T>) {
  if (working >= 2) throw new Problem(429, "Try again shortly.");
  working++;
  try {
    return await job();
  } finally {
    working--;
  }
}
function event(
  db: PoolClient,
  user: string,
  actor: string | null,
  action: string,
) {
  return db.query(
    "INSERT INTO account_security_events(user_id,actor_id,action) VALUES($1,$2,$3)",
    [user, actor, action],
  );
}
async function issue(db: PoolClient, id: string, actor: string | null) {
  const code = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO password_reset_tokens(user_id,token_hash) VALUES($1,$2)",
    [id, digest(code)],
  );
  await event(db, id, actor, actor ? "assisted_reset" : "reset_requested");
  return code;
}
async function notify(id: string, email: string, message: AccountEmail) {
  if (!(await sendMail(email, message))) {
    await pool.query(
      "INSERT INTO account_security_events(user_id,action) VALUES($1,'delivery_failed')",
      [id],
    );
  }
}
async function requestReset(email: string) {
  const issued = await transaction(async (db) => {
    const {
      rows: [user],
    } = await db.query(
      "SELECT id,role FROM users WHERE email=$1 AND is_active AND role<>'super_admin'  FOR UPDATE",
      [email],
    );
    if (!user) return;
    const recent = await db.query(
      "SELECT 1 FROM password_reset_tokens WHERE user_id=$1 AND created_at>now()-interval '15 minutes' OFFSET 2 LIMIT 1",
      [user.id],
    );
    if (recent.rowCount) return;
    return {
      admin: user.role === "admin",
      id: user.id,
      code: await issue(db, user.id, null),
    };
  });
  if (issued)
    await notify(issued.id, email, {
      kind: "reset",
      code: issued.code,
      admin: issued.admin,
    });
}
recovery.post("/forgot-password", (req, res) => {
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  res.sendStatus(202);
  // Uniform response before account lookup and delivery.
  if (
    !email ||
    email.length > 100 ||
    limited("request:" + req.ip, 60) ||
    limited("email:" + digest(email), 3)
  )
    return;
  void requestReset(email).catch(() =>
    console.error("Recovery request failed"),
  );
});

export async function replace(
  db: PoolClient,
  id: string,
  next: unknown,
  action: string,
) {
  if (typeof next !== "string" || next.length < 15 || next.length > 128)
    throw new Problem(400, "Invalid password length.");
  const hash = await bounded(() => hashPassword(next));
  await db.query(
    "UPDATE users SET password_hash=$1,updated_at=now() WHERE id=$2",
    [hash, id],
  );
  await db.query(
    "UPDATE password_reset_tokens SET invalidated_at=now() WHERE user_id=$1 AND used_at IS NULL AND invalidated_at IS NULL",
    [id],
  );
  await db.query(
    "UPDATE admin_factors SET challenge_hash=NULL WHERE user_id=$1",
    [id],
  );
  await db.query("DELETE FROM sessions WHERE user_id=$1", [id]);
  await event(db, id, id, action);
}
export function confirmation(user: { id: string; email: string }) {
  void notify(user.id, user.email, { kind: "changed" }).catch(() =>
    console.error("Confirmation failed"),
  );
}

recovery.post("/reset-password", async (req, res) => {
  if (limited("reset:" + req.ip, 60)) return res.sendStatus(429);
  const { code, password } = req.body ?? {};
  if (typeof code !== "string" || !/^([a-f0-9]{64})$/.test(code))
    throw invalid();
  const user = await transaction(async (db) => {
    // Lock the account first so two codes cannot both change the password.
    const hash = digest(code);
    const {
      rows: [account],
    } = await db.query(
      `SELECT u.id,u.email,u.role FROM users u JOIN password_reset_tokens t ON t.user_id=u.id
     WHERE t.token_hash=$1 AND u.is_active AND u.role<>'super_admin' AND t.used_at IS NULL AND t.invalidated_at IS NULL AND t.expires_at>clock_timestamp() FOR UPDATE OF u`,
      [hash],
    );
    if (!account) throw invalid();
    if (
      account.role === "admin" &&
      !(await checkFactor(db, account.id, req.body.factor))
    )
      return null;
    const claimed = await db.query(
      `UPDATE password_reset_tokens SET used_at=clock_timestamp()
     WHERE token_hash=$1 AND used_at IS NULL AND invalidated_at IS NULL AND expires_at>clock_timestamp()`,
      [hash],
    );
    if (!claimed.rowCount) throw invalid();
    await replace(db, account.id, password, "password_reset");
    return account;
  });
  if (!user) throw invalid();
  confirmation(user);
  res.sendStatus(204);
});

recovery.use(authenticate);
recovery.get("/security", async (_req, res) => {
  const id = res.locals.user.id;
  const events = await pool.query(
    "SELECT action,created_at FROM account_security_events WHERE user_id=$1 ORDER BY id DESC LIMIT 15",
    [id],
  );
  const sessions = await pool.query(
    "SELECT expires_at,token_hash=$2 AS current FROM sessions WHERE user_id=$1 AND expires_at>now() ORDER BY expires_at DESC",
    [id, res.locals.hash],
  );
  res.json({ id, events: events.rows, sessions: sessions.rows });
});
recovery.post("/security", async (req, res) => {
  const { action, current, password, target, verified } = req.body ?? {};
  const actor = res.locals.user;
  if (!["assist", "change", "revoke"].includes(action))
    return res.sendStatus(400);
  if (limited("verify:" + actor.id, 10)) return res.sendStatus(429);
  const result = await transaction(async (db) => {
    const {
      rows: [account],
    } = await db.query(
      "SELECT id,email,password_hash,role FROM users WHERE id=$1 AND is_active FOR UPDATE",
      [actor.id],
    );
    if (
      !account ||
      typeof current !== "string" ||
      current.length > 128 ||
      !(await bounded(() => verifyPassword(current, account.password_hash)))
    )
      throw new Problem(403, "Confirm your current password.");
    if (action === "change") {
      if (current === password)
        throw new Problem(400, "Choose a different password.");
      await replace(db, actor.id, password, "password_changed");
      return { account };
    }
    const id = text(target);
    if (id !== actor.id) {
      const roles =
        account.role === "super_admin"
          ? ["hca", "nurse", "admin"]
          : account.role === "admin"
            ? ["hca", "nurse"]
            : [];
      if (!roles.length) throw new Problem(403, "Access denied.");
      const {
        rows: [recipient],
      } = await db.query(
        "SELECT email FROM users WHERE id=$1 AND is_active AND role=ANY($2::text[]) FOR UPDATE",
        [id, roles],
      );
      if (!recipient) throw new Problem(403, "Access denied.");
      if (action === "assist") {
        if (verified !== true) throw new Problem(400, "Verify staff identity.");
        const code = await issue(db, id, actor.id);
        return { code, email: recipient.email, id };
      }
    } else if (action === "assist")
      throw new Problem(403, "Use self-service recovery.");
    await db.query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2", [
      id,
      res.locals.hash,
    ]);
    await event(db, id, actor.id, "sessions_revoked");
    return {};
  });
  if (result.account) confirmation(result.account);
  if (result.code) {
    void notify(result.id, result.email, { kind: "assisted" }).catch(() =>
      console.error("Notification failed"),
    );
    return res.json({ code: result.code });
  }
  res.sendStatus(204);
});
