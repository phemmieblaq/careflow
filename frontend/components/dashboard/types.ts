export type Patient = {
  id: string;
  name: string;
  score: number | string;
  bed?: string;
  highlightScore?: boolean;
  lastObservation: string;
  status: string;
  tone: "urgent" | "waiting" | "normal";
  active: boolean;
};
export type Handover = {
  id: string;
  patientId: string;
  from: string;
  to: string;
  note: string;
  direction: "Sent" | "Received";
  age: string;
  pending: boolean;
  reviewed?: boolean;
};
