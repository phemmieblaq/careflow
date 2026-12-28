import type { PoolClient } from "pg";
import type { RequestHandler } from "express";
import { Problem, text, transaction } from "../shared/http.js";

import { changed, wake } from "../clinical/updates.js";
import { levels, summary, type Score } from "../clinical/news2.js";

// All callers lock the patient before looking up the open case.
export async function raiseCase(
  db: PoolClient,
  patient: string,
  actor: string,
  manual: string,
  reading?: { id: string; score: Score; trend: string },
) {
  const {
    rows: [current],
  } = await db.query(
    "SELECT * FROM escalations WHERE patient_id=$1 AND status<>'closed' FOR UPDATE",
    [patient],
  );
  const score = reading?.score;
  if (!current && !manual && !score?.total) return null;
  const level = score?.total ? score.level : manual ? "low" : "routine";
  const old = levels.indexOf(current?.priority);
  const rank = levels.indexOf(level);
  const priority = levels[Math.max(old, rank, 1)];
  const previous = current?.obs_id
    ? (
        await db.query("SELECT news2_score FROM patient_obs WHERE obs_id=$1", [
          current.obs_id,
        ])
      ).rows[0]?.news2_score
    : null;
  const repeat =
    !!manual ||
    rank > old ||
    rank >= 3 ||
    !!score?.single ||
    !!(score && previous != null && score.total > previous);
  const stage = !current || repeat ? "pending" : current.status;
  const description = [
    manual,
    reading && summary(reading.score),
    reading?.trend,
    score?.total ? score.action : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const reason = description.slice(0, 4000);
  let id = current?.escalation_id;
  if (current) {
    await db.query(
      `UPDATE escalations SET status=$2::varchar,priority=$3,updated_at=clock_timestamp(),
 obs_id=coalesce($4,obs_id),reason=CASE WHEN $5 THEN $6 ELSE reason END,
 acknowledged_by=CASE WHEN $2='pending' THEN NULL ELSE acknowledged_by END,
 acknowledged_at=CASE WHEN $2='pending' THEN NULL ELSE acknowledged_at END
 WHERE escalation_id=$1`,
      [id, stage, priority, reading?.id, rank >= old, reason],
    );
  } else {
    id = (
      await db.query(
        "INSERT INTO escalations(patient_id,raised_by,reason,obs_id,priority) VALUES($1,$2,$3,$4,$5) RETURNING escalation_id",
        [patient, actor, reason, reading?.id, priority],
      )
    ).rows[0].escalation_id;
  }
  await db.query(
    "INSERT INTO escalation_events(escalation_id,actor_id,stage,note,observation_id,trigger_level,created_at) VALUES($1,$2,$3,$4,$5,$6,clock_timestamp())",
    [id, actor, stage, reason, reading?.id, level],
  );
  return id;
}

const transitions = new Map([
  ["pending", "acknowledged"],
  ["acknowledged", "in_review"],
  ["in_review", "closed"],
]);

export const progress: RequestHandler = async (req, res) => {
  const user = res.locals.user;
  if (user.role !== "nurse") return res.sendStatus(403);
  const { stage, note } = req.body ?? {};
  await transaction(async (db) => {
    const id = req.params.id;
    await db.query(
      "SELECT p.patient_id FROM patients p JOIN escalations e USING(patient_id) WHERE e.escalation_id=$1 AND p.ward_id=$2 FOR UPDATE OF p",
      [id, user.ward_id],
    );
    const {
      rows: [item],
    } = await db.query(
      `SELECT e.status,(SELECT max(id) FROM escalation_events WHERE escalation_id=e.escalation_id) AS last FROM escalations e JOIN patients p USING(patient_id)
       WHERE e.escalation_id=$1 AND p.ward_id=$2 AND p.status='active' FOR UPDATE`,
      [id, user.ward_id],
    );
    if (!item) throw new Problem(404, "Case unavailable");
    if (
      req.body.eventId !== item.last ||
      !transitions.has(item.status) ||
      transitions.get(item.status) !== stage
    )
      throw new Problem(409, "Check the current case stage");
    await db.query(
      `UPDATE escalations SET status=$2::varchar,updated_at=now(),
       acknowledged_by=CASE WHEN $2='acknowledged' THEN $3 ELSE acknowledged_by END,
       acknowledged_at=CASE WHEN $2='acknowledged' THEN now() ELSE acknowledged_at END,
       closed_by=CASE WHEN $2='closed' THEN $3 ELSE closed_by END,
       closed_at=CASE WHEN $2='closed' THEN now() ELSE closed_at END
       WHERE escalation_id=$1`,
      [id, stage, user.id],
    );
    await db.query(
      "INSERT INTO escalation_events(escalation_id,actor_id,stage,note,created_at) VALUES($1,$2,$3,$4,clock_timestamp())",
      [id, user.id, stage, text(note, 4000)],
    );
    await changed(db, user.ward_id);
  });
  wake(user.ward_id);
  res.sendStatus(204);
};
