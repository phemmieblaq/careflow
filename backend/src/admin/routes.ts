import { sendMail } from "../mail.js";
import { Router } from "express";
import { pool } from "../config/db.js";
import { text, Problem } from "../shared/http.js";

export const admin = Router();
admin.use((_req, res, next) => {
  if (!["admin", "super_admin"].includes(res.locals.user.role))
    return res.sendStatus(403);
  next();
});

admin.get("/directory", async (_req, res) => {
  const wards = await pool.query("SELECT * FROM wards ORDER BY name");
  const staff = await pool.query(
    "SELECT id,first_name,last_name,email,role,ward_id,is_active,created_at FROM users WHERE role IN ('hca','nurse')",
  );
  const patients = await pool.query(
    "SELECT * FROM patients ORDER BY patient_code",
  );
  res.json({ wards: wards.rows, staff: staff.rows, patients: patients.rows });
});

admin.post("/wards", async (req, res) => {
  const result = await pool.query(
    "INSERT INTO wards(name) VALUES($1) RETURNING *",
    [text(req.body?.name)],
  );
  res.status(201).json(result.rows[0]);
});

admin.patch("/wards/:id", async (req, res) => {
  const result = await pool.query(
    "UPDATE wards SET name=$1 WHERE id=$2 RETURNING *",
    [text(req.body?.name), req.params.id],
  );
  if (!result.rowCount) return res.sendStatus(404);
  res.json(result.rows[0]);
});

admin.patch("/staff/:id", async (req, res) => {
  const { wardId, active, role } = req.body ?? {};
  if (typeof active !== "boolean" || !["hca", "nurse"].includes(role))
    throw new Problem(400, "Supply active and a verified staff role");
  const result = await pool.query(
    `WITH previous AS (SELECT id,is_active FROM users WHERE id=$4 FOR UPDATE), changed AS (
       UPDATE users SET ward_id=$1,is_active=$2,role=$3,updated_at=now()
       WHERE id IN (SELECT id FROM previous) AND role IN ('hca','nurse') AND EXISTS(SELECT 1 FROM wards WHERE id=$1 AND is_active)
       RETURNING id,email
     ), cleared AS (UPDATE password_reset_tokens SET invalidated_at=now() WHERE user_id IN (SELECT id FROM changed) AND used_at IS NULL AND invalidated_at IS NULL), revoked AS (DELETE FROM sessions WHERE user_id IN (SELECT id FROM changed))
     SELECT changed.email,previous.is_active FROM changed JOIN previous USING(id)`,
    [text(wardId), active, role, req.params.id],
  );
  if (active && result.rowCount && !result.rows[0].is_active)
    void sendMail(result.rows[0].email, { kind: "approved" });
  res.sendStatus(result.rowCount ? 204 : 404);
});

admin.post("/patients", async (req, res) => {
  const { first, last, wardId, bed } = req.body ?? {};
  const result = await pool.query(
    `INSERT INTO patients(first_name,last_name,ward_id,bed)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [text(first), text(last), text(wardId), text(bed, 32)],
  );
  res.status(201).json(result.rows[0]);
});

admin.patch("/patients/:code", async (req, res) => {
  const { first, last, wardId, bed, status } = req.body ?? {};
  if (!["active", "discharged"].includes(status)) return res.sendStatus(400);
  const result = await pool.query(
    `UPDATE patients SET first_name=$1,last_name=$2,ward_id=$3,bed=$4,status=$5,updated_at=now()
     WHERE patient_code=$6 RETURNING *`,
    [
      text(first),
      text(last),
      text(wardId),
      text(bed, 32),
      status,
      req.params.code,
    ],
  );
  if (!result.rowCount) return res.sendStatus(404);
  res.json(result.rows[0]);
});
