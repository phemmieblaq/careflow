"use client";
import Link from "next/link";
import { useState } from "react";
import {
  fields,
  latest,
  stamp,
  current,
  type Observation,
} from "@/lib/demo/records";
import { useWard } from "../ward/context";
import { useNotes } from "../ward/Notes";
import Trend from "./Trend";
import Overlay from "./Overlay";
import Button from "../ui/Button";

export function Comparison({ history }: { history: Observation[] }) {
  const [offset, set] = useState(1);
  const first = history[0],
    prior = history[offset] ?? history[1];
  if (!first) return <p>No observations recorded.</p>;
  return (
    <div className="comparison">
      <h2>Observation comparison</h2>
      <small>Latest · {stamp(first.at)}</small>
      {prior && (
        <label>
          Compare with{" "}
          <select
            value={history.indexOf(prior)}
            onChange={(e) => set(Number(e.target.value))}
          >
            {history.slice(1).map((o, i) => (
              <option key={i} value={i + 1}>
                {stamp(o.at)}
              </option>
            ))}
          </select>
        </label>
      )}
      {fields.map(([label, unit], i) => {
        const diff = prior
          ? Number((first.values[i] - prior.values[i]).toFixed(1))
          : 0;
        return (
          <div className="spread" key={label}>
            <span>{label}</span>
            <b>
              {first.values[i]} {unit}
            </b>
            {prior && (
              <small>
                {diff > 0 ? "+" : ""}
                {diff || "Same"}
              </small>
            )}
          </div>
        );
      })}
      <p>
        Oxygen · {first.oxygen}{" "}
        {prior && prior.oxygen !== first.oxygen && "(was " + prior.oxygen + ")"}
      </p>
      <p>
        Consciousness · {first.consciousness}{" "}
        {prior &&
          prior.consciousness !== first.consciousness &&
          "(was " + prior.consciousness + ")"}
      </p>
    </div>
  );
}
export default function PatientDrawer({
  id,
  close,
}: {
  id: string;
  close: () => void;
}) {
  const { base, patients, data, open } = useWard(),
    notes = useNotes();
  const patient = patients.find((p) => p.id === id),
    history = latest(data, id),
    active = current(data, id);
  if (!patient)
    return (
      <Overlay drawer title="No longer assigned" close={close}>
        This patient is unavailable.
      </Overlay>
    );
  return (
    <Overlay title={patient.name} close={close} drawer>
      <div className="stack">
        <p>
          {id} · {patient.bed}
        </p>
        <div className="spread">
          <b>NEWS2 {patient.score}</b>
          <span>{patient.status}</span>
        </div>
        <Link href={base + "/patients/" + id} onClick={close}>
          Full record and timeline →
        </Link>
        <div className="actions">
          <Button
            onClick={() => {
              close();
              open("observation", id);
            }}
          >
            Record observation
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              close();
              open("handover", id);
            }}
          >
            Handover
          </Button>
        </div>
        <button
          className="text-action"
          onClick={() => {
            close();
            if (active) open("case", active.id);
            else open("flag", id);
          }}
        >
          {active ? "View escalation" : "Flag concern"}
        </button>
        <Comparison history={history} />
        <Trend
          label="Pulse · bpm"
          points={history
            .slice(0, 12)
            .reverse()
            .map((o) => ({ at: o.at, value: o.values[3] }))}
        />
        <h2>Recent handovers</h2>
        {notes
          .filter((n) => n.patient === id)
          .slice(0, 3)
          .map((n) => (
            <button
              className="command-row"
              key={n.id}
              onClick={() => {
                close();
                open("review", n.id);
              }}
            >
              <small>{stamp(n.at)}</small>
              {n.body}
            </button>
          ))}
        {!notes.some((n) => n.patient === id) && <p>No handovers.</p>}
      </div>
    </Overlay>
  );
}
