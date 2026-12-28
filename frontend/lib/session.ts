import "server-only";
import { cookies } from "next/headers";

export const sessionCookie = "careflow_session";

export async function api(path: string, init: RequestInit = {}) {
  const token = (await cookies()).get(sessionCookie)?.value;
  return fetch(new URL("/api/" + path, process.env.CAREFLOW_API_URL ?? "http://backend:4000"), {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    headers: {
      ...(token && path !== "login" ? { Authorization: "Bearer " + token } : {}),
      ...init.headers,
    },
  });
}
