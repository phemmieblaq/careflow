"use client";
import Link from "next/link";
import { shiftSummary } from "@/lib/shift";
import { useWard } from "../ward/context";
import SymbolIcon from "../workspace/Symbol";

export default function ShiftOverview() {
  const { board, base, role, now, people, staff } = useWard();
  if (!board) return null;
  const nurse = role === "Nurse";
  const { shift, tasks, assignments } = board;
  const { done, progress, late, review, pending, next, overdue } = shiftSummary(
    tasks,
    now,
  );
  const patient = people.find((p) => p.id === next?.patient);
  const assignee = staff.find((s) => s.id === next?.hca_id);
  return (
    <section className="shift-overview" aria-label="Shift overview">
      <div className="shift-heading">
        <div>
          <SymbolIcon name="Shift" />
          <h2>{nurse ? "Ward shift overview" : "My shift overview"}</h2>
        </div>
        <Link href={base + "/shift"}>
          {nurse ? (shift ? "Manage shift" : "Start a shift") : "Open my shift"}{" "}
          →
        </Link>
      </div>
      {shift ? (
        <>
          <div className="shift-totals">
            <div className="shift-meter">
              <strong>{shift.label}</strong>
              <progress
                aria-label="Shift completion"
                max={100}
                value={progress}
              />
              <span>
                {done} of {tasks.length} tasks complete · {progress}%
              </span>
            </div>
            <div>
              <strong>{assignments.length}</strong>
              {nurse ? "Allocated patients" : "My patients"}
            </div>
            <div>
              <strong>{pending}</strong>Pending
            </div>
            <div>
              <strong data-late={late > 0}>{late}</strong>Overdue
            </div>
            <div>
              <strong>{review}</strong>
              {nurse ? "To review" : "Awaiting review"}
            </div>
          </div>
          <div className="shift-next" aria-live="polite">
            {next ? (
              <>
                <b>
                  {overdue(next) ? "Overdue" : "Next due"} ·{" "}
                  <time dateTime={next.due_at} suppressHydrationWarning>
                    {new Date(next.due_at).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </b>
                <span>
                  {next.priority === "High" ? "High priority · " : ""}
                  {next.title}
                </span>
                {patient && (
                  <Link
                    href={base + "/patients/" + encodeURIComponent(patient.id)}
                  >
                    {patient.name} · Bed {patient.bed}
                  </Link>
                )}
                {nurse && (
                  <span>{assignee?.name ?? "Check HCA assignment"}</span>
                )}
              </>
            ) : !tasks.length ? (
              "No tasks assigned yet."
            ) : review ? (
              nurse ? (
                "Completed tasks are ready for review."
              ) : (
                "Your completed work is awaiting nurse review."
              )
            ) : (
              "All tasks reviewed."
            )}
          </div>
          {nurse && board.outside > 0 && (
            <p role="alert">
              Check follow-up for {board.outside} tasks outside this ward before
              handover.
            </p>
          )}
        </>
      ) : (
        <p>
          No active shift.{" "}
          {nurse
            ? "Start a shift to allocate patients and delegate tasks."
            : "Your assignments will appear here when the nurse starts a shift."}
        </p>
      )}
    </section>
  );
}
