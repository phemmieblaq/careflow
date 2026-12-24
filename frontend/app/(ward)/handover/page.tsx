"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import Notes, { useNotes } from "@/components/ward/Notes";
export default function Handover() {
  const { ward } = useWard(),
    notes = useNotes();
  const [filter, set] = useState("All");
  return (
    <>
      <h1>Handover</h1>
      <p className="subtitle">
        {ward} · {notes.length} handovers
      </p>
      <div className="segments">
        {["All", "To you", "From you", "Unread"].map((s) => (
          <button key={s} aria-pressed={s === filter} onClick={() => set(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="notes-page">
        <Notes filter={filter} />
      </div>
    </>
  );
}
