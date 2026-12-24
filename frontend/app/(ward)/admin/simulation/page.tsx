"use client";
import { useWard } from "@/components/ward/context";
import { current, scenarios, uid, tick } from "@/lib/demo/records";
import { save } from "@/lib/demo/store";
import Button from "@/components/ui/Button";

export default function Simulation() {
  const { data, notify } = useWard(),
    sim = data.simulation;
  const people = data.people.filter((p) => p.active);
  return (
    <>
      <h1>Patient simulation</h1>
      <p className="subtitle">
        Fictional observations · Runs while an admin tab is open
      </p>
      <div className="directory">
        <div className="panel stack">
          <h2>{sim ? sim.scenario + " · " + sim.state : "Start a scenario"}</h2>
          {!sim ? (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                save(data, (d) => {
                  d.simulation = {
                    patient: String(form.get("patient")),
                    scenario: String(form.get("scenario")),
                    run: uid(),
                    state: "Running",
                    step: 0,
                    next: 0,
                  };
                  tick(d, Date.now());
                });
              }}
            >
              <label>
                Demo patient
                <select
                  name="patient"
                  required
                  defaultValue={people.find((p) => !current(data, p.id))?.id}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.ward} · {p.id}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Scenario
                <select name="scenario" defaultValue="Changing">
                  {Object.keys(scenarios).map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <Button disabled={!people.length} type="submit">
                Start simulation
              </Button>
            </form>
          ) : (
            <>
              <p>
                {people.find((p) => p.id === sim.patient)?.name} · {sim.patient}
              </p>
              <progress value={sim.step} max={scenarios[sim.scenario].length} />
              <span>
                {sim.step} of {scenarios[sim.scenario].length} events generated
              </span>
              <div className="actions">
                {["Running", "Paused"].includes(sim.state) && (
                  <>
                    <Button
                      onClick={() =>
                        save(data, (d) => {
                          d.simulation!.state =
                            sim.state === "Running" ? "Paused" : "Running";
                          d.simulation!.next = Date.now() + 10000;
                        })
                      }
                    >
                      {sim.state === "Running" ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        save(data, (d) => {
                          d.simulation!.state = "Stopped";
                        })
                      }
                    >
                      Stop
                    </Button>
                  </>
                )}
                <button
                  onClick={() => {
                    if (
                      !confirm(
                        "Remove this run’s simulated observations and cases, including their review history? Manual observations and handovers will remain.",
                      )
                    )
                      return;
                    if (
                      save(data, (d) => {
                        d.observations = d.observations.filter(
                          (o) => o.run !== sim.run,
                        );
                        d.cases = d.cases.filter((c) => c.run !== sim.run);
                        delete d.simulation;
                      })
                    )
                      notify("Simulation reset");
                  }}
                >
                  Reset run
                </button>
              </div>
            </>
          )}
        </div>
        <aside className="panel stack">
          <h2>How it works</h2>
          <p>
            Four scripted events, ten seconds apart. Changing and Recovery
            include a review flag if the patient has no open case.
          </p>
          <p>
            Keep this tab open. Follow the updates in a second tab using the
            same browser.
          </p>
          <a href="/" target="_blank" rel="noreferrer">
            Open HCA overview ↗
          </a>
          <a href="/nurse" target="_blank" rel="noreferrer">
            Open nurse overview ↗
          </a>
          <small>
            Scores are sample values. No clinical calculation runs here.
          </small>
        </aside>
      </div>
    </>
  );
}
