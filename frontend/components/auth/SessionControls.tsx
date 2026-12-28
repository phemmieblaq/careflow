"use client";
import { useActionState, useState } from "react";
import { recoveryAction } from "@/app/security/actions";

export default function SessionControls({
  target,
  email,
}: {
  target: string;
  email?: string;
}) {
  const [state, action, busy] = useActionState(recoveryAction, {});
  const [open, setOpen] = useState(false);
  const [hidden, hide] = useState(false);
  return (
    <div className="my-3 min-w-0 w-full space-y-3">
      <button
        type="button"
        className="font-semibold underline underline-offset-4"
        aria-expanded={open}
        onClick={() => {
          hide(true);
          setOpen(!open);
        }}
      >
        {open
          ? "Close security controls"
          : email
            ? "Password and sessions"
            : "End other sessions"}
      </button>
      {open && (
        <form
          action={action}
          className="grid gap-3"
          onSubmit={() => hide(false)}
        >
          <input type="hidden" name="target" value={target} />
          {email && (
            <>
              <p>
                Verify the identity of {email} through your organisation before
                issuing a code. Deliver it privately.
              </p>
              <label>
                <input type="checkbox" name="verified" required /> I verified
                the staff member’s identity
              </label>
            </>
          )}
          <label>
            Your current password
            <input
              className="block w-full rounded-lg border p-2"
              type="password"
              autoComplete="current-password"
              name="current"
              required
              maxLength={128}
            />
          </label>
          {email && (
            <button
              disabled={busy}
              className="rounded-lg bg-teal-800 p-2 text-white"
              name="mode"
              value="assist"
            >
              Issue recovery code
            </button>
          )}
          <button
            disabled={busy}
            className="rounded-lg border p-2"
            name="mode"
            value="revoke"
          >
            {email ? "End staff sessions" : "End other sessions now"}
          </button>
          {!hidden && state.code && (
            <div role="status" className="min-w-0">
              <p>
                Use at /reset-password within 15 minutes. Closing hides this
                code.
              </p>
              <code className="block break-all">{state.code}</code>
            </div>
          )}
          {!hidden && state.error && <p role="alert">{state.error}</p>}
          {!hidden && state.message && <p role="status">{state.message}</p>}
        </form>
      )}
    </div>
  );
}
