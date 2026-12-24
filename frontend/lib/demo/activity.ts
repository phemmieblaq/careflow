import { type Records, type Review, type Note } from "./records";

// Snapshot the recorded events visible to this staff member, up to each time.
export function counts(
  data: Records,
  ids: Set<string>,
  cases: Review[],
  notes: Note[],
  actorId: string,
  at: number,
) {
  const stages = cases.map(
    (c) => c.events.filter((e) => e.at <= at).at(-1)?.stage,
  );
  return [
    new Set(
      data.observations
        .filter((o) => ids.has(o.patient) && o.at <= at && o.at > at - 86400000)
        .map((o) => o.patient),
    ).size,
    stages.filter((s) => s && s !== "Closed").length,
    stages.filter((s) => s === "Pending").length,
    notes.filter(
      (n) => n.to === actorId && n.at <= at && (!n.read || n.read > at),
    ).length,
  ];
}
export const hour = 3600000;
