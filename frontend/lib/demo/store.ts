"use client";
import { useSyncExternalStore } from "react";
import { seed, tick, type Records } from "./records";

const key = "careflow.ward.demo.v1";
let snapshot: Records | null = null;
let warning = "";
const listeners = new Set<() => void>();
function publish() {
  listeners.forEach((fn) => fn());
}
function load() {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) {
      snapshot = seed();
      localStorage.setItem(key, JSON.stringify(snapshot));
    } else snapshot = JSON.parse(stored);
    warning = "";
  } catch {
    snapshot ??= seed();
    warning = "Browser storage unavailable. Changes cannot be saved.";
  }
  publish();
}
function storage(event: StorageEvent) {
  if (event.key === key || !event.key) load();
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) {
    load();
    window.addEventListener("storage", storage);
  }
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", storage);
  };
}
export function useRecords() {
  const data = useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => null,
  );
  const error = useSyncExternalStore(
    subscribe,
    () => warning,
    () => "",
  );
  return { data, error, reload: load };
}
export function save(base: Records, edit: (copy: Records) => void) {
  try {
    const copy: Records = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!copy || copy.version !== base.version) {
      load();
      warning =
        "The ward changed in another tab. Check the updated record and try again.";
      publish();
      return false;
    }
    edit(copy);
    copy.version++;
    localStorage.setItem(key, JSON.stringify(copy));
    snapshot = copy;
    warning = "";
    publish();
    return true;
  } catch {
    warning = "Unable to save in this browser. Check local storage and retry.";
    publish();
    return false;
  }
}
export function advance() {
  const now = Date.now();
  if (
    snapshot?.simulation?.state === "Running" &&
    snapshot.simulation.next <= now
  )
    save(snapshot, (d) => tick(d, now));
}
