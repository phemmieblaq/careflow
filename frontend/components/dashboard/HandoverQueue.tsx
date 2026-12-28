"use client";
import "../dashboard.css";
import Icon from "../ui/Icon";
import type { Patient, Handover } from "./types";
type HandoverQueueProps = {
  patients: Pick<Patient, "id" | "name">[];
  handovers: Handover[];
  pendingCount: number;
  onReview: (item: Handover) => void;
};
export default function HandoverQueue({
  patients,
  handovers,
  pendingCount,
  onReview,
}: HandoverQueueProps) {
  const names = new Map(patients.map((p) => [p.id, p.name]));
  return (
    <aside className="hca-queue bg-white rounded-3xl p-4">
      <h2 className="flex gap-1.5 items-center text-black mb-4">
        Handover queue{" "}
        {pendingCount > 0 && (
          <span
            title="Unread handovers"
            className="rounded-full min-w-5 text-center bg-[#f7050a] text-white"
          >
            {pendingCount}
            <span className="sr-only"> unread</span>
          </span>
        )}
      </h2>
      {handovers.map((h) => (
        <article key={h.id}>
          <div className="flex items-start gap-2 mb-2">
            <Icon name="Group2Regular" />
            <div>
              From: {h.from}
              <br />
              To: {h.to}
            </div>
          </div>
          <button onClick={() => onReview(h)}>
            {h.pending ? "Review" : "View"}
          </button>
          <p>
            Patient: {names.get(h.patientId)} ({h.patientId})
          </p>
          <div className="note-preview">{h.note}</div>
          <p>
            {h.direction} <span className="text-[#1473b8]">{h.age}</span>{" "}
            {h.reviewed ? "· Reviewed" : ""}
          </p>
        </article>
      ))}
      {!handovers.length && <p>No handovers</p>}
    </aside>
  );
}
