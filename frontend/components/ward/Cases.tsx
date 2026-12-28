"use client";
import { useWard } from "./context";
import Link from "next/link";
import { stamp } from "@/lib/demo/records";
import { labels, severity } from "@/lib/clinical";
import StatusBadge from "../ui/StatusBadge";
export function useCases() {
  const { people, data } = useWard();
  return data.cases
    .filter((c) => people.some((p) => p.id === c.patient))
    .sort(
      (a, b) =>
        Number(a.events.at(-1)?.stage === "Closed") -
          Number(b.events.at(-1)?.stage === "Closed") ||
        severity(b) - severity(a) ||
        b.events.at(-1)!.at - a.events.at(-1)!.at,
    );
}
export default function Cases({
  stage,
  limit,
}: {
  stage?: string;
  limit?: number;
}) {
  const { people, base, open, role, now } = useWard();
  const cases = useCases()
    .filter((c) =>
      stage
        ? c.events.at(-1)?.stage === stage
        : !limit || c.events.at(-1)?.stage !== "Closed",
    )
    .slice(0, limit);
  return (
    <div className="case-list">
      {cases.map((c) => {
        const event = c.events.at(-1)!;
        return (
          <article key={c.id} className="record">
            <div className="spread">
              <Link href={base + "/patients/" + c.patient}>
                {people.find((p) => p.id === c.patient)?.name} · {c.patient}
              </Link>
              <StatusBadge
                tone={
                  event.stage === "Pending"
                    ? "urgent"
                    : event.stage === "Closed"
                      ? "normal"
                      : "waiting"
                }
              >
                {event.stage}
              </StatusBadge>
            </div>
            <strong>{labels[severity(c)] ?? "Manual review"}</strong>
            <p>{c.reason}</p>
            {event.note !== c.reason && <p>Latest update · {event.note}</p>}
            {event.stage === "Pending" && now > 0 && (
              <p>
                Unacknowledged ·{" "}
                {Math.max(
                  0,
                  Math.floor(
                    (now -
                      (c.events.slice(
                        c.events.findLastIndex((e) => e.stage !== "Pending") +
                          1,
                      )[0]?.at ?? event.at)) /
                      60000,
                  ),
                )}{" "}
                min
              </p>
            )}
            <small>
              {event.by} · {stamp(event.at)}
            </small>
            <button className="text-action" onClick={() => open("case", c.id)}>
              {role === "Nurse" && event.stage !== "Closed"
                ? "Open case"
                : "View case"}
            </button>
          </article>
        );
      })}
      {!cases.length && <p className="empty">No cases in this view.</p>}
    </div>
  );
}
