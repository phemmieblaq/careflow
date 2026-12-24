"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import StatusBadge from "@/components/ui/StatusBadge";
import PatientDrawer from "@/components/workspace/PatientDrawer";
import SymbolIcon from "@/components/workspace/Symbol";
const Scene = dynamic(() => import("@/components/workspace/WardScene"), {
  ssr: false,
  loading: () => <p role="status">Loading 3D beds…</p>,
});
export default function Ward() {
  const { patients, ward } = useWard();
  const [selected, pick] = useState(""),
    [mode, set] = useState("Beds"),
    [angle, rotate] = useState(0.18),
    [page, go] = useState(0);
  const beds = patients
    .slice()
    .sort((a, b) => a.bed!.localeCompare(b.bed!, undefined, { numeric: true }));
  const batch = beds.slice(page * 8, page * 8 + 8);
  return (
    <div className="stack">
      <div className="spread">
        <div>
          <h1>Digital ward</h1>
          <p>
            {ward} · {patients.length} assigned patients
          </p>
        </div>
        <div className="segments">
          {["Beds", "3D view"].map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() =>
                set(
                  m === "Beds" ||
                    document.createElement("canvas").getContext("webgl2")
                    ? m
                    : "Unavailable",
                )
              }
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      {mode === "Unavailable" && (
        <p role="status">WebGL unavailable. Choose a bed below.</p>
      )}
      {mode === "3D view" && !!patients.length && (
        <section className="panel">
          <div className="scene">
            <Scene patients={batch} onPick={pick} angle={angle} />
          </div>
          <div className="spread">
            <label>
              Rotate beds{" "}
              <input
                type="range"
                min="-3.14"
                max="3.14"
                step=".02"
                value={angle}
                onChange={(e) => rotate(Number(e.target.value))}
              />
            </label>
            <small>
              Coral · pending &nbsp; Amber · active review &nbsp; Teal · no open
              case
            </small>
          </div>
          {beds.length > 8 && (
            <div className="spread">
              <button disabled={page === 0} onClick={() => go(page - 1)}>
                Previous beds
              </button>
              <button
                disabled={8 * page + 8 >= beds.length}
                onClick={() => go(page + 1)}
              >
                Next beds
              </button>
            </div>
          )}
        </section>
      )}
      <div className="bed-grid">
        {(mode === "3D view" ? batch : beds).map((p) => (
          <button
            key={p.id}
            className="panel bed-card"
            data-tone={p.tone}
            onClick={() => pick(p.id)}
          >
            <span className="spread">
              <SymbolIcon name="Ward" />
              {p.bed?.split(" · ").at(-1)}
            </span>
            <strong>{p.name}</strong>
            <small>{p.id}</small>
            <span className="spread">
              <b>NEWS2 {p.score}</b>
              <StatusBadge tone={p.tone}>{p.status}</StatusBadge>
            </span>
            <small>{p.lastObservation}</small>
          </button>
        ))}
      </div>
      {!patients.length && <p>No assigned patients.</p>}
      {selected && <PatientDrawer id={selected} close={() => pick("")} />}
    </div>
  );
}
