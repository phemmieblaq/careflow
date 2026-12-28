"use client";
import { useEffect, useRef, useState } from "react";
import { current, fields, latest, stages, stamp } from "@/lib/demo/records";
import { handover } from "@/lib/clinical";
import { Preview, reading } from "./News";
import { writeWard } from "@/app/(ward)/actions";

import { useWard, type DialogKind } from "./context";

const titles = {
  observation: "Record observation",
  handover: "Write a handover note",
  flag: "Flag concern",
  case: "Escalation details",
  review: "Handover details",
};
const verbs = ["Acknowledge", "Start review", "Close case"];
function localMinute() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export default function WardDialog({
  kind,
  id,
  error,
  close,
}: {
  kind: DialogKind;
  id?: string;
  error: string;
  close: () => void;
}) {
  const { data, people, role, actorId, staff, notify } = useWard();
  const dialog = useRef<HTMLDialogElement>(null);
  const item =
    kind === "case" ? data.cases.find((c) => c.id === id) : undefined;
  const note =
    kind === "review"
      ? data.notes.find(
          (n) => n.id === id && (n.to === actorId || n.from === actorId),
        )
      : undefined;
  const [patient, select] = useState(
    item?.patient ?? note?.patient ?? id ?? "",
  );
  const saved =
    kind === "handover"
      ? data.drafts?.find((d) => d.patient_code === patient)
      : undefined;
  const [text, write] = useState(saved?.note ?? "");
  const [revision, setRevision] = useState(saved?.revision);
  const [draft, draftAt] = useState(
    saved?.source ? saved.source + ":" + saved.event_id : undefined,
  );
  const [checked, check] = useState(false);
  const [issue, setIssue] = useState("");
  const [observed, setObserved] = useState(localMinute);
  const [initialEvent] = useState(item?.events.at(-1)?.eventId);
  const [initialStage] = useState(item?.events.at(-1)?.stage);
  const person = people.find((p) => p.id === patient);
  const history = latest(data, patient),
    last = history[0],
    active = current(data, patient);
  const eventId = data.cases
    .filter((c) => c.patient === patient)
    .reduce<string | null>((last, c) => {
      const id = c.events.at(-1)?.eventId;
      return id && (!last || BigInt(id) > BigInt(last)) ? id : last;
    }, null);
  const sourceKey = last?.obsId + ":" + eventId;
  const stage = item?.events.at(-1)?.stage;
  const index = stage ? stages.indexOf(stage) : -1;
  const canReview = role === "Nurse" && item && index >= 0 && index < 3;
  const stale =
    initialEvent !== item?.events.at(-1)?.eventId ||
    stage !== initialStage ||
    (!!patient && !person);
  const editing = kind === "observation" || kind === "handover";
  const other = staff.filter((s) => s.id !== actorId);
  const locked = useRef(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const [busy, setBusy] = useState(false);
  async function commit(status: string, payload: object) {
    if (locked.current) return;
    locked.current = true;

    setBusy(true);
    const target = kind === "case" || kind === "review" ? id! : patient;
    const error = await writeWard(actorId, kind, target, payload).catch(
      () => "Could not confirm the save. Refresh before retrying.",
    );
    if (typeof error === "string" && error) {
      setIssue(error);
      locked.current = false;
      setBusy(false);
      return;
    }
    if (typeof error === "object" && "revision" in error) {
      setRevision(error.revision);
      setBusy(false);
      locked.current = false;
      setIssue("");
      return;
    }
    close();
    notify(typeof error === "object" ? error.message : status);
  }
  function saveDraft(note: string, generated: boolean) {
    if (!patient || !note.trim()) return;
    void commit("Private draft saved", {
      operation: "save",
      revision,
      note,
      drafted: generated,
      source: last?.obsId,
      eventId,
    });
  }
  function generate() {
    if (!person || !last) return;
    if (
      text &&
      !window.confirm("Replace your current note with the SBAR template?")
    )
      return;
    const generated = handover(person, history, data.cases);
    write(generated);
    draftAt(sourceKey);
    saveDraft(generated, true);
    check(false);
  }
  function submit(form: FormData, at: number) {
    if (!person) {
      setIssue("Select an assigned patient.");
      return;
    }
    const body = text.trim();
    if (kind === "observation") {
      const time = new Date(observed).getTime();
      if (!Number.isFinite(time) || time > at) {
        setIssue("Choose a valid time up to now.");
        return;
      }
      if (
        history.some(
          (o) => Math.floor(o.at / 60000) === Math.floor(time / 60000),
        )
      ) {
        setIssue("An observation already exists for this minute.");
        return;
      }
      commit("Observation saved", { at: time, ...reading(form) });
      return;
    }
    if (kind === "review" && note?.to === actorId && !note.read) {
      commit("Handover reviewed", {});
      return;
    }
    if (!body) {
      setIssue("Enter a note before saving.");
      return;
    }
    if (kind === "flag") commit("Review requested", { reason: body });
    if (kind === "case" && canReview && !stale)
      commit("Case updated", {
        eventId: initialEvent,
        stage: stages[index + 1].toLowerCase().replace(" ", "_"),
        note: body,
      });
    if (kind === "handover") {
      const to = String(form.get("to"));
      if (
        !other.some((s) => s.id === to) ||
        (draft !== undefined && (!checked || draft !== sourceKey))
      )
        return;
      commit("Handover sent · View it under Handover → From you", {
        recipientId: to,
        note: body,
        drafted: draft !== undefined,
        source: last?.obsId,
        eventId,
        revision,
      });
    }
  }
  return (
    <dialog
      className="hca-modal ward-dialog"
      aria-labelledby="ward-title"
      ref={dialog}
      onCancel={close}
    >
      <div className="spread">
        <h2 id="ward-title">{titles[kind]}</h2>
        <button type="button" aria-label="Close dialog" onClick={close}>
          ✕
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(
            new FormData(e.currentTarget),
            Math.round(performance.timeOrigin + e.timeStamp),
          );
        }}
      >
        {editing && (
          <label>
            Patient
            <select
              required
              disabled={busy}
              value={patient}
              onChange={(e) => {
                if (
                  text &&
                  !confirm("Changing patient will clear the draft. Continue?")
                )
                  return;
                const next =
                  kind === "handover"
                    ? data.drafts?.find(
                        (d) => d.patient_code === e.target.value,
                      )
                    : undefined;
                select(e.target.value);
                setRevision(next?.revision);
                write(next?.note ?? "");
                draftAt(
                  next?.source ? next.source + ":" + next.event_id : undefined,
                );
                check(false);
                setIssue("");
              }}
            >
              <option value="">Choose a patient</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.id}
                </option>
              ))}
            </select>
          </label>
        )}
        {person && (
          <div className="context">
            <b>
              {person.name} · {patient}
            </b>
            <p>
              NEWS2 {last?.score ?? "unavailable"} ·{" "}
              {last ? stamp(last.at) : "No observations"} ·{" "}
              {active?.events.at(-1)?.stage ?? "No open case"}
            </p>
          </div>
        )}
        {kind === "observation" && (
          <div key={patient} className="stack">
            <div className="field-grid">
              {fields.map(([label, unit, min, max]) => (
                <label key={label}>
                  {label} ({unit})
                  <input
                    name={label}
                    type="number"
                    required
                    min={min}
                    max={max}
                    step={unit === "°C" ? 0.1 : 1}
                  />
                </label>
              ))}
              <label>
                Supplemental oxygen
                <select name="oxygen" required defaultValue="">
                  <option value="">Select</option>
                  <option>No</option>
                  <option>Yes</option>
                </select>
              </label>
              <label>
                Consciousness
                <select required name="consciousness" defaultValue="">
                  <option value="">Select</option>
                  {[
                    "Alert",
                    "New confusion",
                    "Voice",
                    "Pain",
                    "Unresponsive",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Observed at
                <input
                  required
                  type="datetime-local"
                  value={observed}
                  onChange={(e) => setObserved(e.target.value)}
                />
              </label>
            </div>
            <Preview previous={last?.score} />
          </div>
        )}
        {kind === "handover" && (
          <>
            <label>
              Send to
              <select required name="to" defaultValue="">
                <option value="">
                  {other.length
                    ? "Select a colleague"
                    : "No other staff in this ward"}
                </option>
                {other.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name} · {s.role}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="text-action"
              disabled={!last || busy}
              onClick={generate}
            >
              Generate SBAR draft
            </button>
            <small>
              Generated drafts are private. Select a recipient, review the note
              and choose Send handover to deliver it.
              {revision && (
                <strong role="status">
                  {saved?.note.trim() === text.trim()
                    ? " Saved in Handover → Drafts."
                    : " Save your edits before closing."}
                </strong>
              )}
            </small>
          </>
        )}
        {item && <p>{item.reason}</p>}
        {item &&
          item.events.map((event, i) => (
            <div className="record" key={i}>
              <b>{event.stage}</b> · {event.by} · {stamp(event.at)}
              <p>{event.note}</p>
            </div>
          ))}
        {note && (
          <div className="record">
            <small>
              {data.staff.find((s) => s.id === note.from)?.name} →{" "}
              {data.staff.find((s) => s.id === note.to)?.name} ·{" "}
              {stamp(note.at)} {note.drafted ? "· Reviewed template" : ""}
            </small>
            <p className="whitespace-pre-wrap">{note.body}</p>
            {note.read && <small>Reviewed {stamp(note.read)}</small>}
          </div>
        )}
        {(kind === "handover" || kind === "flag" || canReview) && (
          <label>
            {kind === "flag"
              ? "Reason for review"
              : kind === "case"
                ? "Case note"
                : "Handover note"}
            <textarea
              required
              readOnly={busy}
              rows={draft !== undefined ? 9 : 3}
              maxLength={4000}
              value={text}
              onChange={(e) => {
                write(e.target.value);
                check(false);
              }}
            />
          </label>
        )}
        {kind === "handover" && text.trim() && (
          <div className="writing-tools">
            <div className="spread">
              <b>Documentation check</b>
              <button
                type="button"
                onClick={() => {
                  write(
                    text
                      .trim()
                      .split("\n")
                      .map((line) => line.trim().replace(/[ \t]+/g, " "))
                      .join("\n")
                      .replace(/\n{3,}/g, "\n\n"),
                  );
                  check(false);
                }}
              >
                Tidy spacing
              </button>
            </div>
            <small>Optional SBAR headings · structure only</small>
            <ul>
              {["Situation", "Background", "Assessment", "Recommendation"].map(
                (label) => (
                  <li key={label}>
                    {label} ·{" "}
                    {new RegExp("^" + label + ": [^\\s]", "im").test(text)
                      ? "Present"
                      : "Missing"}
                  </li>
                ),
              )}
            </ul>
          </div>
        )}
        {draft !== undefined &&
          (draft !== sourceKey ? (
            <p role="alert">
              The patient record changed. Generate a new SBAR and review it
              before sending.
            </p>
          ) : (
            <label className="inline-check">
              <input
                required
                type="checkbox"
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />
              I reviewed the draft against the recorded observations.
            </label>
          ))}
        {(issue || error || stale) && (
          <p role="alert">
            {stale
              ? "This case changed. Reopen it before continuing."
              : issue || error}
          </p>
        )}
        {busy ? (
          <p role="status">Saving…</p>
        ) : (
          <div className="end-actions">
            <button type="button" onClick={close}>
              Close
            </button>
            {kind === "handover" && (
              <>
                {revision && (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm("Discard this private draft?"))
                        void commit("Draft discarded", {
                          operation: "discard",
                          revision,
                        });
                    }}
                  >
                    Discard draft
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    !patient ||
                    !text.trim() ||
                    (draft !== undefined && draft !== sourceKey) ||
                    saved?.note.trim() === text.trim()
                  }
                  onClick={() => saveDraft(text, draft !== undefined)}
                >
                  Save draft
                </button>
              </>
            )}
            {editing && (
              <button
                type="submit"
                disabled={
                  !people.length ||
                  (kind === "handover" &&
                    (!other.length ||
                      (draft !== undefined && draft !== sourceKey)))
                }
              >
                {kind === "handover" ? "Send handover" : "Save observation"}
              </button>
            )}
            {kind === "flag" && <button type="submit">Request review</button>}
            {canReview && !stale && (
              <button type="submit">{verbs[index]}</button>
            )}
            {note?.to === actorId && !note.read && (
              <button type="submit">Mark reviewed</button>
            )}
          </div>
        )}
      </form>
    </dialog>
  );
}
