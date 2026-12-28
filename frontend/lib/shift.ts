export type ShiftBoard = {
  clinicalRevision:string;
  outside: number;
  shift: {
    id: string;
    revision: number;
    label: string;
    started_at: string;
  } | null;
  assignments: { patient: string; hca_id: string }[];
  tasks: {
    id: string;
    patient: string;
    hca_id: string;
    title: string;
    priority: "Routine" | "High";
    due_at: string;
    status: "Pending" | "Completed" | "Reviewed";
  }[];
  events: {
    id: string;
    actor: string;
    patient: string | null;
    action: string;
    created_at: string;
  }[];
};

export function shiftSummary(tasks: ShiftBoard["tasks"], now: number) {
  const pending = tasks.filter((t) => t.status === "Pending");
  const overdue = (t: ShiftBoard["tasks"][number]) =>
    t.status === "Pending" && Date.parse(t.due_at) < now;
  const done = tasks.length - pending.length;
  const progress = tasks.length ? Math.round((done * 100) / tasks.length) : 0;
  const next = pending.sort(
    (a, b) => Date.parse(a.due_at) - Date.parse(b.due_at),
  )[0];
  return {
    done,
    progress,
    overdue,
    next,
    pending: pending.length,
    late: pending.filter(overdue).length,
    review: tasks.filter((t) => t.status === "Completed").length,
  };
}
