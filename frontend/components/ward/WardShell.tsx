"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import Chrome from "../workspace/Chrome";
import { Skeleton } from "../workspace/Skeleton";
import Button from "../ui/Button";
import Icon from "../ui/Icon";
import {
  latest,
  current,
  stamp,
  type Role,
  type Records,
} from "@/lib/demo/records";
import { advance, useRecords } from "@/lib/demo/store";
import { WardContext, type DialogKind } from "./context";
import WardDialog from "./WardDialog";

const empty: Records = {
  version: 0,
  people: [],
  staff: [],
  wards: [],
  observations: [],
  cases: [],
  notes: [],
};
export default function WardShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [selected, select] = useState<Record<string, string>>({});
  const role: Role = path.startsWith("/admin")
    ? "Admin"
    : path.startsWith("/nurse")
      ? "Nurse"
      : "HCA";
  const actorId = selected[role] ?? role;
  return (
    <Workspace
      key={path + actorId}
      path={path}
      role={role}
      actorId={actorId}
      switchActor={(id) => select({ ...selected, [role]: id })}
    >
      {children}
    </Workspace>
  );
}
function Workspace({
  role,
  actorId,
  switchActor,
  path,
  children,
}: {
  role: Role;
  actorId: string;
  switchActor: (id: string) => void;
  path: string;
  children: ReactNode;
}) {
  const { data: stored, error, reload } = useRecords();
  const data = stored ?? empty;
  const [dialog, setDialog] = useState<{ kind: DialogKind; id?: string }>();
  const [message, notify] = useState("");
  const [offline, setOffline] = useState(false);
  const [now, setNow] = useState(0);
  const admin = role === "Admin";
  const base = admin ? "/admin" : role === "Nurse" ? "/nurse" : "";
  useEffect(() => {
    const refresh = () => {
      setOffline(!navigator.onLine);
      setNow(Date.now());
    };
    const start = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 30000);
    const sim = admin ? setInterval(advance, 1000) : undefined;
    window.addEventListener("offline", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      clearInterval(sim);
      clearTimeout(start);
      window.removeEventListener("offline", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [admin, data?.version]);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(""), 5000);
      return () => clearTimeout(t);
    }
  }, [message]);

  const account = data.staff.find((s) => s.id === actorId);
  const ward = account?.ward ?? "All wards",
    actor = account?.name ?? "Demo administrator";
  const people = data.people.filter((p) => p.active && p.ward === ward);
  const patients = people.map((p) => {
    const last = latest(data, p.id)[0],
      event = current(data, p.id)?.events.at(-1);
    const overdue = !!last && now - last.at > 3600000;
    return {
      ...p,
      bed: ward + " · Bed " + p.bed,
      score: last?.score ?? "—",
      lastObservation: last ? stamp(last.at) : "No records",
      active: !!event,
      highlightScore: event?.stage === "Pending",
      status:
        event?.stage ??
        (overdue ? "Over 1h ago" : last ? "Recorded" : "No observation"),
      tone:
        event?.stage === "Pending"
          ? ("urgent" as const)
          : event
            ? ("waiting" as const)
            : ("normal" as const),
    };
  });
  const open = (kind: DialogKind, id?: string) => {
    setDialog({ kind, id });
    notify("");
  };
  const section = path.slice(base.length).split("/")[1];
  const patient =
    section === "patients" ? path.split("/patients/")[1] : undefined;
  const staff = data.staff.filter((s) => s.active && s.ward === ward);
  return (
    <WardContext.Provider
      value={{
        data,
        now,
        base,
        role,
        actor,
        actorId,
        ward,
        people,
        patients,
        open,
        notify,
        staff,
      }}
    >
      {!stored && <Skeleton />}
      <div hidden={!stored}>
        <Chrome path={path} allowed={admin || !!account?.active}>
          <main id="ward-content" tabIndex={-1} className="px-4 lg:px-8 pb-6">
            <div className="demo-bar">
              <span>
                <i /> Synthetic data only ·{" "}
                {offline
                  ? "Offline · local changes only"
                  : "Synced across local tabs"}
              </span>
              {!admin &&
                data.staff.filter((s) => s.role === role).length > 1 && (
                  <select
                    aria-label="Demo staff member"
                    value={actorId}
                    onChange={(e) => switchActor(e.target.value)}
                  >
                    {data.staff
                      .filter((s) => s.role === role)
                      .map((s) => (
                        <option value={s.id} key={s.id}>
                          {s.name} · {s.ward}
                        </option>
                      ))}
                  </select>
                )}
              <div>
                {["HCA", "Nurse", "Admin"].map((r) => (
                  <Link
                    key={r}
                    aria-current={r === role ? "page" : undefined}
                    href={r === "HCA" ? "/" : "/" + r.toLowerCase()}
                  >
                    {r}
                  </Link>
                ))}
              </div>
            </div>
            {error && (
              <div className="notice" role="alert">
                {error} <button onClick={reload}>Reload</button>
              </div>
            )}
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            {stored && !admin && !account?.active ? (
              <div className="panel">
                Demo access disabled. Enable this staff member in Admin.
              </div>
            ) : (
              <>
                {!admin && !["settings", "profile"].includes(section) && (
                  <div className="hca-toolbar">
                    {!section && !admin && (
                      <div>
                        <h1>Ward overview</h1>
                        <p className="caption">
                          {patients.length} assigned patients · {ward}
                        </p>
                      </div>
                    )}
                    {!admin && (
                      <div className="hca-actions">
                        <Button
                          variant="secondary"
                          onClick={() => open("handover", patient)}
                        >
                          Write a handover note
                        </Button>
                        <Button onClick={() => open("observation", patient)}>
                          <Icon name="Edit2" />
                          Record observation
                        </Button>
                      </div>
                    )}
                  </div>
                )}
                {children}
                {!admin && dialog && (
                  <WardDialog
                    {...dialog}
                    error={error}
                    close={() => setDialog(undefined)}
                  />
                )}
              </>
            )}
          </main>
        </Chrome>
      </div>
    </WardContext.Provider>
  );
}
