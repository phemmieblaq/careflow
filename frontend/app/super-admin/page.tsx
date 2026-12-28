import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { api } from "@/lib/session";
import { logout } from "../(auth)/login/actions";
import AccessPanel from "./AccessPanel";

export const metadata = { title: "Super Admin | CareFlow" };
async function Dashboard() {
  const response = await api("super-admin").catch(() => null);
  if (response?.status === 401) redirect("/login");
  if (response?.status === 403) redirect("/workspace");
  if (!response?.ok)
    return (
      <p className="p-8">
        Administrator service unavailable. Refresh to retry.
      </p>
    );
  const data = await response.json();
  return (
    <main className="min-h-screen bg-slate-50 text-[#082b45]">
      <header className="bg-[#082b45] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-5 px-5 py-5">
          <strong className="mr-auto text-xl">CareFlow</strong>
          <Link href="/admin" className="underline underline-offset-4">
            Ward administration
          </Link>
          <Link href="/security">Account security</Link>
          <form action={logout}>
            <button className="rounded-lg border border-white/50 px-4 py-2">
              Log out
            </button>
          </form>
        </div>
      </header>
      <section className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        <div>
          <p className="font-semibold tracking-wide text-teal-700">
            Super Admin
          </p>
          <h1 className="mt-1 text-3xl font-bold">Administrator access</h1>
        </div>
        <Link
          href="/admin/staff"
          prefetch={false}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-teal-900 hover:bg-teal-100"
        >
          <span>
            <strong className="block text-lg">
              Pending staff requests ({data.pendingStaff})
            </strong>
            HCA and nurse registrations awaiting approval
          </span>
          <span className="font-semibold underline underline-offset-4">
            Review staff requests →
          </span>
        </Link>
        <AccessPanel {...data} />
      </section>
    </main>
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p className="p-8">Checking access…</p>}>
      <Dashboard />
    </Suspense>
  );
}
