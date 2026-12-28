import type { ErrorRequestHandler } from "express";
import type { PoolClient } from "pg";
import { pool } from "../config/db.js";

export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function text(value: unknown, max = 100) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    value.includes("\0")
  )
    throw new Problem(400, "Invalid or missing text field");
  return value.trim();
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

export const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof Problem)
    return res.status(err.status).json({ error: err.message });
  if (err.code === "23505")
    return res.status(409).json({ error: "Record already exists" });
  if (err.type === "entity.parse.failed" || /^(22|23)/.test(err.code))
    return res.status(400).json({ error: "Invalid input" });
  if (err.status === 413) return res.sendStatus(413);
  console.error("API failure", err.code ?? err.name);
  res.sendStatus(500);
};
