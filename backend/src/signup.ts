import { randomBytes, scrypt } from "node:crypto";
import type { RequestHandler } from "express";
import { pool } from "./config/db.js";

let hashing = 0;

export const signup: RequestHandler = async (req, res) => {
  const { first, last, email, role, password } = req.body ?? {};
  const validText = (value: unknown) =>
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 100 &&
    !value.includes("\0");
  if (
    !validText(first) ||
    !validText(last) ||
    !validText(email) ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    !["hca", "nurse"].includes(role) ||
    typeof password !== "string" ||
    password.length < 15 ||
    password.length > 128
  ) {
    res.sendStatus(400);
    return;
  }
  // Bound simultaneous memory-intensive password hashes.
  if (hashing >= 2) {
    res.sendStatus(429);
    return;
  }
  hashing++;
  try {
    const salt = randomBytes(16);
    const key = await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        salt,
        64,
        { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
        (err, result) => (err ? reject(err) : resolve(result)),
      ),
    );
    const hash = [
      "scrypt",
      131072,
      8,
      1,
      salt.toString("base64"),
      key.toString("base64"),
    ].join("$");
    await pool.query(
      `INSERT INTO users (first_name,last_name,email,password_hash,role,is_active)
 VALUES ($1,$2,$3,$4,$5,false) ON CONFLICT (email) DO NOTHING`,
      [first.trim(), last.trim(), email.trim().toLowerCase(), hash, role],
    );
    res.sendStatus(202);
  } catch {
    res.sendStatus(503);
  } finally {
    hashing--;
  }
};
