"use client";
import { Spark } from "@/components/workspace/Trend";
import { counts, hour } from "@/lib/demo/activity";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SummaryCard from "@/components/dashboard/SummaryCard";
import PatientTable from "@/components/dashboard/PatientTable";
import Icon from "@/components/ui/Icon";
import { useWard } from "@/components/ward/context";
import Cases, { useCases } from "@/components/ward/Cases";
import Notes, { useNotes } from "@/components/ward/Notes";
export default function Overview() {
  const { patients, base, actorId, role, data, now } = useWard(),
    router = useRouter();
  const notes = useNotes(),
    cases = useCases();
  const ids = new Set(patients.map((p) => p.id));
  const samples = Array.from({ length: 9 }, (_, i) =>
    counts(data, ids, cases, notes, actorId, now - (8 - i) * hour),
  );
  const metrics = [
    ["Group2Regular1", patients.length, "Assigned patients", "patients"],
    [
      "AlertRegular",
      cases.filter((c) => c.events.at(-1)?.stage !== "Closed").length,
      "Active escalations",
      "escalations",
    ],
    [
      "TimeRegular",
      cases.filter((c) => c.events.at(-1)?.stage === "Pending").length,
      "Pending reviews",
      "escalations",
    ],
    [
      "TransferCoreRegular",
      notes.filter((n) => n.to === actorId && !n.read).length,
      "Pending handovers",
      "handover",
    ],
  ] as const;
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 lg:gap-5 mb-5 lg:mb-8">
        {metrics.map(([asset, value, label, to], i) => (
          <SummaryCard
            key={label}
            trend={
              <span
                className="mini-series"
                title={
                  (i === 0
                    ? "Patients observed in preceding 24 hours"
                    : label) + " · Last 8h"
                }
              >
                <Spark values={samples.map((s) => s[i])} />
              </span>
            }
            icon={<Icon name={asset} />}
            value={value}
            label={label}
            onClick={() => router.push(base + "/" + to)}
          />
        ))}
      </div>
      <div className="hca-columns">
        <PatientTable patients={patients} base={base} />
        <div className="stack">
          {role === "Nurse" && (
            <section className="panel">
              <div className="spread">
                <h2>Urgent cases & escalations</h2>
                <Link href="/nurse/escalations">View all</Link>
              </div>
              <Cases limit={2} />
            </section>
          )}
          <Notes limit={3} />
        </div>
      </div>
    </>
  );
}
