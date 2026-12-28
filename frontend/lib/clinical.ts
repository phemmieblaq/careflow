import {
  fields,
  stamp,
  type Observation,
  type Review,
  type Person,
} from "./demo/records";
export type Score = {
  level: string;
  total: number;
  label: string;
  action: string;
  scale: number;
  single: boolean;
  hours: number;
  parts: { label: string; points: number; value: string }[];
};
export const levels = ["routine", "low", "medium", "high", "critical"];
export const labels = [
  "Routine",
  "Nurse assessment",
  "Single parameter 3",
  "Urgent response",
  "Emergency response",
];
export function severity(item?: Review) {
  return levels.indexOf(item?.priority ?? "");
}
export function explain(score: Score) {
  return (
    score.parts
      .filter((p) => p.points)
      .map((p) => p.label + " " + p.value + " (+" + p.points + ")")
      .join(", ") || "No contributing parameters"
  );
}
export function schedule(o?: Observation, active?: Review) {
  if (!o?.clinical) return null;
  const hours = Math.min(
    o.clinical.hours,
    [12, 4, 1, 1, 0][severity(active)] ?? 12,
  );
  return hours ? o.at + hours * 3600000 : 0;
}
export function handover(
  person: Person,
  history: Observation[],
  cases: Review[] = [],
) {
  const [o, prior] = history;
  const s = o.clinical;
  const episodes = cases.filter((c) => c.patient === person.id);
  const active = episodes.find((c) => c.events.at(-1)?.stage !== "Closed");
  // Only a closure linked to this exact observation supersedes its saved action.
  const closed = o.obsId
    ? episodes.find(
        (c) =>
          c.events.at(-1)?.stage === "Closed" &&
          c.events.some((e) => e.observationId === o.obsId),
      )
    : undefined;
  const closure = closed?.events.at(-1);
  const reviewed = closed?.events.findLast(
    (e) => e.stage === "In review" && !e.trigger,
  );
  const location = [
    person.ward,
    person.bed && person.bed !== "unassigned" ? "bed " + person.bed : "",
  ]
    .filter(Boolean)
    .join(", ");
  const outcome = closure
    ? [
        reviewed
          ? "Review started by " +
            reviewed.by +
            " at " +
            stamp(reviewed.at) +
            "."
          : "",
        "Escalation closed by " + closure.by + " at " + stamp(closure.at) + ".",
      ]
        .filter(Boolean)
        .join(" ")
    : "";
  const delta =
    prior && prior.score !== null && o.score !== null
      ? o.score - prior.score
      : null;
  const change =
    delta === null
      ? "No comparable previous score."
      : delta === 0
        ? `NEWS2 unchanged since ${stamp(prior.at)}.`
        : `NEWS2 ${delta > 0 ? "increased" : "decreased"} by ${Math.abs(delta)} from ${prior.score} at ${stamp(prior.at)}.`;
  const recorded = active?.events
    .filter((e) => e.stage === "Pending" && !e.observationId)
    .at(-1);
  const review = active?.events
    .filter((e) => e.stage !== "Pending" && !e.trigger)
    .at(-1);
  const trends = prior
    ? fields.flatMap(([name, unit], i) =>
        prior.values[i] !== o.values[i]
          ? [name + " " + prior.values[i] + " → " + o.values[i] + " " + unit]
          : [],
      )
    : [];
  if (prior && prior.oxygen !== o.oxygen)
    trends.push("Oxygen " + prior.oxygen + " → " + o.oxygen);
  if (prior && prior.consciousness !== o.consciousness)
    trends.push(
      "Consciousness " + prior.consciousness + " → " + o.consciousness,
    );
  const due = closure ? null : schedule(o, active);
  const action =
    closure && !active
      ? "Check the documented closure plan and confirm current observations and follow-up with the responsible nurse. Escalate any new or ongoing concern under the local protocol."
      : active && (closure || severity(active) > levels.indexOf(s?.level ?? ""))
        ? severity(active) === 4
          ? "Follow the emergency response protocol immediately. Do not wait for acknowledgement."
          : severity(active) === 3
            ? "Immediately inform the medical team for urgent assessment."
            : "Confirm follow-up with the registered nurse for the open case."
        : (s?.action ??
          "Confirm assessment and monitoring with the registered nurse.");
  return [
    "Situation: " +
      person.name +
      " (" +
      person.id +
      "), " +
      location +
      (closure ? ". " + outcome + " Last recorded NEWS2 " : ". NEWS2 ") +
      (o.score ?? "unavailable") +
      " at " +
      stamp(o.at) +
      (s && !closure ? " · " + s.label : "") +
      ". " +
      (active
        ? "Open case · " +
          (labels[severity(active)] ?? "Staff concern") +
          " · " +
          active.events.at(-1)?.stage +
          "."
        : "No open escalation recorded."),
    "Background: " +
      change +
      " " +
      (s ? "SpO₂ Scale " + s.scale + ". " : "") +
      "Supplemental oxygen " +
      o.oxygen.toLowerCase() +
      ". Consciousness " +
      o.consciousness +
      "." +
      (prior?.clinical && s && prior.clinical.scale !== s.scale
        ? " Oxygen scale changed since the last reading."
        : "") +
      (closure
        ? " Closure note — “" +
          closure.note.slice(0, 1500) +
          (closure.note.length > 1500
            ? "… [see full note in case history]"
            : "") +
          "”."
        : "") +
      (recorded
        ? " Staff concern at " +
          stamp(recorded.at) +
          " — " +
          recorded.note.slice(0, 500)
        : "") +
      (review
        ? " Last nurse update at " +
          stamp(review.at) +
          " — " +
          review.note.slice(0, 500)
        : ""),
    "Assessment: " +
      (closure ? "At " + stamp(o.at) + " — " : "") +
      (s
        ? explain(s)
        : "No verified breakdown. Check the original observations.") +
      "." +
      (trends.length
        ? " Changes since " + stamp(prior.at) + " — " + trends.join(", ") + "."
        : ""),
    "Recommendation: " +
      action +
      (due === 0
        ? action.includes("Continuous monitoring")
          ? ""
          : " Continuous monitoring."
        : due
          ? " Check monitoring plan. Suggested next observations by " +
            stamp(due) +
            "."
          : ""),
  ].join("\n\n");
}
