"use client";
import { stamp } from "@/lib/demo/records";
import { useWard } from "./context";
import HandoverQueue from "../dashboard/HandoverQueue";

export function useNotes() {
  const { people, data, actorId } = useWard();
  return data.notes.filter(
    (n) =>
      people.some((p) => p.id === n.patient) &&
      (n.to === actorId || n.from === actorId),
  );
}
export default function Notes({
  filter,
  patient,
  limit,
}: {
  filter?: string;
  patient?: string;
  limit?: number;
}) {
  const { actorId, people, data, open } = useWard();
  const name = (id: string) =>
    id === actorId
      ? "You"
      : (data.staff.find((s) => s.id === id)?.name ?? "Former staff");
  const queue = useNotes().filter(
    (n) =>
      (!patient || n.patient === patient) &&
      (filter === "To you"
        ? n.to === actorId
        : filter === "From you"
          ? n.from === actorId
          : filter === "Unread"
            ? !n.read && n.to === actorId
            : true),
  );
  if (limit)
    queue.sort(
      (a, b) =>
        Number(!b.read && b.to === actorId) -
        Number(!a.read && a.to === actorId),
    );
  return (
    <HandoverQueue
      patients={people}
      pendingCount={queue.filter((n) => !n.read && n.to === actorId).length}
      onReview={(h) => open("review", h.id)}
      handovers={queue.slice(0, limit).map((n) => ({
        id: n.id,
        patientId: n.patient,
        from: name(n.from),
        to: name(n.to),
        note: n.body,
        direction: n.to === actorId ? "Received" : "Sent",
        age: stamp(n.at),
        pending: !n.read && n.to === actorId,
        reviewed: !!n.read,
      }))}
    />
  );
}
