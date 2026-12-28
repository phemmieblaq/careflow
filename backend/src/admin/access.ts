import { sendMail } from "../mail.js";
import { Router, type RequestHandler } from "express";
import { randomBytes, createHash } from "node:crypto";
import { pool } from "../config/db.js";
import { Problem, text, transaction } from "../shared/http.js";
import { emailAddress, passwordHash, logAccess } from "./bootstrap.js";

const digest = (code: string) =>
  createHash("sha256").update(code).digest("hex");
export const access = Router();
access.use((_req, res, next) => {
  if (res.locals.user.role !== "super_admin") return res.sendStatus(403);
  next();
});
access.get("/", async (_req, res) => {
  const admins = await pool.query(
    "SELECT id,first_name,last_name,email,is_active FROM users WHERE role='admin' ORDER BY email",
  );
  const invites = await pool.query(
    "SELECT id,email,expires_at FROM admin_invitations WHERE revoked_at IS NULL AND accepted_at IS NULL AND expires_at>now() ORDER BY expires_at",
  );
  const events = await pool.query(
    "SELECT l.id,l.created_at,l.action,l.target_email,u.email AS actor FROM admin_access_log l JOIN users u ON u.id=l.actor_id ORDER BY l.id DESC LIMIT 30",
  );
  const pending = await pool.query(
    "SELECT count(*)::int AS total FROM users WHERE role IN ('hca','nurse') AND NOT is_active AND ward_id IS NULL",
  );
  res.json({
    admins: admins.rows,
    invites: invites.rows,
    events: events.rows,
    pendingStaff: pending.rows[0].total,
  });
});
access.post("/invite", async (req, res) => {
  const email = emailAddress(req.body?.email);
  const code = randomBytes(32).toString("hex");
  await transaction(async (db) => {
    if (
      (await db.query("SELECT 1 FROM users WHERE lower(email)=$1", [email]))
        .rowCount
    )
      throw new Problem(
        409,
        "Use a separate email that has no existing account.",
      );
    await db.query(
      "UPDATE admin_invitations SET revoked_at=now() WHERE email=$1 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at<=now()",
      [email],
    );
    await db.query(
      "INSERT INTO admin_invitations(email,token_hash,invited_by,expires_at) VALUES($1,$2,$3,now()+interval '24 hours')",
      [email, digest(code), res.locals.user.id],
    );
    await logAccess(db, res.locals.user.id, "invite", email);
  });
  const emailed = await sendMail(email, { kind: "invite", code });
  res.status(201).json({ code, emailed });
});
access.post("/revoke", async (req, res) => {
  await transaction(async (db) => {
    const invite = await db.query(
      "UPDATE admin_invitations SET revoked_at=now() WHERE id=$1 AND accepted_at IS NULL AND revoked_at IS NULL RETURNING email",
      [text(req.body?.id)],
    );
    if (!invite.rowCount)
      throw new Problem(409, "Invitation is no longer pending.");
    await logAccess(db, res.locals.user.id, "revoke", invite.rows[0].email);
  });
  res.sendStatus(204);
});
access.post("/status", async (req, res) => {
  const { active, id } = req.body ?? {};
  if (typeof active !== "boolean") return res.sendStatus(400);
  await transaction(async (db) => {
    const user = await db.query(
      "UPDATE users SET is_active=$1,updated_at=now() WHERE id=$2 AND role='admin' AND is_active<>$1 RETURNING email",
      [active, text(id)],
    );
    if (!user.rowCount)
      throw new Problem(409, "Administrator unavailable or already updated.");
    await db.query(
      "UPDATE password_reset_tokens SET invalidated_at=now() WHERE user_id=$1 AND used_at IS NULL AND invalidated_at IS NULL",
      [id],
    );
    await db.query(
      "UPDATE admin_factors SET challenge_hash=NULL WHERE user_id=$1",
      [id],
    );
    await db.query("DELETE FROM sessions WHERE user_id=$1", [id]);
    await logAccess(
      db,
      res.locals.user.id,
      active ? "enable" : "disable",
      user.rows[0].email,
    );
  });
  res.sendStatus(204);
});

export const accept: RequestHandler = async (req, res) => {
  const { first, last, email, code, password } = req.body ?? {};
  const address = emailAddress(email);
  const hash = digest(text(code, 64));
  const eligible =
    "email=$1 AND token_hash=$2 AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>clock_timestamp()";
  const params = [address, hash];
  const invalid = new Problem(400, "Invalid or expired invitation.");
  if (
    !(
      await pool.query(
        "SELECT 1 FROM admin_invitations WHERE " + eligible,
        params,
      )
    ).rowCount
  )
    throw invalid;
  const passwordValue = await passwordHash(password);
  await transaction(async (db) => {
    const claimed = await db.query(
      "UPDATE admin_invitations SET accepted_at=now() WHERE " + eligible,
      params,
    );
    if (!claimed.rowCount) throw invalid;
    const user = await db.query(
      "INSERT INTO users(first_name,last_name,email,password_hash,role,is_active) VALUES($1,$2,$3,$4,'admin',true) RETURNING id",
      [text(first), text(last), address, passwordValue],
    );
    await logAccess(db, user.rows[0].id, "accept", address);
  });
  res.sendStatus(201);
};
