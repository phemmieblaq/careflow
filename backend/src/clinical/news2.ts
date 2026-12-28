import { Problem, text } from "../shared/http.js";
// Royal College of Physicians NEWS2 (2017), charts 1 and 4.
// Score only a complete, eligible reading. Scale 2 is never inferred.
export const levels = ["routine", "low", "medium", "high", "critical"] as const;
export const policies = [
  {
    label: "Routine monitoring",
    hours: 12,
    action: "Continue routine monitoring under the agreed plan.",
  },
  {
    label: "Nurse assessment",
    hours: 4,
    action:
      "Inform the registered nurse for assessment and a monitoring decision.",
  },
  {
    label: "Single parameter 3",
    hours: 1,
    action: "Inform the registered nurse now for medical team review.",
  },
  {
    label: "Urgent response",
    hours: 1,
    action:
      "Immediately inform the medical team and request urgent clinical assessment. Do not wait for acknowledgement.",
  },
  {
    label: "Emergency response",
    hours: 0,
    action:
      "Activate the local emergency response immediately. Continuous monitoring is required. Do not wait for acknowledgement.",
  },
] as const;
export type Input = {
  values: unknown;
  oxygen: unknown;
  consciousness: unknown;
  scale: unknown;
  authorization?: unknown;
  eligible: unknown;
};
export function calculate(input: Input) {
  const { values, oxygen, scale, eligible } = input;
  const invalid = () =>
    new Problem(
      400,
      "Confirm NEWS2 eligibility, scale and all observation values.",
    );
  if (
    eligible !== true ||
    !Array.isArray(values) ||
    values.length !== 5 ||
    (scale !== 1 && scale !== 2) ||
    !values.every(Number.isFinite) ||
    !values.slice(0, 4).every(Number.isInteger) ||
    !Number.isInteger(values[4] * 10) ||
    !(oxygen === "No" || oxygen === "Yes")
  )
    throw invalid();
  const [rr, sat, bp, pulse, temp] = values as [
    number,
    number,
    number,
    number,
    number,
  ];
  const state = text(input.consciousness).toLowerCase().replace(" ", "_");
  if (
    rr < 0 ||
    rr > 100 ||
    sat < 0 ||
    sat > 100 ||
    bp < 0 ||
    bp > 300 ||
    pulse < 0 ||
    pulse > 300 ||
    temp < 25 ||
    temp > 45 ||
    !["alert", "new_confusion", "voice", "pain", "unresponsive"].includes(state)
  )
    throw invalid();
  const authorization = scale === 2 ? text(input.authorization, 160) : null;
  const on = oxygen === "Yes";
  const part = (label: string, value: string, points: number) => ({
    label,
    value,
    points,
  });
  const parts = [
    part(
      rr < 12
        ? "Low respiratory rate"
        : rr > 20
          ? "Elevated respiratory rate"
          : "Respiratory rate",
      rr + " breaths/min",
      rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3,
    ),
    part(
      scale === 2 && on && sat > 92
        ? "Above Scale 2 target on oxygen"
        : sat < (scale === 1 ? 96 : 88)
          ? "Reduced SpO₂"
          : "SpO₂",
      sat + "%",
      scale === 1
        ? sat <= 91
          ? 3
          : sat <= 93
            ? 2
            : sat <= 95
              ? 1
              : 0
        : sat <= 83
          ? 3
          : sat <= 85
            ? 2
            : sat <= 87
              ? 1
              : sat <= 92 || !on
                ? 0
                : sat <= 94
                  ? 1
                  : sat <= 96
                    ? 2
                    : 3,
    ),
    part(
      bp <= 110
        ? "Low systolic BP"
        : bp >= 220
          ? "High systolic BP"
          : "Systolic BP",
      bp + " mmHg",
      bp <= 90 ? 3 : bp <= 100 ? 2 : bp <= 110 ? 1 : bp < 220 ? 0 : 3,
    ),
    part(
      pulse <= 50 ? "Low pulse" : pulse > 90 ? "Elevated pulse" : "Pulse",
      pulse + " bpm",
      pulse <= 40
        ? 3
        : pulse <= 50
          ? 1
          : pulse <= 90
            ? 0
            : pulse <= 110
              ? 1
              : pulse <= 130
                ? 2
                : 3,
    ),
    part(
      temp <= 36
        ? "Low temperature"
        : temp > 38
          ? "Elevated temperature"
          : "Temperature",
      temp.toFixed(1) + " °C",
      temp <= 35 ? 3 : temp <= 36 ? 1 : temp <= 38 ? 0 : temp <= 39 ? 1 : 2,
    ),
    part("Supplemental oxygen", oxygen, on ? 2 : 0),
    part("Consciousness", state.replace("_", " "), state === "alert" ? 0 : 3),
  ];
  const total = parts.reduce((sum, p) => sum + p.points, 0);
  const single = parts.some((p) => p.points === 3);
  const rank = total >= 7 ? 4 : total >= 5 ? 3 : single ? 2 : total ? 1 : 0;
  return {
    total,
    single,
    scale,
    authorization,
    parts,
    level: levels[rank],
    ...policies[rank],
  };
}
export type Score = ReturnType<typeof calculate>;
export function summary(s: Score) {
  return [
    "NEWS2 " + s.total + " · " + s.label,
    ...s.parts
      .filter((p) => p.points)
      .map((p) => p.label + " " + p.value + " (+" + p.points + ")"),
  ].join(" · ");
}
