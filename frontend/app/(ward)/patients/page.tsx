"use client";
import { useWard } from "@/components/ward/context";
import PatientTable from "@/components/dashboard/PatientTable";
export default function Patients() {
  const { patients, ward, base } = useWard();
  return (
    <>
      <h1>Patients</h1>
      <p className="subtitle">
        {ward} · {patients.length} assigned patients
      </p>
      <PatientTable base={base} patients={patients} defaultActiveOnly={false} />
    </>
  );
}
