"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import SessionControls from "@/components/auth/SessionControls";
import Button from "@/components/ui/Button";
import SearchInput from "@/components/ui/SearchInput";
import { editDirectory } from "../account";

export default function Directory({
  kind,
}: {
  kind: "wards" | "patients" | "staff";
}) {
  const { directory, actorId, notify } = useWard();
  const [query, search] = useState("");
  const [editing, edit] = useState("");
  const [issue, report] = useState("");
  const [pending, setPending] = useState(false);
  if (!directory) return null;
  const wards = kind === "wards",
    staff = kind === "staff";
  const wardName = (id: string | null) =>
    directory.wards.find((w) => w.id === id)?.name ?? "Unassigned";
  const rows = wards
    ? directory.wards.map((w) => ({
        id: w.id,
        name: w.name,
        detail: w.is_active ? "Active" : "Inactive",
      }))
    : staff
      ? [...directory.staff]
          .sort(
            (a, b) =>
              Number(!b.is_active && !b.ward_id) -
                Number(!a.is_active && !a.ward_id) ||
              Date.parse(b.created_at) - Date.parse(a.created_at),
          )
          .map((s) => ({
            id: s.id,
            name: s.first_name + " " + s.last_name,
            detail: [
              s.email,
              s.role.toUpperCase(),
              wardName(s.ward_id),
              s.is_active
                ? "Active"
                : s.ward_id
                  ? "Disabled"
                  : "Pending approval",
            ].join(" · "),
          }))
      : directory.patients.map((p) => ({
          id: p.patient_code,
          name: p.first_name + " " + p.last_name,
          detail: [
            p.patient_code,
            wardName(p.ward_id),
            "Bed " + (p.bed ?? "unassigned"),
            p.status,
          ].join(" · "),
        }));
  const visible = rows.filter((r) =>
    (r.name + " " + r.detail)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const patient = directory.patients.find((p) => p.patient_code === editing);
  const member = directory.staff.find((s) => s.id === editing);
  const ward = directory.wards.find((w) => w.id === editing);
  const noun = wards ? "ward" : staff ? "staff account" : "patient";
  function select(id: string) {
    edit(id);
    report("");
  }
  async function submit(el: HTMLFormElement) {
    if (pending) return;
    const form = new FormData(el);
    const values = Object.fromEntries(form);
    const payload = staff
      ? { ...values, active: values.access === "active" }
      : values;
    setPending(true);
    const message = await editDirectory(actorId, kind, editing, payload);
    setPending(false);
    if (message) {
      report(message);
      return;
    }
    el.reset();
    select("");
    search("");
    notify("Directory saved");
  }
  return (
    <>
      <h1 className="capitalize">{kind}</h1>
      {staff && (
        <p className="subtitle">
          Review registered accounts and verify each role before granting
          access.
        </p>
      )}
      <div className="directory">
        <section className="panel">
          <SearchInput
            label={"Search " + kind}
            value={query}
            onChange={search}
          />
          {visible.map((r) => (
            <article className="spread record" key={r.id}>
              <div>
                <b>{r.name}</b>
                <p className="break-words">{r.detail}</p>
              </div>
              <button
                className="text-action"
                disabled={pending}
                onClick={() => {
                  select(r.id);
                  document
                    .getElementById("directory-editor")
                    ?.scrollIntoView({ block: "nearest" });
                }}
              >
                {staff ? "Manage" : "Edit"}
              </button>
            </article>
          ))}
          {!visible.length && <p className="empty">No matches.</p>}
        </section>
        <div id="directory-editor">
          {staff && !member ? (
            <section className="panel">
              <h2>Account approval</h2>
              <p>
                Ask staff to request access through sign-up. Select Manage to
                assign a ward, confirm the role and activate or disable an
                account.
              </p>
            </section>
          ) : (
            <form
              className="panel stack"
              key={editing}
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
            >
              <h2>
                {editing ? "Edit" : "Add"} {noun}
              </h2>
              {wards ? (
                <label>
                  Ward name
                  <input
                    name="name"
                    required
                    maxLength={100}
                    defaultValue={ward?.name}
                  />
                </label>
              ) : (
                <>
                  {member ? (
                    <>
                      <strong>
                        {member.first_name} {member.last_name}
                      </strong>
                      <p>{member.email}</p>
                    </>
                  ) : (
                    <>
                      <label>
                        First name
                        <input
                          name="first"
                          required
                          maxLength={100}
                          defaultValue={patient?.first_name}
                        />
                      </label>
                      <label>
                        Last name
                        <input
                          name="last"
                          required
                          maxLength={100}
                          defaultValue={patient?.last_name}
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Assigned ward
                    <select
                      required
                      name="wardId"
                      defaultValue={member?.ward_id ?? patient?.ward_id ?? ""}
                    >
                      <option value="">Select ward</option>
                      {directory.wards
                        .filter((w) => w.is_active)
                        .map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {member ? (
                    <>
                      <label>
                        Staff role
                        <select name="role" defaultValue={member.role}>
                          <option value="hca">HCA</option>
                          <option value="nurse">Nurse</option>
                        </select>
                      </label>
                      <label>
                        Account access
                        <select
                          name="access"
                          defaultValue={
                            member.is_active ? "active" : "disabled"
                          }
                        >
                          <option value="disabled">Disabled</option>
                          <option value="active">Active</option>
                        </select>
                      </label>
                      <small>
                        Saving ends this staff member’s current sessions.
                      </small>
                    </>
                  ) : (
                    <>
                      <label>
                        Bed
                        <input
                          name="bed"
                          required
                          maxLength={32}
                          defaultValue={patient?.bed ?? ""}
                        />
                      </label>
                      {patient && (
                        <label>
                          Status
                          <select name="status" defaultValue={patient.status}>
                            <option value="active">Active</option>
                            <option value="discharged">Discharged</option>
                            {patient.status === "archived" && (
                              <option value="archived" disabled>
                                Archived
                              </option>
                            )}
                          </select>
                        </label>
                      )}
                    </>
                  )}
                </>
              )}
              {issue && <p role="alert">{issue}</p>}
              <Button disabled={pending} type="submit">
                {pending ? "Saving…" : editing ? "Save changes" : "Add " + noun}
              </Button>
              {editing && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => select("")}
                >
                  Cancel
                </button>
              )}
            </form>
          )}
          {staff && member?.is_active && (
            <SessionControls
              key={"security-" + member.id}
              target={member.id}
              email={member.email}
            />
          )}
        </div>
      </div>
    </>
  );
}
