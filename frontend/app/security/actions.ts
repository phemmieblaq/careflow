"use server";
import { api, sessionCookie } from "@/lib/session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";

type Result = { message?: string; error?: string; code?: string };
export async function recoveryAction(
  _: Result,
  form: FormData,
): Promise<Result> {
  const { mode, email, code, password, confirm, current, target, verified } =
    Object.fromEntries(form);
  if ((mode === "change" || mode === "reset") && password !== confirm)
    return { error: "Passwords do not match." };
  let path = "security";
  let body: object;
  switch (mode) {
    case "request":
      path = "forgot-password";
      body = { email };
      break;
    case "reset":
      path = "reset-password";
      body = { code, password, factor: form.get("factor") };
      break;
    case "assist":
    case "change":
    case "revoke":
      body = {
        action: mode,
        password,
        current,
        target,
        verified: verified === "on",
      };
      break;
    default:
      return { error: "Invalid request." };
  }
  const res = await api("account/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (res?.status === 401) redirect("/login");
  if (res?.status === 429)
    return { error: "Too many attempts. Please wait and try again." };
  if (!res || res.status >= 500)
    return { error: "Service unavailable. Please try again shortly." };
  if (!res.ok)
    return {
      error:
        mode === "reset"
          ? "Check your recovery link and any required authenticator code. Links expire after 15 minutes."
          : mode === "change"
            ? "Check your current password and choose a different new password."
            : "Check your password and account permissions.",
    };
  if (mode === "request")
    return {
      message:
        "If your account is active, check your work inbox for a link that expires in 15 minutes.",
    };
  if (mode === "change" || mode === "reset") {
    if (mode === "reset" && (await cookies()).has(sessionCookie))
      await api("logout", { method: "POST" }).catch(() => null);
    (await cookies()).delete(sessionCookie);
    redirect("/login?password=updated");
  }
  if (mode === "assist") return { code: (await res.json()).code };
  refresh();
  return { message: "Other sessions have ended." };
}
