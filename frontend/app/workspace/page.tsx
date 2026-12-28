import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, sessionCookie } from "@/lib/session";
import { logout } from "../(auth)/login/actions";

async function Destination() {
  if (!(await cookies()).has(sessionCookie)) redirect("/login");
  const me = await api("me").catch(() => null);
  if (me?.status === 401) redirect("/login");
  const user = me?.ok ? await me.json() : null;
  if (user?.role === "super_admin") redirect("/super-admin");
  if (user?.role === "admin") redirect("/admin");
  if (user?.ward && user.role === "nurse") redirect("/nurse");
  if (user?.ward && user.role === "hca") redirect("/");
  return (
    <form action={logout} className="p-8">
      <p role="alert">
        {user
          ? "Contact your administrator for a ward assignment."
          : "Account unavailable. Refresh to retry."}
      </p>
      <button>Log out</button>
    </form>
  );
}
export default function Workspace() {
  return (
    <Suspense fallback={<p>Opening workspace…</p>}>
      <Destination />
    </Suspense>
  );
}
