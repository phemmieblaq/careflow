"use client";
import { logout } from "@/app/(auth)/login/actions";
import Link from "next/link";
import { useWard } from "@/components/ward/context";
export default function Profile() {
  const { actor, ward, role, base, patients } = useWard();
  return (
    <div className="stack">
      <h1>My profile</h1>
      <section className="panel stack">
        <h2>{actor}</h2>
        <div className="facts">
          <div>
            Role<strong>{role}</strong>
          </div>
          <div>
            Location<strong>{ward}</strong>
          </div>
          <div>
            {role === "Admin" ? "Access" : "Ward patients"}
            <strong>
              {role === "Admin" ? "Directory only" : patients.length}
            </strong>
          </div>
        </div>
        <div className="actions">
          <Link className="text-action" href={base + "/settings"}>
            Preferences
          </Link>
          <Link className="text-action" href="/security">
            Change password and sessions
          </Link>
          <form action={logout}>
            <button>Log out</button>
          </form>
        </div>
      </section>
    </div>
  );
}
