import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { api } from "@/lib/session";
import NewPassword from "@/components/auth/NewPassword";
import SessionControls from "@/components/auth/SessionControls";
import "./security.css";

const date = (value: string) =>
  new Date(value).toISOString().slice(0, 16).replace("T", " ") + " UTC";
async function Security() {
  const response = await api("account/security").catch(() => null);
  if (response?.status === 401) redirect("/login");
  if (!response?.ok)
    return <p role="alert">Security information unavailable. Please reload.</p>;
  const { id, sessions, events } = await response.json();
  return (
    <main className="min-h-screen bg-slate-50 p-5 text-[#082b45] sm:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link href="/workspace" className="underline">
          ← CareFlow workspace
        </Link>
        <h1 className="text-3xl font-bold">Account security</h1>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section className="security-form space-y-4 rounded-2xl bg-white p-6">
            <h2 className="text-xl font-semibold">Change password</h2>
            <p>Changing your password ends all active sessions.</p>
            <NewPassword change />
          </section>
          <section className="space-y-4 rounded-2xl bg-white p-6">
            <h2 className="text-xl font-semibold">Active sessions</h2>
            {sessions.map(
              (s: { current: boolean; expires_at: string }, index: number) => (
                <p key={index}>
                  {s.current ? "This session" : "Other session"} · Expires{" "}
                  {date(s.expires_at)}
                </p>
              ),
            )}
            <SessionControls target={id} />
            <h2 className="text-xl font-semibold">Recent security activity</h2>
            {!events.length && <p>No recent security changes.</p>}
            {events.map(
              (e: { action: string; created_at: string }, index: number) => (
                <p key={index} className="capitalize">
                  {e.action.replaceAll("_", " ")} · {date(e.created_at)}
                </p>
              ),
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Checking account…</p>}>
      <Security />
    </Suspense>
  );
}
