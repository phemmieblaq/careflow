"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWard } from "../ward/context";
import { useCases } from "../ward/Cases";
import { useNotes } from "../ward/Notes";
import { stamp } from "@/lib/demo/records";
import Overlay from "./Overlay";

export function Commands({
  links,
  close,
}: {
  links: { label: string; href: string }[];
  close: () => void;
}) {
  const { base, open, role, patients, data } = useWard();
  const router = useRouter(),
    notes = useNotes(),
    cases = useCases();
  const [query, set] = useState("");
  const [highlight, select] = useState(0);
  const go = (href: string) => () => router.push(href);
  const entries = links.map((l) => ({
    title: l.label,
    description: "Go to page",
    run: go(l.href),
  }));
  if (role === "Admin") {
    for (const p of data.people)
      entries.push({
        title: p.name,
        description: p.id + " · " + p.ward,
        run: go("/admin/patients"),
      });
    for (const s of data.staff)
      entries.push({
        title: s.name,
        description: s.role + " · " + s.ward,
        run: go("/admin/staff"),
      });
  } else {
    entries.unshift(
      {
        title: "Record observation",
        description: "Quick action",
        run: () => open("observation"),
      },
      {
        title: "Write a handover note",
        description: "Quick action",
        run: () => open("handover"),
      },
    );
    const name = (id: string) => patients.find((p) => p.id === id)?.name;
    for (const p of patients)
      entries.push({
        title: p.name,
        description: [
          p.id,
          p.bed,
          p.status,
          p.active ? "active escalation" : "",
          "NEWS2 " + p.score,
        ]
          .filter(Boolean)
          .join(" · "),
        run: go(base + "/patients/" + p.id),
      });
    for (const c of cases)
      entries.push({
        title: "Escalation · " + name(c.patient),
        description: c.events.at(-1)!.stage + " · " + c.reason,
        run: () => open("case", c.id),
      });
    for (const n of notes)
      entries.push({
        title: "Handover · " + name(n.patient),
        description: stamp(n.at) + " · " + n.body,
        run: () => open("review", n.id),
      });
  }
  const scoreFilter = query.match(
    /news\s*2\s*(above|over|below|under|at least|>=|<=|>|<|=|of)\s*(\d+)/i,
  );
  const tokens = (scoreFilter ? query.replace(scoreFilter[0], "") : query)
    .toLowerCase()
    .replace(/news\s+2/g, "news2")
    .split(/[^a-z0-9]+/)
    .filter(
      (t) =>
        t &&
        ![
          "show",
          "please",
          "me",
          "all",
          "patients",
          "patient",
          "with",
          "a",
          "in",
          "the",
          "find",
          "for",
          "who",
          "are",
          "have",
          "has",
          "an",
          "of",
        ].includes(t),
    )
    .map((t) =>
      t === "escalations" ? "escalation" : t === "handovers" ? "handover" : t,
    );
  const matches = entries.filter((e) => {
    if (scoreFilter) {
      const score = e.description.match(/NEWS2 (\d+)$/);
      if (!score) return false;
      const n = Number(score[1]),
        value = Number(scoreFilter[2]),
        op = scoreFilter[1].toLowerCase();
      if (
        !(["over", "above", ">"].includes(op)
          ? n > value
          : ["under", "below", "<"].includes(op)
            ? n < value
            : ["at least", ">="].includes(op)
              ? n >= value
              : op === "<="
                ? n <= value
                : n === value)
      )
        return false;
    }
    return tokens.every((t) =>
      (e.title + " " + e.description).toLowerCase().includes(t),
    );
  });
  const index = Math.min(highlight, Math.max(0, matches.length - 1));
  function start(entry: (typeof entries)[number]) {
    close();
    entry.run();
  }
  return (
    <Overlay title="Search and actions" close={close}>
      <input
        type="search"
        aria-label="Search workspace"
        value={query}
        placeholder={
          role === "Admin"
            ? "Try a staff name or ward"
            : "Try “patients with pending escalations”"
        }
        onChange={(e) => {
          set(e.target.value);
          select(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && matches[index]) start(matches[index]);
          if (matches.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            const next =
              (index + (e.key === "ArrowUp" ? -1 : 1) + matches.length) %
              matches.length;
            select(next);
            document
              .getElementById("command-" + next)
              ?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      <p className="caption" role="status">
        {matches.length} results · ↑ ↓ to select · Enter to open
      </p>
      {matches.map((e, i) => (
        <button
          id={"command-" + i}
          data-selected={index === i}
          className="command-row"
          key={i}
          onClick={() => start(e)}
        >
          <strong>{e.title}</strong>
          <small>{e.description}</small>
        </button>
      ))}
    </Overlay>
  );
}
export function useFeed() {
  const { actorId, patients, role, directory, board } = useWard();
  const cases = useCases(),
    notes = useNotes();
  const name = (id: string) => patients.find((p) => p.id === id)?.name;
  if (role === "Admin")
    return (directory?.staff ?? [])
      .filter((s) => !s.is_active && !s.ward_id)
      .map((s) => ({
        title: "Access request",
        body: s.first_name + " " + s.last_name,
        at: Date.parse(s.created_at),
        id: s.id,
        kind: "staff",
      }))
      .sort((a, b) => b.at - a.at);
  return [
    ...(board?.events ?? []).map((e) => ({
      id: "shift-" + e.id,
      kind: "shift",
      title: e.action,
      body: [e.actor, e.patient && name(e.patient)].filter(Boolean).join(" · "),
      at: Date.parse(e.created_at),
    })),
    ...cases.flatMap((c) =>
      c.events.map((e) => ({
        title: name(c.patient) + " · " + e.stage,
        at: e.at,
        id: c.id,
        body: e.note,
        kind: "case",
      })),
    ),
    ...notes
      .filter((n) => n.to === actorId)
      .map((n) => ({
        title: "Handover · " + name(n.patient),
        body: n.body,
        at: n.at,
        id: n.id,
        kind: "review",
      })),
  ].sort((a, b) => b.at - a.at);
}
