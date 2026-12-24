"use client";
import Link from "next/link";
import {
  AuthHeading,
  EmailField,
  AuthSwitch,
  SubmitButton,
} from "../../../components/auth/AuthFields";
import PasswordField from "../../../components/auth/PasswordField";

export default function LoginForm() {
  return (
    <>
      <AuthHeading title="Welcome back">
        Log in to your CareFlow account.
      </AuthHeading>
      <form method="post" onSubmit={(e) => e.preventDefault()}>
        <fieldset aria-describedby="login-note">
          <EmailField />
          <PasswordField name="login-password" label="Password" current />
          <label className="cf-remember">
            <input type="checkbox" />
            Remember me for 30 days
          </label>
          <SubmitButton disabled>Log in</SubmitButton>
        </fieldset>
        <p id="login-note" className="cf-note">
          Preview only. Sign-in is unavailable. Use sample details only.
        </p>
      </form>
      <AuthSwitch />
      <p className="cf-switch">
        <Link href="/">Explore the ward demo →</Link>
      </p>
    </>
  );
}
