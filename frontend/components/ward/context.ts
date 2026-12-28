import type { Directory } from "@/lib/directory";
import { createContext, useContext } from "react";
import type { Records, Role, Person, Staff } from "@/lib/demo/records";
import type { Patient } from "../dashboard/types";
export type DialogKind =
  "observation" | "handover" | "flag" | "review" | "case";
export type Ward = {
  board: import("@/lib/shift").ShiftBoard | null;
  directory: Directory | null;
  seen: number;
  data: Records;
  now: number;
  role: Role;
  base: string;
  ward: string;
  actor: string;
  actorId: string;
  people: Person[];
  patients: Patient[];
  staff: Staff[];
  open: (kind: DialogKind, id?: string) => void;
  notify: (text: string) => void;
};
export const WardContext = createContext<Ward | null>(null);
export function useWard() {
  const value = useContext(WardContext);
  if (!value) throw Error("Ward provider missing");
  return value;
}
