import { createHash, randomBytes } from "node:crypto";
import { verifyPassword } from "./password.js";
import type { RequestHandler } from "express";
import { pool } from "../config/db.js";

const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
import { transaction } from "../shared/http.js";
import { beginFactor, checkFactor, challengeDigest } from "./mfa.js";
import type { PoolClient } from "pg";
async function session(db: PoolClient, id: string) {
  const token = randomBytes(32).toString("hex");
  const result = await db.query(
    "INSERT INTO sessions VALUES($1,$2,now()+interval '8 hours') RETURNING expires_at",
    [digest(token), id],
  );
  return { token, expiresAt: result.rows[0].expires_at };
}
let verifying = 0;

export const login: RequestHandler = async (req, res) => {
  const { challenge, factor } = req.body ?? {};
  if (typeof challenge === "string" && /^[a-f0-9]{64}$/.test(challenge)) {
    const result = await transaction(async (db) => {
      const {
        rows: [user],
      } = await db.query(
        "SELECT u.id FROM users u JOIN admin_factors f ON f.user_id=u.id WHERE f.challenge_hash=$1 AND u.is_active AND u.role IN ('admin','super_admin') FOR UPDATE OF u",
        [challengeDigest(challenge)],
      );
      if (!user) return null;
      const verified = await checkFactor(db, user.id, factor, challenge);
      if (!verified) return null;
      return { ...(await session(db, user.id)), ...verified };
    });
    if (!result) return res.sendStatus(401);
    return res.json(result);
  }
  const { email, password } = req.body ?? {};
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    password.length > 128
  )
    return res.sendStatus(400);
  if (verifying >= 2) return res.sendStatus(429);
  verifying++;
  try {
    const {
      rows: [user],
    } = await pool.query(
      "SELECT id,password_hash,is_active FROM users WHERE email=$1",
      [email.trim().toLowerCase()],
    );
    // Match the existing signup format and perform comparable work for unknown users.
    const valid = await verifyPassword(password, user?.password_hash);
    if (!valid || !user?.is_active) return res.sendStatus(401);
    const result = await transaction(async (db) => {
      const {
        rows: [account],
      } = await db.query(
        "SELECT role,email FROM users WHERE id=$1 AND is_active AND password_hash=$2 FOR UPDATE",
        [user.id, user.password_hash],
      );
      if (!account) return null;
      if (["admin", "super_admin"].includes(account.role))
        return beginFactor(db, user.id, account.email);
      return session(db, user.id);
    });
    if (!result) return res.sendStatus(401);
    res.status("challenge" in result ? 202 : 200).json(result);
  } finally {
    verifying--;
  }
};

export const authenticate: RequestHandler = async (req, res, next) => {
  const token = req
    .get("authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  if (!token) return res.sendStatus(401);
  res.locals.hash = digest(token);
  const {
    rows: [user],
  } = await pool.query(
    `SELECT u.id,u.first_name,u.last_name,u.preferences,u.feed_seen_at,u.role,u.ward_id,w.name AS ward
     FROM sessions s JOIN users u ON u.id=s.user_id
     LEFT JOIN wards w ON w.id=u.ward_id AND w.is_active
     WHERE s.token_hash=$1 AND s.expires_at>now() AND u.is_active`,
    [res.locals.hash],
  );
  if (!user) return res.sendStatus(401);
  res.locals.user = user;
  next();
};
