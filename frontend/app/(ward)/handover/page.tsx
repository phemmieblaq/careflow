"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import Notes, { useNotes } from "@/components/ward/Notes";
import { stamp } from "@/lib/demo/records";

export default function Handover() {
  const { ward, actorId, data, people, open } = useWard(),
    notes = useNotes();
  const [filter, set] = useState("All");
  const drafts = data.drafts ?? [];
  const incoming = notes.filter((n) => n.to === actorId);
  const counts: Record<string, number> = {
    All: notes.length,
    "To you": incoming.length,
    "From you": notes.length - incoming.length,
    Unread: incoming.filter((n) => !n.read).length,
    Drafts: drafts.length,
  };
  return (
    <>
      <h1>Handover</h1>
      <p className="subtitle">
        {ward} · {notes.length} sent or received · {drafts.length} private{" "}
        {drafts.length === 1 ? "draft" : "drafts"}
      </p>
      <div className="segments">
        {Object.entries(counts).map(([s, count]) => (
          <button key={s} aria-pressed={s === filter} onClick={() => set(s)}>
            {s} <span aria-hidden="true">({count})</span>
          </button>
        ))}
      </div>
      <div className="notes-page stack">
        {(filter === "Drafts" || (filter === "All" && drafts.length > 0)) && (
          <section className="panel stack">
            <h2>Private drafts</h2>
            <p>
              Only you can see these notes. Resume a draft to review and send
              it.
            </p>
            {drafts.map((d) => (
              <article className="spread" key={d.patient_code}>
                <div>
                  <strong>
                    {people.find((p) => p.id === d.patient_code)?.name} ·{" "}
                    {d.patient_code}
                  </strong>
                  <p>
                    {d.source ? "SBAR" : "Manual note"} ·{" "}
                    {stamp(Date.parse(d.updated_at))} · Not sent
                  </p>
                </div>
                <button
                  className="text-action"
                  onClick={() => open("handover", d.patient_code)}
                >
                  Resume draft
                </button>
              </article>
            ))}
            {!drafts.length && <p>No saved drafts.</p>}
          </section>
        )}
        {filter !== "Drafts" &&
          (counts[filter] ? (
            <Notes filter={filter} />
          ) : (
            <section className="panel stack">
              <h2>
                {filter === "Unread"
                  ? "No unread handovers"
                  : filter === "To you"
                    ? "No handovers received"
                    : filter === "From you"
                      ? "No handovers sent"
                      : "No sent or received handovers"}
              </h2>
              {filter === "All" && (
                <p>
                  Patient notes appear here after sending. Shift transfers are
                  recorded in shift activity.
                </p>
              )}
            </section>
          ))}
      </div>
    </>
  );
}
