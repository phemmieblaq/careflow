"use client";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Directory } from "@/lib/directory";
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

import { WardContext, type DialogKind } from "./context";
import WardDialog from "./WardDialog";

import { UrgentBanner } from "./News";
import { schedule } from "@/lib/clinical";
import LiveShift from "./LiveShift";
type Session = {
  board: import("@/lib/shift").ShiftBoard | null;
  owner: boolean;
  records: Records;
  role: Role;
  actorId: string;
  actor: string;
  ward: string;
  directory: Directory | null;
  seen: number;
};
export default function WardShell({
  session,
  children,
}: {
  session: Session;
  children: ReactNode;
}) {
  const path = usePathname();
  const router = useRouter();
  const section = path.split("/")[1];
  const required =
    section === "admin" ? "Admin" : section === "nurse" ? "Nurse" : "HCA";
  const allowed = session.role === required;
  useEffect(() => {
    if (!allowed) {
      router.replace("/workspace");
      return;
    }
    const sync = () => router.refresh();
    const timer = setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", sync);
    };
  }, [allowed, router]);
  if (!allowed) return <Skeleton />;
  return (
    <Workspace key={path + session.actorId} session={session} path={path}>
      {children}
    </Workspace>
  );
}

function Workspace({
  session,
  path,
  children,
}: {
  session: Session;
  path: string;
  children: ReactNode;
}) {
  const {
    records: data,
    role,
    actorId,
    actor,
    ward,
    directory,
    seen,
  } = session;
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

    window.addEventListener("offline", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);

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

  const people = data.people.filter((p) => p.active && p.ward === ward);
  const patients = people.map((p) => {
    const last = latest(data, p.id)[0],
      event = current(data, p.id)?.events.at(-1);
    const due = schedule(last, current(data, p.id));
    const overdue = due !== null && now >= due;
    return {
      ...p,
      bed: ward + " · Bed " + p.bed,
      score: last?.score ?? "—",
      lastObservation: last ? stamp(last.at) : "No records",
      active: !!event,
      highlightScore: event?.stage === "Pending",
      status:
        [
          event?.stage,
          due === 0
            ? "Continuous monitoring"
            : overdue
              ? "Observation overdue"
              : "",
        ]
          .filter(Boolean)
          .join(" · ") || (last ? "Recorded" : "No observation"),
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
        board: session.board,
        directory,
        seen,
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
      <div>
        <Chrome path={path} allowed={true}>
          <main id="ward-content" tabIndex={-1} className="px-4 lg:px-8 pb-6">
            <div className="ward-status">
              <span>
                {ward} · {role}
                {offline && " · Offline · saving unavailable"}
              </span>
              {session.owner && (
                <Link href="/super-admin">Super Admin dashboard</Link>
              )}
              <button onClick={() => window.location.reload()}>Refresh</button>
            </div>
            {session.board && <LiveShift board={session.board} />}
            {!admin && <UrgentBanner />}
            {message && (
              <div className="notice" role="status">
                {message}
              </div>
            )}
            {!admin && !["settings", "profile"].includes(section) && (
              <div className="hca-toolbar">
                {!section && !admin && (
                  <div>
                    <h1>Ward overview</h1>
                    <p className="caption">
                      {patients.length} ward patients · {ward}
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
                error=""
                close={() => setDialog(undefined)}
              />
            )}
          </main>
        </Chrome>
      </div>
    </WardContext.Provider>
  );
}
