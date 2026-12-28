import { pool } from "./dist/config/db.js";
import { hashPassword } from "./dist/auth/password.js";
import assert from "node:assert/strict";
const size = Number(process.env.LOAD_USERS);
assert.equal(process.env.DB_NAME, "careflow_load");
assert.equal(process.env.DB_HOST, "db");
assert.ok(Number.isInteger(size) && size >= 2 && size <= 40 && size % 2 === 0);
const hash = await hashPassword(process.env.LOAD_PASSWORD);
const result = await pool.query(`
  INSERT INTO users(first_name,last_name,email,password_hash,role,is_active,ward_id)
  SELECT 'Synthetic', 'Staff ' || n, 'staff' || n || '@load.test', $1,
         CASE WHEN n % 2 = 1 THEN 'hca' ELSE 'nurse' END, true, w.id
    FROM generate_series(1,$2::int) n CROSS JOIN wards w WHERE w.name='Demo Ward 3'
`, [hash, size]);
assert.equal(result.rowCount, size);
await pool.end();
