"use server";
import { api } from "@/lib/session";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

export async function manage(
  operation: "invite" | "status" | "revoke",
  body: object,
): Promise<{ error?: string; code?: string; emailed?: boolean }> {
  if (!["invite", "status", "revoke"].includes(operation))
    return { error: "Invalid request." };
  const response = await api("super-admin/" + operation, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (response?.status === 401) redirect("/login");
  if (response?.status === 403) redirect("/workspace");
  if (!response?.ok)
    return {
      error:
        response?.status === 409
          ? "Check for an existing account or pending invitation and refresh."
          : "Could not save. Verify your input and connection.",
    };
  refresh();
  return operation === "invite" ? await response.json() : {};
}

export async function acceptInvite(_: string, form: FormData) {
  if (form.get("password") !== form.get("confirm"))
    return "Passwords do not match.";
  form.delete("confirm");
  const response = await api("admin-invitation", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.fromEntries(form)),
  }).catch(() => null);
  if (!response?.ok)
    return "Check your details and invitation code. Contact the sender if the invitation has expired.";
  redirect("/login");
}
