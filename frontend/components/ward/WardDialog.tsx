"use client";
import { useEffect, useRef, useState } from "react";
import {
  current,
  fields,
  flag,
  latest,
  stages,
  stamp,
  type Records,
} from "@/lib/demo/records";
import { save } from "@/lib/demo/store";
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
  const { data, people, role, actorId, staff, actor, notify } = useWard();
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
  const [text, write] = useState("");
  const [draft, draftAt] = useState<number>();
  const [checked, check] = useState(false);
  const [issue, setIssue] = useState("");
  const [observed, setObserved] = useState(localMinute);
  const [initialStage] = useState(item?.events.at(-1)?.stage);
  const person = people.find((p) => p.id === patient);
  const history = latest(data, patient),
    last = history[0],
    active = current(data, patient);
  const stage = item?.events.at(-1)?.stage;
  const index = stage ? stages.indexOf(stage) : -1;
  const canReview = role === "Nurse" && item && index >= 0 && index < 3;
  const stale = stage !== initialStage || (!!patient && !person);
  const editing = kind === "observation" || kind === "handover";
  const other = staff.filter((s) => s.id !== actorId);
  const locked = useRef(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function commit(change: (d: Records) => void, status: string) {
    if (locked.current) return;
    locked.current = true;
    if (save(data, change)) {
      close();
      notify(status);
    } else locked.current = false;
  }
  function generate() {
    if (!person || !last) return;
    if (
      text &&
      !window.confirm("Replace your current note with the demo template?")
    )
      return;
    write(
      [
        "Situation: " +
          person.name +
          " (" +
          patient +
          "), " +
          (active?.events.at(-1)?.stage ?? "no open escalation") +
          ".",
        "Background: " +
          person.ward +
          ", bed " +
          person.bed +
          ". Recorded NEWS2 (latest first): " +
          history
            .slice(0, 3)
            .map((o) => o.score ?? "unavailable")
            .join(", ") +
          ".",
        "Assessment: Recorded " +
          stamp(last.at) +
          ". " +
          fields
            .map(
              ([label, unit], i) => label + " " + last.values[i] + " " + unit,
            )
            .join(", ") +
          ". Oxygen: " +
          last.oxygen +
          ". Consciousness: " +
          last.consciousness +
          ".",
        "Recommendation: No follow-up instructions supplied.",
      ].join("\n\n"),
    );
    draftAt(data.version);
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
      const values = fields.map(([name]) => Number(form.get(name)));
      const concern = form.get("flag") && !active;
      commit(
        (d) => {
          d.observations.unshift({
            patient,
            at: time,
            by: actor,
            values,
            score: null,
            oxygen: String(form.get("oxygen")),
            consciousness: String(form.get("consciousness")),
          });
          if (concern)
            d.cases.unshift(
              flag(patient, actor, at, "Review requested with observation"),
            );
        },
        "Observation saved · " +
          stamp(time) +
          " · NEWS2 unavailable in demo" +
          (concern ? " · Review requested" : ""),
      );
      return;
    }
    if (kind === "review" && note?.to === actorId && !note.read) {
      commit((d) => {
        d.notes.find((n) => n.id === note.id)!.read = at;
      }, "Handover reviewed");
      return;
    }
    if (!body) {
      setIssue("Enter a note before saving.");
      return;
    }
    if (kind === "flag" && !active)
      commit(
        (d) => d.cases.unshift(flag(patient, actor, at, body)),
        "Review requested",
      );
    if (kind === "case" && canReview && !stale)
      commit(
        (d) =>
          d.cases
            .find((c) => c.id === id)!
            .events.push({
              at,
              by: actor,
              note: body,
              stage: stages[index + 1],
            }),
        "Case updated",
      );
    if (kind === "handover") {
      const to = String(form.get("to"));
      if (
        !other.some((s) => s.id === to) ||
        (draft !== undefined && (!checked || draft !== data.version))
      )
        return;
      commit(
        (d) =>
          d.notes.unshift({
            patient,
            id: crypto.randomUUID(),
            body,
            from: actorId,
            to,
            at,
            drafted: draft !== undefined,
          }),
        "Handover sent",
      );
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
      <p className="muted">Simulation only · Use fictional data</p>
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
              value={patient}
              onChange={(e) => {
                if (
                  text &&
                  !confirm("Changing patient will clear the draft. Continue?")
                )
                  return;
                select(e.target.value);
                write("");
                draftAt(undefined);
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
          <>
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
            <small>
              SpO₂ scale 1 · NEWS2 scoring and contributions require the
              clinical API.
            </small>
            {!active && (
              <label className="inline-check">
                <input type="checkbox" name="flag" />
                Request nurse review
              </label>
            )}
          </>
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
              disabled={!last}
              onClick={generate}
            >
              Generate SBAR draft
            </button>
            <small>
              Local template · No AI service connected. Requires a recorded
              observation.
            </small>
          </>
        )}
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
          (draft !== data.version ? (
            <p role="alert">
              Ward data changed. Regenerate your draft or{" "}
              <button type="button" onClick={() => draftAt(undefined)}>
                keep text as a manual note
              </button>
              .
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
        <div className="end-actions">
          <button type="button" onClick={close}>
            Close
          </button>
          {editing && (
            <button
              type="submit"
              disabled={
                !people.length ||
                (kind === "handover" &&
                  (!other.length ||
                    (draft !== undefined && draft !== data.version)))
              }
            >
              {kind === "handover" ? "Send handover" : "Save observation"}
            </button>
          )}
          {kind === "flag" && !active && (
            <button type="submit">Request review</button>
          )}
          {canReview && !stale && <button type="submit">{verbs[index]}</button>}
          {note?.to === actorId && !note.read && (
            <button type="submit">Mark reviewed</button>
          )}
        </div>
      </form>
    </dialog>
  );
}
