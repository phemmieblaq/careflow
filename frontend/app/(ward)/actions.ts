"use server";

import { api } from "@/lib/session";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

const endpoints = {
  observation: ["patients", "observations"],
  flag: ["patients", "cases"],
  handover: ["patients", "handovers"],
  case: ["cases", "events"],
  review: ["handovers", "review"],
};

export async function writeWard(
  actor: string,
  kind: keyof typeof endpoints,
  id: string,
  body: object,
) {
  if (!Object.hasOwn(endpoints, kind) || !/^[a-z0-9-]+$/i.test(id))
    return "Invalid selection.";
  const me = await api("me");
  if (me.status === 401) redirect("/login");
  if (!me.ok || (await me.json()).id !== actor)
    return "Account changed. Reload this page.";
  const [group, action] = endpoints[kind];
  const response = await api("ward/" + group + "/" + id + "/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401) redirect("/login");
  refresh();
  if (response.ok && kind === "observation") {
    const { news2, caseId } = await response.json();
    return {
      message:
        "Observation saved · NEWS2 " +
        news2.total +
        " · " +
        news2.label +
        (caseId ? " · Case recorded. " : " ") +
        news2.action,
    };
  }
  if (response.ok && kind === "handover") {
    const result = await response.json();
    if (result.revision)
      return {
        revision: String(result.revision),
        message: "Private draft saved",
      };
    if (result.discarded) return "";
    return result.handover_id
      ? ""
      : "Could not confirm delivery. Check From you before retrying.";
  }
  if (kind === "handover" && response.status === 409)
    return "The draft or patient record changed. Reopen the latest draft and check the observations before sending.";
  if (response.ok) return "";
  if (response.status === 409)
    return "A record already exists or the case changed. Check the latest history.";
  if (response.status === 400) return "Check your entries and try again.";
  return "Unable to save. Check your access and reload.";
}

export async function previewNEWS(
  input: object,
): Promise<import("@/lib/clinical").Score | null> {
  const result = await api("ward/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }).catch(() => null);
  return result?.ok ? result.json() : null;
}
