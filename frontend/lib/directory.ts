import type { Records } from "./demo/records";

type Name = { first_name: string; last_name: string; ward_id: string | null };
export type Directory = {
  wards: { id: string; name: string; is_active: boolean }[];
  staff: (Name & {
    id: string;
    role: "hca" | "nurse";
    email: string;
    created_at: string;
    is_active: boolean;
  })[];
  patients: (Name & {
    patient_code: string;
    bed: string | null;
    status: string;
  })[];
};

export function directoryRecords(directory: Directory): Records {
  const wards = new Map(directory.wards.map((w) => [w.id, w.name]));
  function person(row: Name) {
    return {
      name: row.first_name + " " + row.last_name,
      ward: wards.get(row.ward_id ?? "") ?? "Unassigned",
    };
  }
  return {
    wards: Array.from(wards.values()),
    version: 0,
    observations: [],
    cases: [],
    notes: [],
    people: directory.patients.map((p) => ({
      ...person(p),
      id: p.patient_code,
      bed: p.bed ?? "",
      active: p.status === "active",
    })),
    staff: directory.staff.map((s) => ({
      ...person(s),
      id: s.id,
      role: s.role === "hca" ? "HCA" : "Nurse",
      active: s.is_active,
    })),
  };
}
