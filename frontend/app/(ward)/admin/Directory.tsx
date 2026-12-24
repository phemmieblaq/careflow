"use client";
import { useState } from "react";
import { useWard } from "@/components/ward/context";
import { save } from "@/lib/demo/store";
import { uid } from "@/lib/demo/records";
import Button from "@/components/ui/Button";
import SearchInput from "@/components/ui/SearchInput";

export default function Directory({
  kind,
}: {
  kind: "wards" | "patients" | "staff";
}) {
  const { data, notify } = useWard();
  const [query, set] = useState(""),
    [editing, edit] = useState(""),
    [issue, report] = useState("");
  const wards = kind === "wards",
    patients = kind === "patients";
  const noun = wards ? "ward" : patients ? "patient" : "staff member";
  const list = wards
    ? data.wards.map((name) => ({ id: name, name, ward: name, active: true }))
    : patients
      ? data.people
      : data.staff;
  const selected = list.find((p) => p.id === editing);
  const rows = list.filter((p) =>
    [p.name, p.ward, p.id]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function submit(form: FormData, editor: HTMLFormElement) {
    const name = String(form.get("name")).trim(),
      ward = String(form.get("ward")),
      bed = String(form.get("bed")).trim();
    if (!name || (patients && !bed)) {
      report("Complete the required fields.");
      return;
    }
    if (
      wards &&
      data.wards.some(
        (w) => w !== editing && w.toLowerCase() === name.toLowerCase(),
      )
    ) {
      report("That ward already exists.");
      return;
    }
    if (
      patients &&
      data.people.some(
        (p) =>
          p.active &&
          p.id !== editing &&
          p.ward === ward &&
          p.bed.toLowerCase() === bed.toLowerCase(),
      )
    ) {
      report("That bed is already assigned.");
      return;
    }
    if (
      save(data, (d) => {
        if (wards) {
          if (!selected) d.wards.push(name);
          else {
            d.wards = d.wards.map((n) => (n === editing ? name : n));
            for (const p of [...d.staff, ...d.people])
              if (p.ward === editing) p.ward = name;
          }
        } else if (patients) {
          const p = d.people.find((p) => p.id === editing);
          if (p) Object.assign(p, { name, ward, bed });
          else
            d.people.push({
              name,
              ward,
              bed,
              active: true,
              id: "PT-" + (1076 + d.people.length),
            });
        } else {
          const s = d.staff.find((s) => s.id === editing);
          if (s) Object.assign(s, { name, ward });
          else
            d.staff.push({
              name,
              ward,
              role: form.get("role") === "Nurse" ? "Nurse" : "HCA",
              active: true,
              id: uid(),
            });
        }
      })
    ) {
      edit("");
      report("");
      editor.reset();
      notify("Directory saved");
      set("");
    }
  }
  return (
    <>
      <h1 className="capitalize">{kind}</h1>
      <p className="subtitle">
        Demo assignments only · Separate from registered accounts
      </p>
      <div className="directory">
        <section className="panel">
          <SearchInput label={"Search " + kind} value={query} onChange={set} />
          {rows.map((p) => (
            <article className="spread record" key={p.id}>
              <div>
                <b>{p.name}</b>
                <p>
                  {wards
                    ? data.people.filter((r) => r.ward === p.ward && r.active)
                        .length + " active patients"
                    : p.ward +
                      ("bed" in p
                        ? " · Bed " + p.bed + " · " + p.id
                        : "role" in p
                          ? " · " + p.role
                          : "")}
                  {!p.active && (patients ? " · Discharged" : " · Disabled")}
                </p>
              </div>
              <div className="actions">
                <button
                  className="text-action"
                  onClick={() => {
                    edit(p.id);
                    report("");
                    document
                      .getElementById("editor")
                      ?.scrollIntoView({ block: "center" });
                  }}
                >
                  Edit
                </button>
                {!wards && (!patients || p.active) && (
                  <button
                    disabled={patients && data.simulation?.patient === p.id}
                    onClick={() => {
                      if (!confirm("Change the demo status of " + p.name + "?"))
                        return;
                      save(data, (d) => {
                        const row = (patients ? d.people : d.staff).find(
                          (r) => r.id === p.id,
                        );
                        if (row) row.active = !row.active;
                      });
                    }}
                  >
                    {patients ? "Discharge" : p.active ? "Disable" : "Enable"}
                  </button>
                )}
              </div>
            </article>
          ))}
          {!rows.length && <p className="empty">No matches.</p>}
        </section>
        <form
          id="editor"
          key={editing}
          className="panel stack"
          onSubmit={(e) => {
            e.preventDefault();
            const el = e.currentTarget;
            submit(new FormData(el), el);
          }}
        >
          <h2>
            {selected ? "Edit" : "Add"} {noun}
          </h2>
          <label>
            Name
            <input
              required
              name="name"
              maxLength={80}
              defaultValue={selected?.name}
            />
          </label>
          {!wards && (
            <label>
              Assigned ward
              <select name="ward" defaultValue={selected?.ward}>
                {data.wards.map((w) => (
                  <option key={w}>{w}</option>
                ))}
              </select>
            </label>
          )}
          {patients && (
            <label>
              Bed
              <input
                required
                name="bed"
                maxLength={12}
                defaultValue={
                  selected && "bed" in selected ? String(selected.bed) : ""
                }
              />
            </label>
          )}
          {kind === "staff" && !selected && (
            <label>
              Staff role
              <select name="role">
                <option>HCA</option>
                <option>Nurse</option>
              </select>
            </label>
          )}
          {issue && <p role="alert">{issue}</p>}
          <Button type="submit">
            {selected ? "Save changes" : "Add " + noun}
          </Button>
          {selected && (
            <button
              type="button"
              onClick={() => {
                edit("");
                report("");
              }}
            >
              Cancel
            </button>
          )}
        </form>
      </div>
    </>
  );
}
