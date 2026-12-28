"use client";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import FactorField from "@/components/auth/FactorField";
import Link from "next/link";
import { login } from "./actions";

import {
  AuthHeading,
  EmailField,
  AuthSwitch,
  SubmitButton,
} from "../../../components/auth/AuthFields";
import PasswordField from "../../../components/auth/PasswordField";

export default function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(login, {});
  const { error, challenge, setup, qr, codes } = state;
  if (codes)
    return (
      <>
        <AuthHeading title="Save your backup codes">
          Keep these single-use codes somewhere private, separate from your
          phone. You won’t see them again.
        </AuthHeading>
        <div className="my-5 grid gap-1 rounded-xl bg-slate-100 p-4 text-center text-sm text-slate-900">
          {codes.map((code) => (
            <code key={code}>{code}</code>
          ))}
        </div>
        <a href="/workspace" className="cf-submit">
          I saved my codes
        </a>
      </>
    );
  if (challenge)
    return (
      <>
        <AuthHeading
          title={setup ? "Set up Google Authenticator" : "Verify your identity"}
        >
          {setup
            ? "In Google Authenticator, tap + and scan this QR code, or enter the setup key. Then enter the six-digit code."
            : "Enter a fresh code from Google Authenticator or one of your saved backup codes."}
        </AuthHeading>
        {qr && (
          <div className="my-3 text-center">
            <Image
              unoptimized
              src={qr}
              alt="Google Authenticator setup QR code"
              width={210}
              height={210}
              className="mx-auto"
            />
            <details>
              <summary>Show setup key</summary>
              <code className="break-all text-sm">{setup}</code>
            </details>
          </div>
        )}
        <form action={action} className="grid gap-4">
          <FactorField setup={!!setup} />
          {error && (
            <p role="alert" className="cf-note">
              {error}
            </p>
          )}
          <SubmitButton pending={pending}>
            {pending ? "Verifying…" : "Verify and continue"}
          </SubmitButton>
        </form>
        <p className="cf-switch">
          <a href="/login">Restart sign-in</a>
        </p>
      </>
    );
  return (
    <>
      <AuthHeading title="Welcome back">
        Log in to your CareFlow account.
      </AuthHeading>
      {params.get("password") === "updated" && (
        <p role="status" className="mb-4 text-teal-800">
          Password updated. All sessions have ended. Sign in with your new
          password.
        </p>
      )}
      <form action={action}>
        <fieldset disabled={pending}>
          <EmailField />
          <PasswordField name="login-password" label="Password" current />
          <label className="cf-remember">
            <input type="checkbox" name="remember" />
            Keep me signed in for up to 8 hours
          </label>
          <SubmitButton pending={pending}>
            {pending ? "Signing in…" : "Log in"}
          </SubmitButton>
        </fieldset>
        {error && (
          <p role="alert" className="cf-note">
            {error}
          </p>
        )}
      </form>
      <p className="cf-switch">
        <Link href="/forgot-password">Forgot password?</Link>
      </p>
      <AuthSwitch />
    </>
  );
}
