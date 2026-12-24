"use client";
import Link from "next/link";
import { useWard } from "@/components/ward/context";
export default function Admin() {
  const { data } = useWard();
  return (
    <>
      <h1>Administration</h1>
      <p className="subtitle">
        Manage the fictional ward directory and simulation.
      </p>
      <div className="counters">
        {[
          ["Wards", data.wards.length],
          ["Patients", data.people.filter((p) => p.active).length],
          ["Staff", data.staff.filter((p) => p.active).length],
          ["Simulation", data.simulation?.state ?? "Ready"],
        ].map(([name, value]) => (
          <Link key={name} href={"/admin/" + String(name).toLowerCase()}>
            <b>{value}</b>
            {name}
          </Link>
        ))}
      </div>
      <section className="panel">
        <h2>Ward assignments</h2>
        {data.wards.map((ward) => (
          <div key={ward} className="spread record">
            <b>{ward}</b>
            <span>
              {data.people.filter((p) => p.active && p.ward === ward).length}{" "}
              patients
            </span>
            <span>
              {data.staff.filter((p) => p.active && p.ward === ward).length}{" "}
              staff
            </span>
          </div>
        ))}
      </section>
    </>
  );
}
