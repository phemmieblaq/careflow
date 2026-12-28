import { calculate } from "../clinical/news2.js";
import { changed, wake } from "../clinical/updates.js";
import { Router } from "express";
import type { PoolClient } from "pg";
import { pool } from "../config/db.js";
import { transaction, text, Problem } from "../shared/http.js";
import { raiseCase, progress } from "./cases.js";

import { shifts, shiftSnapshot } from "./shifts.js";
export const ward = Router();
ward.use((_req, res, next) => {
  const user = res.locals.user;
  if (!user.ward || !["hca", "nurse"].includes(user.role))
    return res.sendStatus(403);
  next();
});

ward.use("/shifts", shifts);
ward.get("/", async (_req, res) => {
  const { id, ward_id } = res.locals.user;
  const data = await transaction(async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const scope = " WHERE p.ward_id=$1 AND p.status='active'";
    const patients = await db.query(
      "SELECT p.* FROM patients p" + scope + " ORDER BY bed",
      [ward_id],
    );
    const staff = await db.query(
      "SELECT id,first_name,last_name,role FROM users WHERE ward_id=$1 AND is_active AND role IN ('hca','nurse')",
      [ward_id],
    );
    const observations = await db.query(
      "SELECT o.* FROM patient_obs o JOIN patients p USING(patient_id)" +
        scope +
        " ORDER BY observed_at DESC",
      [ward_id],
    );
    const cases = await db.query(
      `SELECT c.*, COALESCE((SELECT json_agg(to_jsonb(e)||jsonb_build_object('id',e.id::text) ORDER BY e.id) FROM escalation_events e
       WHERE e.escalation_id=c.escalation_id),'[]') AS events
       FROM escalations c JOIN patients p USING(patient_id)` + scope,
      [ward_id],
    );
    const notes = await db.query(
      "SELECT n.* FROM handover_notes n JOIN patients p USING(patient_id)" +
        scope +
        " AND (n.created_by=$2 OR n.recipient_id=$2) ORDER BY n.created_at DESC",
      [ward_id, id],
    );
    const drafts = await db.query(
      `SELECT p.patient_code,d.revision,d.note,d.source,d.event_id,d.updated_at
      FROM handover_drafts d JOIN patients p USING(patient_id)
      WHERE d.author_id=$1 AND d.ward_id=$2 AND p.ward_id=$2 AND p.status='active'
      ORDER BY d.updated_at DESC`,
      [id, ward_id],
    );
    return {
      drafts: drafts.rows,
      board: await shiftSnapshot(db, res.locals.user),
      patients: patients.rows,
      staff: staff.rows,
      observations: observations.rows,
      cases: cases.rows,
      notes: notes.rows,
    };
  });
  res.json(data);
});

async function patientId(
  db: PoolClient,
  code: unknown,
  wardId: string,
): Promise<string> {
  const {
    rows: [patient],
  } = await db.query(
    "SELECT patient_id FROM patients WHERE patient_code=$1 AND ward_id=$2 AND status='active' FOR UPDATE",
    [code, wardId],
  );
  if (!patient) throw new Problem(404, "Patient unavailable");
  return patient.patient_id;
}

ward.post("/preview", (req, res) => {
  res.json(calculate(req.body ?? {}));
});
ward.post("/patients/:code/observations", async (req, res) => {
  const user = res.locals.user;
  const { at, values, oxygen, consciousness, flag = false } = req.body ?? {};
  const score = calculate(req.body ?? {});
  if (
    !Number.isSafeInteger(at) ||
    at <= 0 ||
    at > Date.now() ||
    typeof flag !== "boolean"
  )
    throw new Problem(400, "Invalid observation");
  const observation = await transaction(async (db) => {
    const patient = await patientId(db, req.params.code, user.ward_id);
    const previous = (
      await db.query(
        "SELECT news2_score,observed_at FROM patient_obs WHERE patient_id=$1 ORDER BY observed_at DESC LIMIT 1",
        [patient],
      )
    ).rows[0];
    const late = previous && +previous.observed_at > at;
    const trend = late
      ? "Late entry · newer observations exist"
      : previous?.news2_score != null
        ? "Previous NEWS2 " +
          previous.news2_score +
          " at " +
          previous.observed_at.toISOString()
        : "";
    const result = await db.query(
      `INSERT INTO patient_obs(patient_id,recorded_by,observed_at,respiratory_rate,spo2,
       systolic_bp,pulse,temperature,supplemental_oxygen,consciousness,news2_score,news2_version,news2)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'RCP-2017-v1',$12) RETURNING *`,
      [
        patient,
        user.id,
        new Date(at),
        ...values,
        oxygen === "Yes",
        text(consciousness).toLowerCase().replace(" ", "_"),
        score.total,
        score,
      ],
    );
    const caseId = await raiseCase(
      db,
      patient,
      user.id,
      flag ? "Staff concern · review requested" : "",
      { score, id: result.rows[0].obs_id, trend },
    );
    await changed(db, user.ward_id);
    return { ...result.rows[0], caseId };
  });
  wake(user.ward_id);
  res.status(201).json(observation);
});

