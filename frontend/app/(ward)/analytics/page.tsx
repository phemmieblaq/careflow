"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import { useCases } from "@/components/ward/Cases";
import { useNotes } from "@/components/ward/Notes";
import { stamp } from "@/lib/demo/records";
import { hour } from "@/lib/demo/activity";
import Trend from "@/components/workspace/Trend";

function localTime(value: number) {
  const d = new Date(value);
  return new Date(value - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
export default function Analytics() {
  const { patients, data, actorId, ward, now } = useWard();
  const notes = useNotes(),
    cases = useCases();
  const [hours, choose] = useState(12),
    [start, from] = useState(""),
    [end, to] = useState("");
  const [metric, show] = useState(0);
  const lo = start ? new Date(start).getTime() : now - hours * hour,
    hi = end ? new Date(end).getTime() + 59999 : now;
  const inside = (t: number) => t >= lo && t <= hi;
  const ids = new Set(patients.map((p) => p.id));
  const observations = data.observations.filter(
    (o) => ids.has(o.patient) && inside(o.at),
  );
  const covered = new Set(observations.map((o) => o.patient)).size;
  const escalations = cases.filter((c) => inside(c.events[0].at));
  const sent = notes.filter((n) => inside(n.at));
  const pending = sent.filter(
    (n) => n.to === actorId && (!n.read || n.read > hi),
  ).length;
  const response = escalations.flatMap((c) => {
    const ack = c.events.find(
      (e) => e.stage === "Acknowledged" && !e.trigger && e.at <= hi,
    );
    return ack ? [ack.at - c.events[0].at] : [];
  });
  const alerts = cases.flatMap((c) =>
    c.events.filter((e) => inside(e.at) && e.trigger),
  );
  const minutes = response.length
    ? Math.round(response.reduce((a, b) => a + b, 0) / response.length / 60000)
    : null;
  const coverage = patients.length
    ? Math.round((100 * covered) / patients.length) + "%"
    : "—";
  const summary = [
    ["Observations", observations.length],
    ["Patient coverage", coverage],
    ["Cases opened", escalations.length],
    ["Mean first acknowledgement", minutes === null ? "—" : minutes + " min"],
    ["Incoming notes unread at end", pending],
    ["Handovers", sent.length],
  ];
  const series = [
    observations.map((o) => o.at),
    escalations.map((c) => c.events[0].at),
    sent.map((n) => n.at),
  ];
  const bins = Array.from({ length: 8 }, (_, i) => {
    const at = lo + (i * (hi - lo)) / 8;
    return {
      at,
      values: series.map(
        (s) =>
          s.filter(
            (t) => t >= at && (i === 7 || t < lo + ((i + 1) * (hi - lo)) / 8),
          ).length,
      ),
    };
  });
  const scores = observations.flatMap((o) =>
    o.score === null ? [] : [o.score],
  );
  const distribution = Array.from(new Set(scores))
    .sort((a, b) => a - b)
    .map((s) => [s, scores.filter((n) => n === s).length]);
  function download() {
    const rows = [
      ["Ward report", stamp(lo), stamp(hi)],
      ...summary,
      ["Interval start", "Observations", "Escalations", "Handovers"],
      ...bins.map((b) => [stamp(b.at), ...b.values]),
      ["NEWS2", "Records"],
      ...distribution,
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          rows
            .map((row) => row.map((v) => JSON.stringify(v)).join(","))
            .join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "careflow-report.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1>Ward analytics</h1>
          <p>{ward} · Ward patients and your handovers</p>
        </div>
        <button className="text-action" disabled={hi <= lo} onClick={download}>
          Download CSV
        </button>
      </div>
      <div className="report-filters panel">
        <div className="segments">
          {[8, 12, 24, 48].map((n) => (
            <button
              key={n}
              aria-pressed={!start && !end && n === hours}
              onClick={() => {
                choose(n);
                from("");
                to("");
              }}
            >
              {n}h
            </button>
          ))}
        </div>
        <label>
          From
          <input
            type="datetime-local"
            value={start || localTime(lo)}
            onChange={(e) => from(e.target.value)}
          />
        </label>
        <label>
          To
          <input
            type="datetime-local"
            value={end || localTime(hi)}
            onChange={(e) => to(e.target.value)}
          />
        </label>
      </div>
      {hi <= lo ? (
        <p role="alert">Choose an end after the start.</p>
      ) : (
        <>
          <div className="report-grid">
            {summary.map(([title, value]) => (
              <div className="panel" key={title}>
                {title}
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="report-columns">
            <section className="panel">
              <h2>Activity over time</h2>
              <div className="segments">
                {["Observations", "Escalations", "Handovers"].map((m, i) => (
                  <button
                    key={m}
                    aria-pressed={metric === i}
                    onClick={() => show(i)}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <Trend
                points={bins.map((b) => ({
                  at: b.at,
                  value: b.values[metric],
                }))}
                label="Events per interval"
              />
            </section>
            <section className="panel">
              <h2>NEWS2 distribution</h2>
              <p className="caption">
                Recorded scores · {observations.length - scores.length} unscored
              </p>
              {distribution.map(([s, n]) => (
                <div className="distribution" key={s}>
                  <b>{s}</b>
                  <progress
                    aria-label={"Score " + s}
                    max={Math.max(...distribution.map((d) => d[1]))}
                    value={n}
                  />
                  <span>{n}</span>
                </div>
              ))}
              {!scores.length && <p>No scored observations.</p>}
            </section>
          </div>
          <section className="panel stack">
            <h2>Escalation response</h2>
            <p>
              {alerts.filter((e) => e.trigger === "critical").length} emergency
              triggers · {alerts.filter((e) => e.trigger === "high").length}{" "}
              urgent triggers ·{" "}
              {alerts.filter((e) => e.trigger === "medium").length}{" "}
              single-parameter triggers below 5
            </p>
            <p>
              {escalations.length - response.length} cases opened in this period
              without a first acknowledgement by its end. Repeat triggers are
              counted separately.
            </p>
            <h2>Shift summary</h2>
            <small>
              Local summary of recorded events · {stamp(lo)} to {stamp(hi)}
            </small>
            <p>
              {observations.length} observations were recorded for {covered} of{" "}
              {patients.length} ward patients. {escalations.length} cases opened
              during this period and {response.length} of those were
              acknowledged by the end. {sent.length} handovers involved you,
              with {pending} incoming notes still unread at the end.
            </p>
            <small>
              Coverage counts patients with at least one observation. See
              Escalations for current monitoring prompts.
            </small>
          </section>
        </>
      )}
    </div>
  );
}
