"use client";
import "../dashboard.css";
import PatientDrawer from "../workspace/PatientDrawer";
import Link from "next/link";
import { useState } from "react";
import type { Patient } from "./types";
import SearchInput from "../ui/SearchInput";
import StatusBadge from "../ui/StatusBadge";
type PatientTableProps = {
  patients: Patient[];
  base: string;
  defaultActiveOnly?: boolean;
};
export default function PatientTable({
  patients,
  base,
  defaultActiveOnly = true,
}: PatientTableProps) {
  const [preview, pick] = useState("");
  const [active, setActive] = useState(defaultActiveOnly);
  const [query, setQuery] = useState("");
  const visible = patients.filter(
    (p) =>
      (!active || p.active) &&
      [p.id, p.name, p.bed]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <section
        aria-label="Patient list"
        className="hca-patients bg-white rounded-3xl py-4 px-3 min-w-0"
      >
        <div className="flex flex-wrap gap-3 justify-between">
          <div className="hca-filters flex p-1 bg-[#fcfcfc] rounded-xl">
            {["Active escalations", "All"].map((label, i) => (
              <button
                className="px-6 rounded-lg aria-pressed:bg-white aria-pressed:text-black"
                key={label}
                aria-pressed={active === (i === 0)}
                onClick={() => setActive(i === 0)}
              >
                {label}
              </button>
            ))}
          </div>
          <SearchInput
            label="Search patients"
            value={query}
            onChange={setQuery}
          />
        </div>
        <div className="mt-4" role="region" aria-label="Patient results">
          <table>
            <thead>
              <tr>
                <th>Patients</th>
                <th>Latest NEWS2</th>
                <th>Last observation</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link
                      className="patient-link"
                      href={base + "/patients/" + p.id}
                    >
                      <b>{p.id}</b>
                      {p.name}
                      <small>{p.bed}</small>
                    </Link>
                    <button
                      className="quick-view"
                      onClick={() => pick(p.id)}
                      aria-label={"Preview " + p.name}
                    >
                      Quick view
                    </button>
                  </td>
                  <td className={p.highlightScore ? "text-[#a40a0d]" : ""}>
                    {p.score}
                  </td>
                  <td>{p.lastObservation}</td>
                  <td>
                    <StatusBadge tone={p.tone}>{p.status}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && (
            <p className="p-6 text-center" role="status">
              No matching patients
            </p>
          )}
        </div>
      </section>
      {preview && <PatientDrawer id={preview} close={() => pick("")} />}
    </>
  );
}
