"use client";
import { useState, useTransition } from "react";
import SessionControls from "@/components/auth/SessionControls";
import { manage } from "./actions";
type Account = {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
};
type Invite = { id: string; email: string; expires_at: string };
type Event = {
  id: string;
  actor: string;
  action: string;
  target_email: string;
  created_at: string;
};
const panel =
  "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const row =
  "flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 [overflow-wrap:anywhere]";
const secondary =
  "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";
const date = (value: string) =>
  new Date(value).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export default function AccessPanel({
  admins,
  invites,
  events,
}: {
  admins: Account[];
  invites: Invite[];
  events: Event[];
}) {
  const [pending, start] = useTransition();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  function update(
    action: "invite" | "revoke" | "status",
    body: object,
    question?: string,
  ) {
    if (question && !confirm(question)) return;
    start(async () => {
      setCode("");
      setMessage("");
      const result = await manage(action, body);
      if (result.error) setMessage(result.error);
      else if (result.code) {
        setCode(result.code);
        setMessage(
          result.emailed
            ? "Invitation accepted by the mail server."
            : "Email delivery failed. Share the code privately.",
        );
      } else setMessage("Access updated.");
    });
  }
  return (
    <>
      <div className="grid gap-5 lg:grid-cols-[2fr_3fr]">
        <section className={panel}>
          <h2 className="text-xl font-semibold">Invite administrator</h2>
          <p className="my-3 text-sm text-slate-600">
            Use a verified work email with no existing account. The recipient
            will manage all wards and staff.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              update("invite", {
                email: new FormData(e.currentTarget).get("email"),
              });
            }}
          >
            <label className="block">
              Work email
              <input
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                name="email"
                type="email"
                required
                maxLength={100}
                disabled={!!code || pending}
              />
            </label>
            {!code && (
              <button
                disabled={pending}
                className="rounded-lg bg-[#095b92] px-4 py-2 font-semibold text-white"
              >
                Create invitation
              </button>
            )}
          </form>
          {code && (
            <div className="mt-4 space-y-3 rounded-xl bg-teal-50 p-4">
              <p>
                Send this code privately to the verified recipient. It expires
                in 24 hours and is shown once.
              </p>
              <a
                className="underline"
                href="/accept-invite"
                target="_blank"
                rel="noreferrer"
              >
                Open activation page
              </a>
              <code className="block break-all">{code}</code>
              <button
                className={secondary}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      location.origin + "/accept-invite\n" + code,
                    );
                    setMessage("Activation URL and code copied.");
                  } catch {
                    setMessage("Copy the code manually.");
                  }
                }}
              >
                Copy URL and code
              </button>
              <button
                className={secondary}
                onClick={() => {
                  setCode("");
                  setMessage("");
                }}
              >
                Dismiss
              </button>
            </div>
          )}
          <p role="status" className="mt-3">
            {pending ? "Saving…" : message}
          </p>
        </section>
        <section className={panel}>
          <h2 className="mb-3 text-xl font-semibold">
            Pending invitations ({invites.length})
          </h2>
          {!invites.length && <p>No pending invitations.</p>}
          {invites.map((i) => (
            <div key={i.id} className={row}>
              <div>
                <b>{i.email}</b>
                <p>Expires {date(i.expires_at)}</p>
              </div>
              <button
                className={secondary}
                disabled={pending}
                onClick={() =>
                  update(
                    "revoke",
                    { id: i.id },
                    "Revoke invitation for " + i.email + "?",
                  )
                }
              >
                Revoke
              </button>
            </div>
          ))}
          <h2 className="my-3 text-xl font-semibold">
            Administrators ({admins.length})
          </h2>
          {!admins.length && <p>No regular administrators yet.</p>}
          {admins.map((a) => (
            <div key={a.id} role="group" aria-label={a.email} className={row}>
              <div>
                <b>
                  {a.first_name} {a.last_name}
                </b>
                <p>
                  {a.email} · {a.is_active ? "Active" : "Disabled"}
                </p>
              </div>
              <button
                className={secondary}
                disabled={pending}
                onClick={() =>
                  update(
                    "status",
                    { id: a.id, active: !a.is_active },
                    (a.is_active ? "Disable" : "Enable") +
                      " access for " +
                      a.email +
                      "?",
                  )
                }
              >
                {a.is_active ? "Disable" : "Enable"}
              </button>
              {a.is_active && <SessionControls target={a.id} email={a.email} />}
            </div>
          ))}
        </section>
      </div>
      <section className={panel}>
        <h2 className="mb-3 text-xl font-semibold">Recent access history</h2>
        {events.map((e) => (
          <div key={e.id} className={row}>
            <b className="capitalize">{e.action}</b>
            <span>{e.target_email}</span>
            <small>
              By {e.actor} · {date(e.created_at)}
            </small>
          </div>
        ))}
      </section>
    </>
  );
}
