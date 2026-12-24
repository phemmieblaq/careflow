"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWard } from "../ward/context";
import { stamp } from "@/lib/demo/records";
import { usePreferences } from "./preferences";
import { Commands, useFeed } from "./Commands";
import Overlay from "./Overlay";
import SymbolIcon, { type SymbolName } from "./Symbol";

export default function Chrome({
  path,
  children,
  allowed,
}: {
  path: string;
  children: ReactNode;
  allowed: boolean;
}) {
  const { actor, actorId, role, base, ward, open } = useWard();
  const { options, toggle } = usePreferences(),
    router = useRouter();
  const [panel, set] = useState<"search" | "feed" | "more" | null>(null);
  const key = "careflow.seen." + actorId;
  const [seen, mark] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  });
  const feed = useFeed().filter(
    (e) =>
      allowed && (e.kind === "review" ? options.handovers : options.alerts),
  );
  const count = feed.filter((e) => e.at > seen).length;
  const primary: SymbolName[] =
    role === "Admin"
      ? ["Overview", "Wards", "Patients", "Staff", "Simulation"]
      : [
          "Overview",
          "Patients",
          "Escalations",
          "Handover",
          "Ward",
          "Analytics",
        ];
  const items: SymbolName[] = [...primary, "Profile", "Settings"];
  const links = items.map((name) => ({
    name,
    label: name === "Ward" ? "Digital ward" : name,
    href: name === "Overview" ? base || "/" : base + "/" + name.toLowerCase(),
  }));
  const active = links.find(
    (l) =>
      path === l.href ||
      (l.name === "Patients" && path.startsWith(l.href + "/")),
  );
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        allowed &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        set("search");
      }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [allowed]);
  const close = () => set(null);
  function navItem(l: (typeof links)[number]) {
    return (
      <button
        key={l.name}
        title={l.label}
        aria-label={l.label}
        aria-current={active === l ? "page" : undefined}
        onClick={() => {
          close();
          router.push(l.href);
        }}
      >
        <SymbolIcon name={l.name} />
        <span>{l.label}</span>
      </button>
    );
  }
  const initials = actor
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2);
  return (
    <div
      className="hca-dashboard ward-app workspace"
      data-dark={options.dark}
      data-collapse={options.collapsed}
      data-contrast={options.contrast}
      data-large={options.large}
      data-quiet={options.quiet}
    >
      <a className="skip" href="#ward-content">
        Skip to content
      </a>
      <aside className="rail">
        <Link
          className="wordmark"
          aria-label="CareFlow home"
          href={base || "/"}
        >
          <SymbolIcon name="Simulation" />
          <span>CareFlow</span>
        </Link>
        <nav aria-label="Workspace">
          <small>Workspace</small>
          {links.slice(0, primary.length).map(navItem)}
          <small>Account</small>
          {links.slice(primary.length).map(navItem)}
        </nav>
        <div className="rail-end">
          <Link href="/login" title="Exit demo" aria-label="Exit demo">
            <SymbolIcon name="Exit" />
            <span>Exit demo</span>
          </Link>
          <button
            title="Toggle sidebar"
            aria-label={
              options.collapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            onClick={() => toggle("collapsed")}
          >
            <SymbolIcon name="Collapse" />
            <span>Collapse</span>
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topline">
          <button
            className="mobile-menu tool"
            aria-label="Open navigation"
            onClick={() => set("more")}
          >
            <SymbolIcon name="Collapse" />
          </button>
          <strong>{ward}</strong>
          <button
            disabled={!allowed}
            className="work-search"
            aria-label="Search and actions"
            onClick={() => set("search")}
          >
            <SymbolIcon name="Search" />
            <span>Search workspace</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="tool"
            aria-label={options.dark ? "Light mode" : "Dark mode"}
            onClick={() => toggle("dark")}
          >
            <SymbolIcon name={options.dark ? "Sun" : "Moon"} />
          </button>
          <button
            className="tool bell"
            aria-label={"Notifications, " + count + " unread"}
            onClick={() => set("feed")}
          >
            <SymbolIcon name="Notifications" />
            {count > 0 && <sup>{count > 99 ? "99+" : count}</sup>}
          </button>
          <Link
            href={base + "/profile"}
            className="identity"
            aria-label="My profile"
          >
            <b>{initials}</b>
            <span>
              {actor}
              <small>{role === "HCA" ? "Healthcare assistant" : role}</small>
            </span>
          </Link>
        </header>
        {children}
      </div>
      <nav className="dock" aria-label="Mobile navigation">
        {links.slice(0, 4).map(navItem)}
        <button onClick={() => set("more")}>
          <SymbolIcon name="More" />
          More
        </button>
      </nav>
      {panel === "more" && (
        <Overlay title="Navigation" close={close}>
          <nav className="more-nav">
            {links.map(navItem)}
            <Link href="/login">Exit demo</Link>
          </nav>
        </Overlay>
      )}
      {panel === "search" && allowed && (
        <Commands links={links} close={close} />
      )}
      {panel === "feed" && (
        <Overlay drawer title="Notifications" close={close}>
          <div className="spread">
            <small role="status">{count} unread</small>
            <button
              className="text-action"
              disabled={!count}
              onClick={() => {
                const at = feed[0].at;
                mark(at);
                try {
                  localStorage.setItem(key, String(at));
                } catch {}
              }}
            >
              Mark all read
            </button>
          </div>
          {feed.map((e) => (
            <button
              key={e.id + e.at}
              className="command-row"
              onClick={() => {
                close();
                if (e.kind === "simulation") router.push("/admin/simulation");
                else open(e.kind === "case" ? "case" : "review", e.id);
              }}
            >
              <small>
                {e.at > seen ? "New · " : ""}
                {stamp(e.at)}
              </small>
              <strong>{e.title}</strong>
              <small>{e.body}</small>
            </button>
          ))}
          {!feed.length && <p className="empty">No notifications to show.</p>}
        </Overlay>
      )}
    </div>
  );
}
