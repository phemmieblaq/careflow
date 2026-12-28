"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import Cases, { useCases } from "@/components/ward/Cases";
import { Monitoring } from "@/components/ward/News";
import { stages } from "@/lib/demo/records";
export default function Escalations() {
  const { ward } = useWard(),
    cases = useCases();
  const [stage, set] = useState<string>();
  return (
    <>
      <div className="spread">
        <h1>Escalations</h1>
        <button className="text-action" onClick={() => set(undefined)}>
          Show all
        </button>
      </div>
      <p className="subtitle">Records in {ward}</p>
      <div className="counters">
        {stages.map((s) => (
          <button
            key={s}
            aria-pressed={s === stage}
            onClick={() => set(stage === s ? undefined : s)}
          >
            <b>{cases.filter((c) => c.events.at(-1)?.stage === s).length}</b>
            {s}
          </button>
        ))}
      </div>
      <Cases stage={stage} />
      <Monitoring />
    </>
  );
}
