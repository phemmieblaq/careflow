"use client";
import { usePreferences } from "@/components/workspace/preferences";
import { useWard } from "@/components/ward/context";
export default function Settings() {
  const { options, toggle, reset } = usePreferences();
  const { role } = useWard();
  const rows = [
    ["dark", "Dark mode", "Use a darker workspace."],
    ["large", "Larger text", "Increase text size in ward views."],
    [
      "contrast",
      "High contrast",
      "Stronger text, borders and focus indicators.",
    ],
    ["quiet", "Reduce motion", "Disable transitions and animated charts."],
    [
      "alerts",
      role === "Admin"
        ? "Simulation notifications"
        : "Escalation notifications",
      "Show updates in the notification centre.",
    ],
    [
      "handovers",
      "Handover notifications",
      "Show incoming notes in the notification centre.",
    ],
  ] as const;
  return (
    <div className="stack">
      <h1>Settings</h1>
      <section className="panel">
        <h2>Workspace preferences</h2>
        <p className="caption">
          Saved on this browser. Notification preferences affect the bell only.
        </p>
        {rows.map(([key, title, description]) =>
          role === "Admin" && key === "handovers" ? null : (
            <label key={key} className="spread record switch-row">
              <span>
                {title}
                <small>{description}</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={options[key]}
                onChange={() => toggle(key)}
              />
            </label>
          ),
        )}
        <button onClick={reset} className="text-action">
          Reset preferences
        </button>
      </section>
      <section className="panel">
        <h2>Install CareFlow</h2>
        <p>
          In a supported browser, open the browser menu and choose Install app
          or Add to Home Screen. The ward demo uses local browser storage.
          Opening a new page requires a connection.
        </p>
      </section>
    </div>
  );
}
