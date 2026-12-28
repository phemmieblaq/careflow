import { directoryRecords } from "@/lib/directory";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, sessionCookie } from "@/lib/session";
import { wardRecords } from "@/lib/ward";
import { logout } from "../(auth)/login/actions";
import { Suspense, type ReactNode } from "react";
import WardShell from "@/components/ward/WardShell";
import PreferencesProvider from "@/components/workspace/preferences";
import { Skeleton } from "@/components/workspace/Skeleton";
import "./ward.css";
import "./workspace.css";
import "./shift/shift.css";
export const metadata = { title: "CareFlow | Ward" };
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Session>{children}</Session>
    </Suspense>
  );
}

async function Session({ children }: { children: ReactNode }) {
  if (!(await cookies()).has(sessionCookie)) redirect("/login");
  const me = await api("me").catch(() => null);
  if (me?.status === 401) redirect("/login");
  const user = me?.ok ? await me.json() : null;
  const owner = user?.role === "super_admin";
  const admin = owner || user?.role === "admin";
  if (user && !admin && (!user.ward || !["nurse", "hca"].includes(user.role)))
    redirect("/workspace");
  const response =
    user && (await api(admin ? "admin/directory" : "ward").catch(() => null));
  if (response?.status === 401) redirect("/login");
  if (!response?.ok)
    return (
      <form className="p-8" action={logout}>
        Ward unavailable. Refresh or <button>Log out</button>
      </form>
    );
  const snapshot = await response.json();
  const { board, ...clinical } = snapshot;
  const records = admin
    ? directoryRecords(snapshot)
    : wardRecords(clinical, user.ward);
  return (
    <PreferencesProvider
      key={user.id}
      actorId={user.id}
      initial={user.preferences}
    >
      <WardShell
        session={{
          records,
          owner,
          board: board ?? null,
          actorId: user.id,
          actor: user.first_name + " " + user.last_name,
          role: admin ? "Admin" : user.role === "nurse" ? "Nurse" : "HCA",
          ward: user.ward ?? "All wards",
          directory: admin ? snapshot : null,
          seen: user.feed_seen_at ? Date.parse(user.feed_seen_at) : 0,
        }}
      >
        {children}
      </WardShell>
    </PreferencesProvider>
  );
}
