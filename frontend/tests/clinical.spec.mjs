import { test, expect } from "@playwright/test";
import { createRequire } from "node:module";
const { handover, schedule } = createRequire(import.meta.url)(
  "../lib/clinical.ts",
);

test("SBAR explains changes, omits duplicated alerts and keeps the higher active response", () => {
  const patient = {
    name: "Test Patient",
    id: "TEST",
    bed: "01",
    ward: "Sample",
  };
  const baseline = {
    at: Date.UTC(2026, 1, 1, 8),
    values: [16, 98, 120, 80, 37],
    score: 0,
    consciousness: "Alert",
    oxygen: "No",
    clinical: {
      level: "routine",
      hours: 12,
      label: "Routine",
      scale: 1,
      action: "Continue monitoring.",
      parts: [],
    },
  };
  const next = {
    ...baseline,
    at: baseline.at + 3600000,
    values: [16, 98, 98, 115, 37],
    score: 4,
    clinical: {
      ...baseline.clinical,
      level: "low",
      label: "Nurse assessment",
      hours: 4,
      parts: [
        { label: "Low systolic BP", value: "98 mmHg", points: 2 },
        { label: "Elevated pulse", value: "115 bpm", points: 2 },
      ],
    },
  };
  const active = {
    patient: patient.id,
    priority: "critical",
    reason: "Repeated machine alert",
    events: [
      {
        stage: "Pending",
        note: "Repeated machine alert",
        observationId: "test",
      },
      { stage: "Acknowledged", note: "Team contacted", at: next.at },
    ],
  };
  const draft = handover(patient, [next, baseline], [active]);
  expect(draft).toContain("increased by 4 from 0");
  expect(draft).toContain("Systolic BP 120 → 98 mmHg");
  expect(draft).toContain("Elevated pulse 115 bpm (+2)");
  expect(draft).toContain("Team contacted");
  expect(draft).not.toContain("Repeated machine alert");
  expect(draft).toContain("emergency response");
  expect(schedule(next, active)).toBe(0);
  expect(schedule(next)).toBe(next.at + 4 * 3600000);
  expect(schedule(baseline)).toBe(baseline.at + 12 * 3600000);
  expect(schedule({ ...baseline, clinical: null })).toBeNull();
});

test("Closure applies only to the reviewed reading and never hides a new case", () => {
  const patient = {
    id: "PT-1001",
    name: "Taylor James",
    ward: "Astley Court",
    bed: "unassigned",
  };
  const at = Date.UTC(2026, 11, 26, 18, 53);
  const o = {
    obsId: "obs1",
    at,
    score: 7,
    oxygen: "Yes",
    consciousness: "Alert",
    values: [12, 95, 120, 103, 34],
    clinical: {
      total: 7,
      level: "critical",
      hours: 0,
      scale: 1,
      label: "Emergency response",
      action: "Activate the local emergency response immediately.",
      parts: [{ label: "Low temperature", value: "34.0 °C", points: 3 }],
    },
  };
  const closed = {
    patient: patient.id,
    priority: "critical",
    events: [
      { stage: "Pending", observationId: "obs1", at },
      {
        stage: "In review",
        by: "Test Nurse",
        at: at + 60000,
        note: "Reviewed",
      },
      {
        stage: "Closed",
        by: "Test Nurse",
        at: at + 120000,
        note: "Follow the documented plan.",
      },
    ],
  };
  const draft = handover(patient, [o], [closed]);
  expect(draft).toContain("Escalation closed by Test Nurse");
  expect(draft).toContain("Last recorded NEWS2 7");
  expect(draft).toContain("Follow the documented plan.");
  expect(draft).toContain("Low temperature 34.0 °C");
  expect(draft).not.toMatch(
    /Activate the local|Continuous monitoring|bed unassigned|Emergency response/,
  );
  expect(
    handover(patient, [{ ...o, obsId: "obs2", at: at + 180000 }], [closed]),
  ).toContain("Activate the local");
  expect(handover(patient, [o], [{ ...closed, patient: "other" }])).toContain(
    "Activate the local",
  );
  const fresh = {
    patient: patient.id,
    priority: "high",
    events: [{ stage: "Pending", note: "New concern", at: at + 240000 }],
  };
  expect(handover(patient, [o], [closed, fresh])).toContain(
    "Immediately inform the medical team",
  );
});
