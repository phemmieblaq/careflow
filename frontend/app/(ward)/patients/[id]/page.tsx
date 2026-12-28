"use client";
import { useState } from "react";
import { Comparison } from "@/components/workspace/PatientDrawer";
import Trend from "@/components/workspace/Trend";
import Link from "next/link";
import { useParams } from "next/navigation";
import { fields, latest, stamp, current } from "@/lib/demo/records";
import { useWard } from "@/components/ward/context";
import { Breakdown } from "@/components/ward/News";
import Notes from "@/components/ward/Notes";
export default function Details() {
  const { id } = useParams<{ id: string }>();
  const { patients, base, data, open, actorId } = useWard();
  const [tab, set] = useState("Observations"),
    [date, filter] = useState(""),
    [page, go] = useState(0);
  const [metric, choose] = useState(-1);
  const p = patients.find((p) => p.id === id);
  if (!p)
    return (
      <div className="panel">
        Patient unavailable in this ward.{" "}
        <Link href={base + "/patients"}>Back to patients</Link>
      </div>
    );
  const active = current(data, id),
    history = latest(data, id);
  const rows = history.filter(
    (o) => !date || new Date(o.at).toLocaleDateString("sv-SE") === date,
  );
  const points = rows
    .slice()
    .reverse()
    .flatMap((o) => {
      const value = metric < 0 ? o.score : o.values[metric];
      return value === null ? [] : [{ at: o.at, value }];
    });
  const events = [
    ...data.cases
      .filter((c) => c.patient === id)
      .flatMap((c) =>
        c.events.map((e) => ({ ...e, text: e.stage + " · " + e.note })),
      ),
    ...history.map((o) => ({
      ...o,
      text: "Observation recorded · NEWS2 " + (o.score ?? "unavailable"),
    })),
    ...data.notes
      .filter(
        (n) => n.patient === id && (n.from === actorId || n.to === actorId),
      )
      .map((n) => ({
        at: n.at,
        by: data.staff.find((s) => s.id === n.from)?.name ?? "Staff",
        text: "Handover sent",
      })),
  ].sort((a, b) => b.at - a.at);
  return (
    <div className="stack">
      <Link href={base + "/patients"}>← Patients</Link>
      <section className="panel">
        <div className="spread">
          <div>
            <h1>{p.name}</h1>
            <p>
              {id} · {p.bed}
            </p>
          </div>
          <button
            className="text-action"
            onClick={() =>
              active ? open("case", active.id) : open("flag", id)
            }
          >
            {active ? "View escalation" : "Flag concern"}
          </button>
          {active && (
            <button className="text-action" onClick={() => open("flag", id)}>
              Flag new concern
            </button>
          )}
        </div>
        <div className="facts">
          <div>
            Latest NEWS2<strong>{p.score}</strong>
          </div>
          <div>
            Last observation<strong>{p.lastObservation}</strong>
          </div>
          <div>
            Status<strong>{p.status}</strong>
          </div>
        </div>
      </section>
      <div className="spread">
        <div className="segments">
          {["Observations", "Trends", "Compare", "Handovers", "Activity"].map(
            (t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => set(t)}>
                {t}
              </button>
            ),
          )}
        </div>
        {["Observations", "Trends"].includes(tab) && (
          <label>
            Filter date{" "}
            <input
              type="date"
              value={date}
              onChange={(e) => {
                filter(e.target.value);
                go(0);
              }}
            />
          </label>
        )}
      </div>
      {tab === "Observations" && (
        <section className="panel">
          {rows.slice(page * 5, page * 5 + 5).map((o, i) => (
            <details className="obs-row" key={i + ":" + o.at}>
              <summary>
                <b>{stamp(o.at)}</b> · {o.by} · NEWS2 {o.score ?? "unavailable"}
              </summary>
              {o.clinical && <Breakdown score={o.clinical} />}
              <div className="facts">
                {fields.map(([name, unit], j) => (
                  <div key={name}>
                    {name}
                    <strong>
                      {o.values[j]} {unit}
                    </strong>
                  </div>
                ))}
                <div>
                  Oxygen<strong>{o.oxygen}</strong>
                </div>
                <div>
                  Consciousness<strong>{o.consciousness}</strong>
                </div>
              </div>
            </details>
          ))}
          {!rows.length ? (
            <p>No observations for this date.</p>
          ) : (
            <div className="spread">
              <button disabled={!page} onClick={() => go(page - 1)}>
                Previous
              </button>
              Page {page + 1} of {Math.ceil(rows.length / 5)}
              <button
                disabled={(page + 1) * 5 >= rows.length}
                onClick={() => go(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </section>
      )}
      {tab === "Trends" && (
        <section className="panel">
          <label>
            Trend{" "}
            <select
              value={metric}
              onChange={(e) => choose(Number(e.target.value))}
            >
              <option value={-1}>NEWS2</option>
              {fields.map(([n, u], i) => (
                <option key={n} value={i}>
                  {n} ({u})
                </option>
              ))}
            </select>
          </label>
          <Trend
            key={date + metric}
            points={points}
            label={
              metric < 0
                ? "NEWS2"
                : fields[metric][0] + " · " + fields[metric][1]
            }
          />
        </section>
      )}
      {tab === "Compare" && (
        <section className="panel">
          <Comparison history={history} />
        </section>
      )}
      {tab === "Handovers" && <Notes patient={id} />}
      {tab === "Activity" && (
        <section className="panel">
          <h2>Patient timeline</h2>
          {events.map((e, i) => (
            <div className="record timeline-event" key={i}>
              {e.text}
              <br />
              <small>
                {e.by} · {stamp(e.at)}
              </small>
            </div>
          ))}
          {!events.length && "No activity yet."}
        </section>
      )}
    </div>
  );
}
