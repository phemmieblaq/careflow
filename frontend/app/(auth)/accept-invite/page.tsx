"use client";
import { useActionState } from "react";
import {
  AuthHeading,
  EmailField,
  SubmitButton,
} from "@/components/auth/AuthFields";
import PasswordField from "@/components/auth/PasswordField";
import { acceptInvite } from "@/app/super-admin/actions";
import Link from "next/link";

export default function AcceptInvite() {
  const [error, action, pending] = useActionState(acceptInvite, "");
  return (
    <>
      <AuthHeading title="Accept administrator invitation">
        Use the email and one-time code from your invitation. Sign in after
        activation.
      </AuthHeading>
      <form action={action}>
        <div className="cf-pair">
          <label>
            First name
            <input name="first" required maxLength={100} />
          </label>
          <label>
            Last name
            <input name="last" required maxLength={100} />
          </label>
        </div>
        <EmailField />
        <label>
          Invitation code
          <input
            name="code"
            required
            autoComplete="one-time-code"
            type="password"
            minLength={64}
            maxLength={64}
          />
        </label>
        <PasswordField name="password" label="Password" minLength={15} />
        <PasswordField name="confirm" label="Confirm password" minLength={15} />
        {error && <p role="alert">{error}</p>}
        <SubmitButton pending={pending}>
          {pending ? "Activating…" : "Activate administrator account"}
        </SubmitButton>
      </form>
      <p className="cf-switch">
        <Link href="/login">Back to login</Link>
      </p>
    </>
  );
}
