"use client";
import Link from "next/link";
import { useWard } from "@/components/ward/context";
export default function Profile() {
  const { actor, ward, role, base, patients } = useWard();
  return (
    <div className="stack">
      <h1>My profile</h1>
      <section className="panel stack">
        <h2>{actor}</h2>
        <p>
          Demo staff profile · Switch roles using the controls at the top of the
          page.
        </p>
        <div className="facts">
          <div>
            Role<strong>{role}</strong>
          </div>
          <div>
            Location<strong>{ward}</strong>
          </div>
          <div>
            {role === "Admin" ? "Access" : "Assigned patients"}
            <strong>
              {role === "Admin" ? "Directory only" : patients.length}
            </strong>
          </div>
        </div>
        <div className="actions">
          <Link className="text-action" href={base + "/settings"}>
            Preferences
          </Link>
          <Link href="/login">Exit demo</Link>
        </div>
      </section>
    </div>
  );
}
