import { waiting, wake, revision } from "../clinical/updates.js";
import { Router } from "express";
import type { PoolClient } from "pg";
import { pool } from "../config/db.js";
import { Problem, transaction, text } from "../shared/http.js";

type Actor = { id: string; ward_id: string; role: string };
const active =
  "SELECT id,label,started_at,revision FROM shifts WHERE ward_id=$1 AND ended_at IS NULL";
export async function shiftSnapshot(db: PoolClient, user: Actor) {
  const ward = user.ward_id;
  const shift = (await db.query(active, [ward])).rows[0] ?? null;
  const hca = user.role === "hca" ? user.id : null;
  const params = [shift?.id, hca, ward];
  const assignments = shift
    ? (
        await db.query(
          `SELECT p.patient_code AS patient,a.hca_id FROM patient_assignments a JOIN patients p USING(patient_id)
 WHERE a.shift_id=$1 AND ($2::uuid IS NULL OR a.hca_id=$2) AND p.ward_id=$3 AND p.status='active' ORDER BY p.bed`,
          params,
        )
      ).rows
    : [];
  const tasks = shift
    ? (
        await db.query(
          `SELECT t.id,p.patient_code AS patient,t.hca_id,t.title,t.priority,t.due_at,t.status
 FROM care_tasks t JOIN patients p USING(patient_id)
 WHERE t.shift_id=$1 AND ($2::uuid IS NULL OR t.hca_id=$2) AND p.ward_id=$3 AND p.status='active'
 ORDER BY t.status='Reviewed',t.status='Completed',t.due_at,t.id`,
          params,
        )
      ).rows
    : [];
  const events = (
    await db.query(
      `SELECT e.id,e.created_at,e.action,p.patient_code AS patient,concat(u.first_name,' ',u.last_name) AS actor
 FROM task_events e JOIN shifts s ON s.id=e.shift_id JOIN users u ON u.id=e.actor_id
 LEFT JOIN patients p ON p.patient_id=e.patient_id
 WHERE s.ward_id=$1 AND ($2::uuid IS NULL OR e.recipient_id=$2)
 AND (e.patient_id IS NULL OR (p.ward_id=$1 AND p.status='active'))
 ORDER BY e.id DESC LIMIT 30`,
      [ward, hca],
    )
  ).rows;
  const outside =
    shift && !hca
      ? (
          await db.query(
            `SELECT count(*)::int AS total FROM care_tasks t JOIN patients p USING(patient_id)
 WHERE t.shift_id=$1 AND t.status<>'Reviewed' AND (p.ward_id<>$2 OR p.status<>'active')`,
            [shift.id, ward],
          )
        ).rows[0].total
      : 0;
  return {
    clinicalRevision: await revision(ward, db),
    shift,
    assignments,
    tasks,
    events,
    outside,
  };
}

export const shifts = Router();
// Short, authenticated long polls. No patient data travels over the change signal.

shifts.get("/changes", async (req, res) => {
  const ward = res.locals.user.ward_id;
  const listeners = waiting.get(ward) ?? new Set<() => void>();
  waiting.set(ward, listeners);
  const finish = (changed = true) => {
    if (!listeners.delete(finish)) return;
    clearTimeout(timer);
    if (!listeners.size) waiting.delete(ward);
    if (!res.destroyed) res.sendStatus(changed ? 200 : 204);
  };
  const timer = setTimeout(() => finish(false), 8000);
  listeners.add(finish);
  res.on("close", () => finish(false));
  try {
    const {
      rows: [s],
    } = await pool.query(active, [ward]);
    if (
      req.query.cursor !==
      (s ? s.id + "." + s.revision : "none") + "." + (await revision(ward))
    )
      finish();
  } catch {
    finish(false);
  }
});

