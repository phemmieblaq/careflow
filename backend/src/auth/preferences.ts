import type { RequestHandler } from "express";
import { pool } from "../config/db.js";

const keys = new Set([
  "dark",
  "large",
  "contrast",
  "quiet",
  "collapsed",
  "alerts",
  "handovers",
]);

export const preferences: RequestHandler = async (req, res) => {
  const { options, seen } = req.body ?? {};
  if (seen === true) {
    await pool.query("UPDATE users SET feed_seen_at=now() WHERE id=$1", [
      res.locals.user.id,
    ]);
  } else {
    if (
      !options ||
      typeof options !== "object" ||
      Array.isArray(options) ||
      Object.entries(options).some(
        ([k, v]) => !keys.has(k) || typeof v !== "boolean",
      )
    )
      return res.sendStatus(400);
    await pool.query(
      "UPDATE users SET preferences=preferences || $1::jsonb WHERE id=$2",
      [JSON.stringify(options), res.locals.user.id],
    );
  }
  res.sendStatus(204);
};
