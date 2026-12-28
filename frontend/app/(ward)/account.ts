"use server";

import { api } from "@/lib/session";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

async function update(
  actor: string,
  path: string,
  method: string,
  body: object,
) {
  const me = await api("me").catch(() => null);
  if (me?.status === 401) redirect("/login");
  if (!me?.ok || (await me.json()).id !== actor)
    return "Unable to verify account. Reload to continue.";
  const result = await api(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (result?.status === 401) redirect("/login");
  if (result?.status === 409) return "This name or bed is already in use.";
  if (!result?.ok) return "Unable to save. Check your entries and connection.";
  refresh();
  return "";
}
export async function accountSettings(actor: string, body: object) {
  return update(actor, "me/preferences", "PATCH", body);
}
export async function editDirectory(
  actor: string,
  kind: string,
  id: string,
  body: object,
) {
  if (
    !["wards", "patients", "staff"].includes(kind) ||
    !/^[-a-z0-9]*$/i.test(id) ||
    (!id && kind === "staff")
  )
    return "Invalid directory entry.";
  return update(
    actor,
    "admin/" + kind + (id ? "/" + id : ""),
    id ? "PATCH" : "POST",
    body,
  );
}
