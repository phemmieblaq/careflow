"use client";
import { shiftSummary } from "@/lib/shift";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useWard } from "@/components/ward/context";
import { updateShift } from "./actions";

const date = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export default function ShiftPage() {
  const { board, actorId, role, base, people, staff, now, notify } = useWard();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("All");
  if (!board) return null;
  const { shift, assignments, tasks, events } = board;
  const nurse = role === "Nurse";
  const hcas = staff.filter((s) => s.role === "HCA");
  const name = (id: string) =>
    staff.find((s) => s.id === id)?.name ?? "Reassign HCA";
  const patient = (id: string) => {
    const p = people.find((p) => p.id === id);
    return p ? p.name + " · Bed " + p.bed + " · " + id : id;
  };
  const { done, progress, overdue, late, review } = shiftSummary(tasks, now);
  const visible = tasks.filter(
    (t) =>
      filter === "All" ||
      t.status === filter ||
      (filter === "Overdue" && overdue(t)),
  );
  async function save(op: string, values: object = {}) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const problem = await updateShift(actorId, {
        ...values,
        shift: shift?.id,
        revision: shift?.revision,
        outside: board?.outside,
        op,
      });
      if (problem) {
        setError(problem);
        notify(problem);
        return false;
      }
      notify("Shift updated");
      return true;
    } catch {
      setError("Could not confirm the update. Refresh before retrying.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function submit(op: string) {
    return async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const values = Object.fromEntries(new FormData(form));
      if (
        op === "handover" &&
        !confirm(
          "End this shift and carry forward all allocations and unreviewed tasks?",
        )
      )
        return;
      if (
        await save(op, {
          ...values,
          due: values.due ? Date.parse(String(values.due)) : undefined,
        })
      )
        form.reset();
    };
  }
  const label = (
    <label>
      Shift name
      <input
        name="label"
        required
        maxLength={60}
        placeholder="e.g. Day shift"
      />
    </label>
  );
  return (
    <div className="shift-board">
      <header>
        <div>
          <small>{nurse ? "Nurse coordination" : "Healthcare assistant"}</small>
          <h1>{nurse ? "Shift management" : "My shift"}</h1>
        </div>
        {shift && (
          <span className="shift-chip">
            {shift.label} · Started{" "}
            <time suppressHydrationWarning>{date(shift.started_at)}</time>
          </span>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {!shift ? (
        <section>
          <h2>No active shift</h2>
          {nurse ? (
            <form onSubmit={submit("start")}>
              {label}
              <button disabled={busy}>Start shift</button>
            </form>
          ) : (
            <p>
              Your assignments will appear here when the nurse starts a shift.
            </p>
          )}
        </section>
      ) : (
        <>
          {board.outside > 0 && (
            <p role="alert">
              {board.outside} unfinished tasks belong to transferred or
              discharged patients. Confirm follow-up with the receiving team
              before closing this shift. These tasks stay in the original shift
              history.
            </p>
          )}
          <div className="shift-summary">
            <div>
              <strong>{progress}% complete</strong>
              <progress
                value={progress}
                max="100"
                aria-label="Tasks completed"
              />
              {done} of {tasks.length} tasks completed
            </div>
            <div>
              <strong>{assignments.length}</strong>Allocated patients
            </div>
            <div>
              <strong>{late}</strong>Overdue
            </div>
            <div>
              <strong>{review}</strong>
              Awaiting review
            </div>
          </div>
          {nurse && (
            <div className="shift-pair">
              <section>
                <h2>Allocate patient</h2>
                {hcas.length && people.length ? (
                  <form onSubmit={submit("assign")}>
                    <label>
                      Ward patient
                      <select name="patient" required defaultValue="">
                        <option disabled value="">
                          Choose a patient
                        </option>
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {patient(p.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Assign to
                      <select name="hca" defaultValue="" required>
                        <option disabled value="">
                          Choose an HCA
                        </option>
                        {hcas.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p>
                      Reassigning a patient also transfers their pending tasks.
                    </p>
                    <button disabled={busy}>Allocate patient</button>
                  </form>
                ) : (
                  <p>
                    Ask an administrator to add active patients and HCAs to this
                    ward.
                  </p>
                )}
              </section>
              <section>
                <h2>Delegate task</h2>
                {assignments.length ? (
                  <form onSubmit={submit("create")}>
                    <label>
                      Patient and HCA
                      <select required name="patient">
                        {assignments.map((a) => (
                          <option key={a.patient} value={a.patient}>
                            {patient(a.patient)} · {name(a.hca_id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Task instructions
                      <input
                        required
                        maxLength={180}
                        name="title"
                        placeholder="Describe the follow-up"
                      />
                    </label>
                    <div className="shift-pair">
                      <label>
                        Priority
                        <select name="priority">
                          <option>Routine</option>
                          <option>High</option>
                        </select>
                      </label>
                      <label>
                        Due (local time)
                        <input type="datetime-local" required name="due" />
                      </label>
                    </div>
                    <button disabled={busy}>Delegate task</button>
                  </form>
                ) : (
                  <p>Allocate a patient to an HCA to delegate work.</p>
                )}
              </section>
            </div>
          )}
          <section>
            <header>
              <h2>{nurse ? "Ward tasks" : "My tasks"}</h2>
              <select
                aria-label="Filter tasks"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {["All", "Pending", "Overdue", "Completed", "Reviewed"].map(
                  (f) => (
                    <option key={f}>{f}</option>
                  ),
                )}
              </select>
            </header>
            {!visible.length && (
              <p>
                {tasks.length
                  ? "No tasks match this filter."
                  : "No tasks assigned yet."}
              </p>
            )}
            {visible.map((t) => (
              <article key={t.id}>
                <div>
                  <Link href={base + "/patients/" + t.patient}>
                    {patient(t.patient)}
                  </Link>
                  <h3>{t.title}</h3>
                  <p>
                    {nurse && name(t.hca_id) + " · "}Due{" "}
                    <time suppressHydrationWarning>{date(t.due_at)}</time>
                  </p>
                </div>
                <div className="shift-actions">
                  <span
                    className="shift-chip"
                    data-warn={overdue(t) || t.priority === "High"}
                  >
                    {t.priority} · {overdue(t) ? "Overdue" : t.status}
                  </span>
                  {t.status === "Pending" &&
                    (nurse ? (
                      <button
                        disabled={busy}
                        onClick={() => save("priority", { task: t.id })}
                      >
                        Set {t.priority === "High" ? "routine" : "high"}
                      </button>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (confirm("Confirm this task has been completed?"))
                            void save("complete", { task: t.id });
                        }}
                      >
                        Mark complete
                      </button>
                    ))}
                  {nurse && t.status === "Completed" && (
                    <button
                      disabled={busy}
                      onClick={() => save("review", { task: t.id })}
                    >
                      Mark reviewed
                    </button>
                  )}
                </div>
              </article>
            ))}
          </section>
          <div className="shift-pair">
            <section>
              <h2>{nurse ? "HCA workload" : "My patients"}</h2>
              {nurse
                ? hcas.map((h) => (
                    <article key={h.id}>
                      <div>
                        <strong>{h.name}</strong>
                        <p>
                          {assignments.filter((a) => a.hca_id === h.id).length}{" "}
                          patients ·{" "}
                          {
                            tasks.filter(
                              (t) =>
                                t.hca_id === h.id && t.status === "Pending",
                            ).length
                          }{" "}
                          pending
                        </p>
                      </div>
                    </article>
                  ))
                : !assignments.length && <p>No patients allocated yet.</p>}
              {assignments.map((a) => (
                <article key={a.patient}>
                  <Link href={base + "/patients/" + a.patient}>
                    {patient(a.patient)}
                  </Link>
                  {nurse && name(a.hca_id)}
                </article>
              ))}
            </section>
            {nurse && (
              <section>
                <h2>Shift handover</h2>
                <p>
                  Keep current HCAs and transfer all allocations and unreviewed
                  tasks to the next shift. Reassign patients when staffing
                  changes.
                </p>
                <form onSubmit={submit("handover")}>
                  {label}
                  <button disabled={busy}>Hand over to next shift</button>
                </form>
                <button
                  className="secondary"
                  disabled={busy || tasks.some((t) => t.status !== "Reviewed")}
                  onClick={() => {
                    if (confirm("End this shift and close all allocations?"))
                      void save("end");
                  }}
                >
                  End shift
                </button>
                <p>
                  Ending without handover requires all tasks to be reviewed.
                </p>
              </section>
            )}
          </div>
        </>
      )}
      <section>
        <h2>Recent activity</h2>
        {!events.length && <p>No shift activity yet.</p>}
        {events.map((e) => (
          <article key={e.id}>
            <div>
              <strong>{e.action}</strong>
              <p>
                {e.actor}
                {e.patient && " · " + patient(e.patient)}
              </p>
            </div>
            <time suppressHydrationWarning>{date(e.created_at)}</time>
          </article>
        ))}
      </section>
    </div>
  );
}
