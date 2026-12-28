"use client";
import { useEffect, useRef, useState } from "react";
import { previewNEWS } from "@/app/(ward)/actions";
import { fields, stamp, latest, current } from "@/lib/demo/records";
import { type Score, labels, schedule, severity } from "@/lib/clinical";
import { useWard } from "./context";
import Link from "next/link";

export function reading(form: FormData) {
  return {
    values: fields.map(([field]) =>
      form.get(field) ? Number(form.get(field)) : null,
    ),
    scale: Number(form.get("scale")),
    authorization: form.get("authorization"),
    eligible: form.has("eligible"),
    oxygen: form.get("oxygen"),
    consciousness: form.get("consciousness"),
    flag: form.has("flag"),
  };
}
export function Breakdown({ score }: { score: Score }) {
  return (
    <div className="news-box" data-level={score.level}>
      <strong>
        NEWS2 {score.total} · {score.label}
      </strong>
      <p>
        SpO₂ Scale {score.scale}
        {score.single ? " · Single parameter trigger" : ""}
      </p>
      {score.parts.map((p, i) => (
        <div key={i} className="spread">
          <span>
            {p.label} · {p.value}
          </span>
          <b>+{p.points}</b>
        </div>
      ))}
      <strong>{score.action}</strong>
    </div>
  );
}
export function Preview({ previous }: { previous?: number | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState("");
  const [score, setScore] = useState<Score | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let timer: ReturnType<typeof setTimeout>;
    let version = 0;
    function update() {
      const current = ++version;
      clearTimeout(timer);
      setScore(null);
      setFailed(false);
      timer = setTimeout(async () => {
        const input = reading(new FormData(form!));
        if (
          !input.eligible ||
          !input.scale ||
          !input.oxygen ||
          !input.consciousness ||
          input.values.includes(null) ||
          (input.scale === 2 && !input.authorization)
        )
          return;
        const result = await previewNEWS(input).catch(() => null);
        if (current === version) {
          setScore(result);
          setFailed(!result);
        }
      }, 300);
    }
    form.addEventListener("input", update);
    form.addEventListener("change", update);
    return () => {
      version++;
      clearTimeout(timer);
      form.removeEventListener("input", update);
      form.removeEventListener("change", update);
    };
  }, []);
  return (
    <div ref={ref} className="stack">
      <label className="inline-check">
        <input type="checkbox" name="eligible" required />
        NEWS2 is appropriate under the local adult protocol (age 16+, not
        pregnant).
      </label>
      <label>
        SpO₂ scale
        <select
          name="scale"
          required
          value={scale}
          onChange={(e) => setScale(e.target.value)}
        >
          <option value="">Check the patient plan</option>
          <option value="1">Scale 1 · Standard</option>
          <option value="2">Scale 2 · Documented clinical decision only</option>
        </select>
      </label>
      {scale === "2" && (
        <label>
          Reference to clinician’s recorded Scale 2 decision for confirmed
          hypercapnic respiratory failure (target 88–92%)
          <input name="authorization" required maxLength={160} />
        </label>
      )}
      <label className="inline-check">
        <input type="checkbox" name="flag" />
        Flag a concern regardless of score
      </label>
      <div aria-live="polite">
        {score ? (
          <>
            <Breakdown score={score} />
            {previous != null && (
              <p>
                Previous NEWS2 {previous} · Change{" "}
                {score.total - previous > 0 ? "+" : ""}
                {score.total - previous}
              </p>
            )}
          </>
        ) : failed ? (
          "Preview unavailable. Check entries and connection."
        ) : (
          "Complete all fields to preview NEWS2."
        )}
      </div>
      <small>
        Scores above zero automatically request review. For clinical concern,
        contact the team directly. Never wait for an app alert.
      </small>
    </div>
  );
}

export function UrgentBanner() {
  const { data, open, people, staff } = useWard();
  const urgent = data.cases
    .filter((c) => severity(c) >= 3 && c.events.at(-1)?.stage !== "Closed")
    .sort((a, b) => severity(b) - severity(a));
  const noNurse =
    !staff.some((s) => s.role === "Nurse") &&
    data.cases.some((c) => c.events.at(-1)?.stage !== "Closed");
  if (!urgent.length && !noNurse) return null;
  return (
    <section
      className="news-box"
      role="alert"
      data-level={urgent[0]?.priority ?? "high"}
    >
      {noNurse && (
        <p>
          No active nurse account in this ward. Contact the clinical team
          directly now.
        </p>
      )}
      {!!urgent.length && (
        <strong>
          {severity(urgent[0]) === 4
            ? "Activate the local emergency response now."
            : "Inform the medical team immediately for urgent assessment."}{" "}
          Do not wait for an app response.
        </strong>
      )}
      {urgent.map((c) => (
        <div key={c.id}>
          <button className="text-action" onClick={() => open("case", c.id)}>
            {labels[severity(c)]} ·{" "}
            {people.find((p) => p.id === c.patient)?.name} · {c.patient} ·{" "}
            {c.events.at(-1)?.stage}
          </button>
        </div>
      ))}
    </section>
  );
}

export function Monitoring() {
  const { data, people, base, now } = useWard();
  const rows = people
    .flatMap((p) => {
      const last = latest(data, p.id)[0];
      const due = schedule(last, current(data, p.id));
      return due === null ? [] : [{ p, due, last }];
    })
    .sort((a, b) => a.due - b.due);
  return (
    <section className="panel stack">
      <h2>Observation schedule</h2>
      <p>
        NEWS2 prompts for active ward patients. Confirm timing with the
        registered nurse and individual plan. Continuous monitoring requires
        clinical equipment.
      </p>
      {rows.map(({ p, due, last }) => (
        <div key={p.id} className="spread">
          <Link href={base + "/patients/" + p.id}>
            {p.name} · {p.id} · NEWS2 {last.score}
          </Link>
          <strong>
            {due === 0
              ? "Continuous monitoring"
              : (due <= now ? "Overdue · " : "Due · ") + stamp(due)}
          </strong>
        </div>
      ))}
      {people.length > rows.length && (
        <p>
          {people.length - rows.length} without a calculated schedule. Check
          their monitoring plans.
        </p>
      )}
    </section>
  );
}
