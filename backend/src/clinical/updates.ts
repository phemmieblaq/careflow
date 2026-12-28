import type { PoolClient } from "pg";
import { pool } from "../config/db.js";
export async function revision(
  ward: string,
  db: Pick<PoolClient, "query"> = pool,
) {
  return (
    (
      await db.query("SELECT revision FROM clinical_updates WHERE ward_id=$1", [
        ward,
      ])
    ).rows[0]?.revision ?? "0"
  );
}
export async function changed(db: PoolClient, ward: string) {
  await db.query(
    "INSERT INTO clinical_updates(ward_id) VALUES($1) ON CONFLICT(ward_id) DO UPDATE SET revision=clinical_updates.revision+1",
    [ward],
  );
}
export const waiting = new Map<string, Set<() => void>>();
export function wake(ward: string) {
  for (const signal of waiting.get(ward) ?? []) signal();
}
