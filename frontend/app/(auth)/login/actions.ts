"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, sessionCookie } from "@/lib/session";

type State = {
  error?: string;
  challenge?: string;
  setup?: string;
  qr?: string;
  codes?: string[];
  remember?: boolean;
};
export async function login(previous: State, form: FormData): Promise<State> {
  const remember = previous.remember ?? form.has("remember");
  try {
    const response = await api("login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        previous.challenge
          ? { challenge: previous.challenge, factor: form.get("factor") }
          : {
              email: form.get("email"),
              password: form.get("login-password"),
            },
      ),
    });
    if (response.status === 401)
      return {
        ...previous,
        error: previous.challenge
          ? "Check your code or restart sign-in if five minutes have passed. After five failed attempts wait 15 minutes."
          : "Check your email and password, or confirm your account is active.",
      };
    if (response.status === 429)
      return {
        ...previous,
        error: "Sign-in is busy. Please try again shortly.",
      };
    if (!response.ok) throw Error();
    const { token, expiresAt, challenge, setup, qr, codes } =
      await response.json();
    if (response.status === 202) return { challenge, setup, qr, remember };
    if (!token) throw Error();
    const jar = await cookies();
    if (jar.has(sessionCookie))
      await api("logout", { method: "POST" }).catch(() => null);
    jar.set(sessionCookie, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      ...(remember ? { expires: new Date(expiresAt) } : {}),
    });
    if (codes?.length) return { codes };
  } catch {
    return { ...previous, error: "Sign-in is unavailable. Please try again." };
  }
  redirect("/workspace");
}

export async function logout() {
  try {
    await api("logout", { method: "POST" });
  } finally {
    (await cookies()).delete(sessionCookie);
    redirect("/login");
  }
}
