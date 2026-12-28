// Local development only. Pipe into the backend container as described in README.
import { randomBytes, scryptSync } from "node:crypto";
import { pool } from "./src/config/db.ts";

const wards = [
  ["Astley Court", "Astkey court", "Maya Ellis", "Amara Patel"],
  ["Hathor", "Hathor ward", "Noah Reed", "Grace Kim"],
  ["Olive", "Olive ward", "Zara Cole", "Daniel Okafor"],
  ["Vega", "Vega ward", "Ethan Brooks", "Leila Ahmed"],
  ["Mayflower", "Mayflower ward", "Ruby Morgan", "James Chen"],
];

const db = await pool.connect();
const accounts = [];
try {
  await db.query("BEGIN");
  for (const [name, legacy, hca, nurse] of wards) {
    const existing = await db.query(
      "SELECT id FROM wards WHERE lower(trim(name)) IN (lower($1),lower($2)) FOR UPDATE",
      [name, legacy],
    );
    if (existing.rowCount > 1) throw Error("Ambiguous ward: " + name);
    const ward = existing.rowCount
      ? await db.query("UPDATE wards SET name=$1 WHERE id=$2 AND is_active RETURNING id",
          [name, existing.rows[0].id])
      : await db.query("INSERT INTO wards(name) VALUES($1) RETURNING id", [name]);
    if (!ward.rowCount) throw Error("Inactive ward: " + name);

    for (const [role, person] of [["hca", hca], ["nurse", nurse]]) {
      const [first, last] = person.split(" ");
      const email = (first + "." + last).toLowerCase() + "@careflow.test";
      const password = randomBytes(20).toString("base64url");
      const salt = randomBytes(16);
      const key = scryptSync(password, salt, 64, {
        N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024,
      });
      const hash = ["scrypt", 131072, 8, 1, salt.toString("base64"), key.toString("base64")].join("$");
      const result = await db.query(
        `INSERT INTO users(first_name,last_name,email,password_hash,role,ward_id,is_active)
         VALUES($1,$2,$3,$4,$5,$6,true) ON CONFLICT(email) DO NOTHING`,
        [first, last, email, hash, role, ward.rows[0].id],
      );
      if (result.rowCount) accounts.push({ward:name, role, email, password});
    }
  }
  await db.query("COMMIT");
  process.stdout.write(JSON.stringify(accounts, null, 2));
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  db.release();
  await pool.end();
}
