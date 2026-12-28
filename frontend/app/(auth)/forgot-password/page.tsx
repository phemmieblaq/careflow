"use client";
import Link from "next/link";
import { useActionState } from "react";
import {
  AuthHeading,
  EmailField,
  SubmitButton,
} from "@/components/auth/AuthFields";
import { recoveryAction } from "@/app/security/actions";

export default function Forgot() {
  const [state, action, busy] = useActionState(recoveryAction, {});
  return (
    <>
      <AuthHeading
        title={state.message ? "Check your inbox" : "Forgot password?"}
      >
        Enter the work email you registered with CareFlow.
      </AuthHeading>
      {state.message ? (
        <p role="status">{state.message}</p>
      ) : (
        <form action={action}>
          <input type="hidden" name="mode" value="request" />
          <EmailField />
          {state.error && <p role="alert">{state.error}</p>}
          <SubmitButton pending={busy}>
            {busy ? "Requesting…" : "Send reset link"}
          </SubmitButton>
        </form>
      )}
      <p className="cf-switch">
        <Link href="/reset-password">Use a recovery code</Link>
      </p>
      <p className="cf-switch">
        <Link href="/login">Back to login</Link>
      </p>
    </>
  );
}
