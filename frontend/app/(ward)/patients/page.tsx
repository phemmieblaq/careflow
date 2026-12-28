"use client";
import { useWard } from "@/components/ward/context";
import PatientTable from "@/components/dashboard/PatientTable";
export default function Patients() {
  const { patients, ward, base, role, board } = useWard();
  return (
    <>
      <h1>Patients</h1>
      <p className="subtitle">
        {ward} · {patients.length} ward patients
      </p>
      {role === "HCA" && board?.shift && (
        <>
          <h2>My patients</h2>
          <PatientTable
            base={base}
            patients={patients.filter((p) =>
              board.assignments.some((a) => a.patient === p.id),
            )}
            defaultActiveOnly={false}
          />
          <h2>Ward directory</h2>
        </>
      )}
      <PatientTable base={base} patients={patients} defaultActiveOnly={false} />
    </>
  );
}
