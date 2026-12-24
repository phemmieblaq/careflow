"use client";
import { useState } from "react";
import {
  AuthHeading,
  EmailField,
  AuthSwitch,
  SubmitButton,
} from "../../../components/auth/AuthFields";
import PasswordField from "../../../components/auth/PasswordField";
import { requestAccess } from "./actions";

export default function SignupForm() {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  if (done)
    return (
      <div role="status" className="text-center">
        <h1>Request received</h1>
        <p>
          If this is a new work email, your account will need approval before
          you can sign in.
        </p>
        <p className="mt-3 text-slate-600">
          Contact your ward administrator for access.
        </p>
        <AuthSwitch signup />
      </div>
    );
  return (
    <>
      <AuthHeading title="Create your account">
        Request access with your work email.
      </AuthHeading>
      <form
        method="post"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pending) return;
          const data = new FormData(e.currentTarget);
          if (data.get("password") !== data.get("confirm")) {
            setError("Passwords do not match.");
            return;
          }
          data.delete("confirm");
          setPending(true);
          setError("");
          try {
            const message = await requestAccess(data);
            if (message) setError(message);
            else setDone(true);
          } catch {
            setError("Could not submit your request. Please try again.");
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="cf-pair">
          {(["first", "last"] as const).map((key) => (
            <div key={key}>
              <label htmlFor={key}>
                {key === "first" ? "First" : "Last"} name
              </label>
              <input
                id={key}
                name={key}
                autoComplete={key === "first" ? "given-name" : "family-name"}
                required
                maxLength={100}
                pattern=".*\S.*"
              />
            </div>
          ))}
        </div>
        <EmailField />
        <div>
          <label htmlFor="role">Staff role</label>
          <select id="role" name="role" required defaultValue="">
            <option value="" disabled>
              Select your role
            </option>
            <option value="hca">Healthcare assistant</option>
            <option value="nurse">Nurse</option>
          </select>
        </div>
        <PasswordField name="password" label="Password" minLength={15} />
        <PasswordField name="confirm" label="Confirm password" />
        {error && (
          <p role="alert" className="text-red-800">
            {error}
          </p>
        )}
        <SubmitButton pending={pending}>
          {pending ? "Submitting…" : "Request access"}
        </SubmitButton>
        <p className="text-center text-sm text-slate-600">
          Your administrator must approve your account.
        </p>
      </form>
      <AuthSwitch signup />
    </>
  );
}
