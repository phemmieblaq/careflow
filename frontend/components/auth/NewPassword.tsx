"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import FactorField from "./FactorField";
import PasswordField from "./PasswordField";
import { SubmitButton } from "./AuthFields";
import { recoveryAction } from "@/app/security/actions";

export default function NewPassword({ change = false }: { change?: boolean }) {
  const [state, action, busy] = useActionState(recoveryAction, {});
  const [admin, setAdmin] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!change && input.current && location.hash) {
      const code = location.hash.slice(1).replace(/^admin-/, "");
      setAdmin(location.hash.startsWith("#admin-"));
      if (/^[0-9a-f]{64}$/.test(code)) input.current.defaultValue = code;
      history.replaceState(history.state, "", location.pathname);
    }
  }, [change]);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="mode" value={change ? "change" : "reset"} />
      {change ? (
        <PasswordField name="current" label="Current password" current />
      ) : (
        <label>
          Recovery code
          <input
            ref={input}
            type="password"
            name="code"
            autoComplete="one-time-code"
            required
            minLength={64}
            maxLength={64}
          />
        </label>
      )}
      {!change && (
        <details open={admin}>
          <summary>General administrator verification</summary>
          <FactorField optional={!admin} />
        </details>
      )}
      <PasswordField name="password" label="New password" minLength={15} />
      <PasswordField name="confirm" label="Confirm new password" />
      {state.error && (
        <p role="alert" className="text-red-700">
          {state.error}
        </p>
      )}
      <SubmitButton pending={busy}>
        {busy ? "Saving…" : change ? "Change password" : "Reset password"}
      </SubmitButton>
    </form>
  );
}