shifts.post("/", async (req, res) => {
  const { id, ward_id: ward, role }: Actor = res.locals.user;
  const b = req.body ?? {};
  const op = b.op;
  if (role !== "nurse" && op !== "complete")
    throw new Problem(403, "Nurse access required");
  if (op === "complete" && role !== "hca")
    throw new Problem(403, "Only the assigned HCA can complete this task");
  await transaction(async (db) => {
    // Serialize allocation, completion and handover across the entire ward.
    await db.query("SELECT id FROM wards WHERE id=$1 FOR UPDATE", [ward]);
    if (
      !(
        await db.query(
          "SELECT id FROM users WHERE id=$1 AND role=$2 AND is_active AND ward_id=$3 FOR SHARE",
          [id, role, ward],
        )
      ).rowCount
    )
      throw new Problem(403, "Access changed");
    const {
      rows: [s],
    } = await db.query(active, [ward]);
    const conflict = () =>
      new Problem(
        409,
        "The shift changed. Check the latest assignments and try again.",
      );
    async function event(
      shift: string,
      action: string,
      patient?: string,
      hca?: string,
      task?: string,
    ) {
      await db.query(
        "INSERT INTO task_events(shift_id,actor_id,action,patient_id,recipient_id,task_id) VALUES($1,$2,$3,$4,$5,$6)",
        [shift, id, action, patient, hca, task],
      );
    }
    async function start() {
      const {
        rows: [next],
      } = await db.query(
        "INSERT INTO shifts(ward_id,label,started_by) VALUES($1,$2,$3) RETURNING id",
        [ward, text(b.label, 60), id],
      );
      await event(next.id, "Shift started");
      return next.id;
    }
    if (op === "start") {
      if (s) throw conflict();
      await start();
      return;
    }
    if (!s || s.id !== b.shift || s.revision !== b.revision) throw conflict();
    await db.query("UPDATE shifts SET revision=revision+1 WHERE id=$1", [s.id]);
    if (op === "end" || op === "handover") {
      const open = await db.query(
        `SELECT t.*,p.ward_id=$2 AND p.status='active' AS available FROM care_tasks t JOIN patients p USING(patient_id) WHERE t.shift_id=$1 AND t.status<>'Reviewed' FOR SHARE OF p`,
        [s.id, ward],
      );
      const available = open.rows.filter((t) => t.available);
      if (open.rows.length - available.length !== (b.outside ?? 0))
        throw conflict();
      if (available.length && op === "end")
        throw new Problem(
          409,
          "Review outstanding work or hand it over first.",
        );
      await db.query(
        "UPDATE shifts SET ended_at=now(),ended_by=$2 WHERE id=$1",
        [s.id, id],
      );
      await event(s.id, "Shift ended");
      if (op === "handover") {
        const next = await start();
        await db.query(
          "INSERT INTO patient_assignments(shift_id,patient_id,hca_id,assigned_by) SELECT $2,patient_id,hca_id,$3 FROM patient_assignments JOIN patients p USING(patient_id) WHERE shift_id=$1 AND p.ward_id=$4 AND p.status='active'",
          [s.id, next, id, ward],
        );
        await db.query(
          "UPDATE care_tasks SET shift_id=$2 WHERE shift_id=$1 AND id=ANY($3::uuid[])",
          [s.id, next, available.map((t) => t.id)],
        );
        for (const t of available)
          await event(
            next,
            "Handed over · " + t.title,
            t.patient_id,
            t.hca_id,
            t.id,
          );
      }
      return;
    }
    if (op === "assign" || op === "create") {
      const {
        rows: [p],
      } = await db.query(
        "SELECT patient_id FROM patients WHERE patient_code=$1 AND ward_id=$2 AND status='active' FOR SHARE",
        [text(b.patient), ward],
      );
      if (!p) throw new Problem(404, "Patient unavailable");
      const patient = p.patient_id;
      const previous = (
        await db.query(
          "SELECT hca_id FROM patient_assignments WHERE shift_id=$1 AND patient_id=$2",
          [s.id, patient],
        )
      ).rows[0]?.hca_id;
      const hca = op === "assign" ? text(b.hca) : previous;
      if (
        !hca ||
        !(
          await db.query(
            "SELECT id FROM users WHERE id=$1 AND role='hca' AND ward_id=$2 AND is_active FOR SHARE",
            [hca, ward],
          )
        ).rowCount
      )
        throw new Problem(400, "Assign an active ward HCA first.");
      if (op === "assign") {
        if (hca === previous)
          throw new Problem(400, "Already assigned to this HCA.");
        await db.query(
          "INSERT INTO patient_assignments(shift_id,patient_id,hca_id,assigned_by) VALUES($1,$2,$3,$4) ON CONFLICT(shift_id,patient_id) DO UPDATE SET hca_id=$3,assigned_by=$4,assigned_at=now()",
          [s.id, patient, hca, id],
        );
        await db.query(
          "UPDATE care_tasks SET hca_id=$3 WHERE shift_id=$1 AND patient_id=$2 AND status='Pending'",
          [s.id, patient, hca],
        );
        if (previous)
          await event(s.id, "Patient reassigned", patient, previous);
        await event(s.id, "Patient assigned", patient, hca);
        return;
      }
      const title = text(b.title, 180);
      if (
        !["High", "Routine"].includes(b.priority) ||
        !Number.isSafeInteger(b.due) ||
        b.due <= Date.now() ||
        b.due > Date.now() + 7 * 86400000
      )
        throw new Problem(
          400,
          "Choose a priority and a future deadline within seven days.",
        );
      const {
        rows: [task],
      } = await db.query(
        "INSERT INTO care_tasks(shift_id,patient_id,hca_id,created_by,title,priority,due_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [s.id, patient, hca, id, title, b.priority, new Date(b.due)],
      );
      await event(s.id, "New task · " + title, patient, hca, task.id);
      return;
    }
    const {
      rows: [t],
    } = await db.query(
      "SELECT t.* FROM care_tasks t JOIN patients p USING(patient_id) WHERE t.id=$1 AND shift_id=$2 AND p.ward_id=$3 AND p.status='active' FOR SHARE OF p",
      [text(b.task), s.id, ward],
    );
    if (!t || (role === "hca" && t.hca_id !== id))
      throw new Problem(403, "Task unavailable");
    let action: string;
    if (op === "priority" && t.status === "Pending") {
      const priority = t.priority === "High" ? "Routine" : "High";
      await db.query("UPDATE care_tasks SET priority=$2 WHERE id=$1", [
        t.id,
        priority,
      ]);
      action = priority + " priority";
    } else if (op === "complete" && t.status === "Pending") {
      await db.query(
        "UPDATE care_tasks SET status='Completed',completed_by=$2 WHERE id=$1",
        [t.id, id],
      );
      action = "Completed";
    } else if (op === "review" && t.status === "Completed") {
      await db.query(
        "UPDATE care_tasks SET status='Reviewed',reviewed_by=$2 WHERE id=$1",
        [t.id, id],
      );
      action = "Reviewed";
    } else throw conflict();
    await event(s.id, action + " · " + t.title, t.patient_id, t.hca_id, t.id);
  });
  wake(ward);
  res.sendStatus(204);
});
