const paths = {
  Shift: "M5 5h14v16H5zM9 3h6v4H9zM8 13l3 3 5-6",
  Overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  Patients:
    "M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2a6 6 0 0 1 6-5h2a6 6 0 0 1 6 5v2M17 4a4 4 0 0 1 0 8m2 3q3 1 3 5",
  Escalations: "M11 4Q12 2 13 4L22 19Q23 21 21 21H3Q1 21 2 19ZM12 9v5m0 3v.2",
  Handover: "M4 7h16l-4-4M20 17H4l4 4",
  Ward: "M2 5v15m20 0v-7a4 4 0 0 0-4-4h-6v7m-10 0h20M9 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  Analytics: "M4 3v17h17M8 15l4-6 4 3 5-8",
  Settings:
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  Profile: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
  Simulation: "M2 12h5l3-9 4 18 3-9h5",
  Search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  Notifications: "M4 17h16l-2-4V9a6 6 0 1 0-12 0v4ZM10 20q2 3 4 0M12 3V2",
  Moon: "M21 14A9.5 9.5 0 0 1 10 3a9.3 9.3 0 1 0 11 11Z",
  Sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  More: "M4 12h1m6 0h1m6 0h1",
  Collapse:
    "M4 3h16q1 0 1 2v14q0 2-1 2H4q-1 0-1-2V5q0-2 1-2ZM9 3v18m7-12-3 3 3 3",
  Close: "M6 6l12 12M6 18 18 6",
  Exit: "M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5",
};
export type SymbolName = keyof typeof paths | "Wards" | "Staff";
export default function SymbolIcon({ name }: { name: SymbolName }) {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "More" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          paths[
            name === "Wards" ? "Ward" : name === "Staff" ? "Patients" : name
          ]
        }
      />
    </svg>
  );
}
