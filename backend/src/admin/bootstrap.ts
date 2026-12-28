import { hashPassword } from "../auth/password.js";
import { Problem, text, transaction } from "../shared/http.js";
import type { PoolClient } from "pg";

export function emailAddress(value: unknown) {
  const email = text(value).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Problem(400, "Enter a valid work email.");
  return email;
}
export async function passwordHash(password: unknown) {
  if (
    typeof password !== "string" ||
    password.length < 15 ||
    password.length > 128
  )
    throw new Problem(400, "Use 15–128 characters for the password.");
  return hashPassword(password);
}
export async function logAccess(
  db: PoolClient,
  actor: string,
  action: string,
  email: string,
) {
  await db.query(
    "INSERT INTO admin_access_log(actor_id,action,target_email) VALUES($1,$2,$3)",
    [actor, action, email],
  );
}

export async function bootstrap(
  first: string,
  last: string,
  address: string,
  password: string,
) {
  const email = emailAddress(address);
  const hash = await passwordHash(password);
  return transaction(async (db) => {
    // Serialise the check and insert, including two simultaneous CLI invocations.
    await db.query("LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE");
    const existing = await db.query(
      "SELECT 1 FROM users WHERE role='super_admin' UNION ALL SELECT 1 FROM admin_access_log WHERE action='bootstrap'",
    );
    if (existing.rowCount)
      throw new Problem(409, "Super Admin setup has already been completed.");
    const result = await db.query(
      "INSERT INTO users(first_name,last_name,email,password_hash,role,is_active) VALUES($1,$2,$3,$4,'super_admin',true) ON CONFLICT(email) DO NOTHING RETURNING id",
      [text(first), text(last), email, hash],
    );
    if (!result.rowCount)
      throw new Problem(
        409,
        "That email is already registered. Use a separate verified address.",
      );
    await logAccess(db, result.rows[0].id, "bootstrap", email);
  });
}
