"use server";

export async function requestAccess(data: FormData) {
  const api = process.env.CAREFLOW_API_URL ?? "http://backend:4000";
  const response = await fetch(new URL("/api/signup", api), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(Object.fromEntries(data)),
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 202) return null;
  if (response.status === 400)
    return "Check your name, work email, role and password.";
  return "Registration is unavailable. Please try again later.";
}
