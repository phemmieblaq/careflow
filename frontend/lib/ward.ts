import "server-only";
import { createHash } from "node:crypto";
import { stages, type Records } from "./demo/records";

type Name = { first_name: string; last_name: string };
type EventRow = {
  observation_id?: string;
  id: string;
  trigger_level: string;
  actor_id: string;
  stage: string;
  note: string;
  created_at: string;
};
type Snapshot = {
  drafts: Records["drafts"];
  staff: (Name & { id: string; role: "hca" | "nurse" })[];
  patients: (Name & {
    patient_code: string;
    patient_id: string;
    bed: string | null;
  })[];
  observations: {
    patient_id: string;
    recorded_by: string;
    observed_at: string;
    respiratory_rate: number;
    spo2: number;
    systolic_bp: number;
    pulse: number;
    temperature: string;
    supplemental_oxygen: boolean;
    consciousness: string;
    obs_id: string;
    news2: import("./clinical").Score;
    news2_score: number | null;
  }[];
  cases: {
    priority: string;
    escalation_id: string;
    patient_id: string;
    reason: string | null;
    events: EventRow[];
    status: string;
    created_at: string;
    raised_by: string;
  }[];
  notes: {
    handover_id: string;
    patient_id: string;
    created_by: string;
    recipient_id: string | null;
    note: string;
    created_at: string;
    reviewed_at: string | null;
    drafted: boolean;
  }[];
};
const name = (row: Name) => row.first_name + " " + row.last_name;
const label = (value: string) =>
  value[0].toUpperCase() + value.slice(1).replaceAll("_", " ");

export function wardRecords(rows: Snapshot, ward: string): Records {
  const codes = new Map(
    rows.patients.map((p) => [p.patient_id, p.patient_code]),
  );
  const authors = new Map(rows.staff.map((s) => [s.id, name(s)]));
  const author = (id: string) => authors.get(id) ?? "Former staff";
  // A stable snapshot identifier keeps reviewed drafts valid across unchanged refreshes.
  const version = parseInt(
    createHash("sha256")
      .update(JSON.stringify(rows))
      .digest("hex")
      .slice(0, 12),
    16,
  );
  return {
    version,
    drafts: rows.drafts,
    wards: [ward],
    staff: rows.staff.map((s) => ({
      id: s.id,
      name: name(s),
      ward,
      active: true,
      role: s.role === "nurse" ? "Nurse" : "HCA",
    })),
    people: rows.patients.map((p) => ({
      id: p.patient_code,
      name: name(p),
      bed: p.bed ?? "unassigned",
      ward,
      active: true,
    })),
    observations: rows.observations.map((o) => ({
      patient: codes.get(o.patient_id)!,
      at: Date.parse(o.observed_at),
      by: author(o.recorded_by),
      values: [
        o.respiratory_rate,
        o.spo2,
        o.systolic_bp,
        o.pulse,
        Number(o.temperature),
      ],
      oxygen: o.supplemental_oxygen ? "Yes" : "No",
      consciousness: label(o.consciousness),
      score: o.news2_score,
      obsId: o.obs_id,
      clinical: o.news2,
    })),
    cases: rows.cases.map((c) => ({
      id: c.escalation_id,
      priority: c.priority,
      patient: codes.get(c.patient_id)!,
      reason: c.reason ?? "Review requested",
      events: (c.events.length
        ? c.events
        : [
            {
              stage: c.status,
              id: "",
              trigger_level: "",
              created_at: c.created_at,
              actor_id: c.raised_by,
              note: c.reason ?? "",
            },
          ]
      ).map((e) => ({
        eventId: e.id,
        observationId: "observation_id" in e ? e.observation_id : undefined,
        trigger: e.trigger_level,
        by: author(e.actor_id),
        stage: stages.find((s) => s === label(e.stage))!,
        note: e.note,
        at: Date.parse(e.created_at),
      })),
    })),
    notes: rows.notes.map((n) => ({
      id: n.handover_id,
      patient: codes.get(n.patient_id)!,
      from: n.created_by,
      to: n.recipient_id ?? "",
      at: Date.parse(n.created_at),
      body: n.note,
      drafted: n.drafted,
      ...(n.reviewed_at ? { read: Date.parse(n.reviewed_at) } : {}),
    })),
  };
}
