export type Role = "HCA" | "Nurse" | "Admin";
export type Staff = {
  id: string;
  name: string;
  role: Exclude<Role, "Admin">;
  ward: string;
  active: boolean;
};
export type Person = {
  id: string;
  name: string;
  ward: string;
  bed: string;
  active: boolean;
};
export const fields = [
  ["Respiratory rate", "breaths/min", 0, 100],
  ["SpO₂", "%", 0, 100],
  ["Systolic BP", "mmHg", 0, 300],
  ["Pulse", "bpm", 0, 300],
  ["Temperature", "°C", 25, 45],
] as const;
export type Observation = {
  obsId?: string;
  clinical?: import("../clinical").Score;
  at: number;
  patient: string;
  by: string;
  values: number[];
  oxygen: string;
  consciousness: string;
  score: number | null;
  run?: string;
};
export const stages = [
  "Pending",
  "Acknowledged",
  "In review",
  "Closed",
] as const;
export type Review = {
  priority?: string;
  id: string;
  patient: string;
  reason: string;
  run?: string;
  events: {
    eventId?: string;
    observationId?: string;
    trigger?: string;
    by: string;
    at: number;
    stage: (typeof stages)[number];
    note: string;
  }[];
};
export type Note = {
  id: string;
  patient: string;
  from: string;
  to: string;
  body: string;
  at: number;
  read?: number;
  drafted: boolean;
};
export type Simulation = {
  patient: string;
  scenario: string;
  step: number;
  run: string;
  next: number;
  state: "Running" | "Paused" | "Stopped" | "Complete";
};
export type PrivateDraft = {
  patient_code: string;
  revision: string;
  note: string;
  source: string | null;
  event_id: string | null;
  updated_at: string;
};
export type Records = {
  drafts?: PrivateDraft[];
  version: number;
  wards: string[];
  staff: Staff[];
  people: Person[];
  observations: Observation[];
  cases: Review[];
  notes: Note[];
  simulation?: Simulation;
};
export const uid = () => crypto.randomUUID();
export const stamp = (at: number) =>
  new Date(at).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export function latest(data: Records, id: string) {
  return data.observations
    .filter((o) => o.patient === id)
    .sort((a, b) => b.at - a.at);
}
export function current(data: Records, id: string) {
  return data.cases.find(
    (c) => c.patient === id && c.events.at(-1)?.stage !== "Closed",
  );
}
export function flag(
  patient: string,
  by: string,
  at: number,
  reason: string,
  run?: string,
): Review {
  return {
    id: uid(),
    patient,
    reason,
    run,
    events: [{ at, by, stage: "Pending", note: reason }],
  };
}
export function seed(): Records {
  const now = Date.now();
  const staff: Staff[] = [
    {
      id: "HCA",
      name: "Mason Green",
      role: "HCA",
      ward: "Ward 3",
      active: true,
    },
    {
      id: "Nurse",
      name: "Amara Patel",
      role: "Nurse",
      ward: "Ward 3",
      active: true,
    },
  ];
  const people = [
    "Taylor James",
    "Robert Davis",
    "Sarah Miller",
    "Michael Burnham",
    "Alex Lee",
    "Sam Smith",
    "Ivy Chen",
    "Hannah West",
  ].map((name, i) => ({
    id: "PT-" + (1076 + i),
    name,
    ward: "Ward 3",
    bed: String(i + 1).padStart(2, "0"),
    active: true,
  }));
  const observations = people.flatMap((p, i) =>
    Array.from({ length: 8 }, (_, j) => ({
      patient: p.id,
      by: "Demo fixture",
      at: now - (15 + i * 13 + j * 120) * 60000,
      values: [16 + (i % 4), 98 - (j % 3), 120 + i + j, 76 + j, 36.6],
      oxygen: "No",
      consciousness: "Alert",
      score: ([7, 5, 4, 3, 2, 1, 0, 2][i] + (j % 3)) % 9,
    })),
  );
  const cases = people.slice(0, 4).map((p, i) => {
    const c = flag(
      p.id,
      staff[0].name,
      now - (i + 1) * 3600000,
      "Observation flagged for review",
    );
    for (let j = 1; j <= i; j++)
      c.events.push({
        by: staff[1].name,
        at: now - (i + 1) * 3600000 + j * 600000,
        stage: stages[j],
        note: ["", "Case received", "Record reviewed", "Review documented"][j],
      });
    return c;
  });
  const notes: Note[] = people.slice(0, 4).map((p, i) => ({
    id: uid(),
    patient: p.id,
    from: staff[i % 2].id,
    to: staff[1 - (i % 2)].id,
    at: now - (i + 1) * 3600000,
    body: [
      "Review requested during the morning round.",
      "Observation history updated.",
      "Handover from the previous shift.",
      "Review recorded in the case history.",
    ][i],
    drafted: false,
  }));
  return {
    version: 0,
    staff,
    people,
    observations,
    cases,
    notes,
    wards: ["Ward 3", "Ward 4"],
  };
}

// Scripted demo fixtures only. No clinical scoring or decisions are made here.
export const scenarios: Record<string, number[]> = {
  Stable: [1, 1, 1, 1],
  Changing: [1, 3, 5, 7],
  Recovery: [6, 4, 2, 1],
};
export function tick(data: Records, now: number) {
  const s = data.simulation;
  if (!s || s.state !== "Running" || s.next > now) return;
  const scores = scenarios[s.scenario];
  const score = scores[s.step];
  data.observations.unshift({
    at: now,
    patient: s.patient,
    by: "Simulator",
    run: s.run,
    score,
    values: [16 + score, 98 - score, 120, 78 + score * 3, 36.8],
    oxygen: "No",
    consciousness: "Alert",
  });
  if (
    ((s.scenario === "Changing" && s.step === 2) ||
      (s.scenario === "Recovery" && s.step === 0)) &&
    !current(data, s.patient)
  )
    data.cases.unshift(
      flag(s.patient, "Simulator", now, "Scripted scenario flag", s.run),
    );
  s.step++;
  s.next = now + 10000;
  if (s.step === scores.length) s.state = "Complete";
}
