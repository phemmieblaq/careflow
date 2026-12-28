"use server";
import { api } from "@/lib/session";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
export async function updateShift(actor: string, body: object) {
  const me = await api("me");
  if (me.status === 401) redirect("/login");
  if (!me.ok || (await me.json()).id !== actor)
    return "Account changed. Reload this page.";
  const response = await api("ward/shifts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (response?.status === 401) redirect("/login");
  refresh();
  if (response?.ok) return "";
  if (response && [400, 409].includes(response.status))
    return (
      (await response.json().catch(() => null))?.error ?? "Check your entries."
    );
  return "Unable to save. Check your connection and permissions.";
}