ward.post("/patients/:code/cases", async (req, res) => {
  const user = res.locals.user;
  const id = await transaction(async (db) => {
    const result = await raiseCase(
      db,
      await patientId(db, req.params.code, user.ward_id),
      user.id,
      text(req.body?.reason, 4000),
    );
    await changed(db, user.ward_id);
    return result;
  });
  wake(user.ward_id);
  res.status(201).json({ id });
});
ward.post("/cases/:id/events", progress);

ward.post("/patients/:code/handovers", async (req, res) => {
  const user = res.locals.user;
  const {
    recipientId,
    note,
    drafted = false,
    operation = "send",
    revision = null,
  } = req.body ?? {};
  if (
    typeof drafted !== "boolean" ||
    !["save", "discard", "send"].includes(operation)
  )
    return res.sendStatus(400);
  const result = await transaction(async (db) => {
    const patient = await patientId(db, req.params.code, user.ward_id);
    const key = [user.id, user.ward_id, patient];
    const existing = (
      await db.query(
        "SELECT revision FROM handover_drafts WHERE author_id=$1 AND ward_id=$2 AND patient_id=$3 FOR UPDATE",
        key,
      )
    ).rows[0];
    if ((existing?.revision ?? null) !== revision)
      throw new Problem(409, "Draft changed. Reopen before continuing.");
    const remove = () =>
      db.query(
        "DELETE FROM handover_drafts WHERE author_id=$1 AND ward_id=$2 AND patient_id=$3",
        key,
      );
    if (operation === "discard") {
      await remove();
      return { discarded: true };
    }
    if (drafted) {
      const latest = (
        await db.query(
          "SELECT obs_id FROM patient_obs WHERE patient_id=$1 ORDER BY observed_at DESC LIMIT 1",
          [patient],
        )
      ).rows[0];
      const event = (
        await db.query(
          "SELECT max(e.id) AS id FROM escalation_events e JOIN escalations c USING(escalation_id) WHERE c.patient_id=$1",
          [patient],
        )
      ).rows[0];
      if (
        !latest ||
        req.body.source !== latest.obs_id ||
        req.body.eventId !== event.id
      )
        throw new Problem(409, "Refresh and regenerate this handover");
    }

    if (operation === "save") {
      const saved = await db.query(
        `INSERT INTO handover_drafts(author_id,ward_id,patient_id,note,source,event_id)
      VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(author_id,ward_id,patient_id)
      DO UPDATE SET note=excluded.note,source=excluded.source,event_id=excluded.event_id,
      revision=gen_random_uuid(),updated_at=now() RETURNING revision`,
        [
          ...key,
          text(note, 8000),
          drafted ? req.body.source : null,
          drafted ? req.body.eventId : null,
        ],
      );
      return saved.rows[0];
    }
    const sent = await db.query(
      `INSERT INTO handover_notes(patient_id,created_by,recipient_id,note,drafted)
       SELECT $1,$2,id,$3,$4 FROM users WHERE id=$5 AND id<>$2 AND is_active
       AND ward_id=$6 AND role IN ('hca','nurse') RETURNING handover_id`,
      [
        patient,
        user.id,
        text(note, 8000),
        drafted,
        text(recipientId),
        user.ward_id,
      ],
    );

    if (!sent.rowCount)
      throw new Problem(400, "Select an active ward colleague");
    if (existing) await remove();
    await changed(db, user.ward_id);
    return sent.rows[0];
  });
  if (operation === "send") wake(user.ward_id);
  res.status(operation === "send" ? 201 : 200).json(result);
});
ward.post("/handovers/:id/review", async (req, res) => {
  const user = res.locals.user;
  await transaction(async (db) => {
    const result = await db.query(
      `UPDATE handover_notes n SET reviewed_at=now(),updated_at=now()
     FROM patients p WHERE p.patient_id=n.patient_id AND p.ward_id=$1 AND p.status='active'
     AND n.recipient_id=$2 AND n.handover_id=$3 AND reviewed_at IS NULL`,
      [user.ward_id, user.id, req.params.id],
    );
    if (!result.rowCount) throw new Problem(404, "Handover unavailable");
    await changed(db, user.ward_id);
  });
  wake(user.ward_id);
  res.sendStatus(204);
});
