"use client";
import { accountSettings } from "@/app/(ward)/account";
import {
  createContext,
  useContext,
  useState,
  useOptimistic,
  useTransition,
  type ReactNode,
} from "react";

const defaults = {
  dark: false,
  large: false,
  contrast: false,
  quiet: false,
  collapsed: false,
  alerts: true,
  handovers: true,
};
type Preferences = typeof defaults;
type Controls = {
  options: Preferences;
  toggle: (key: keyof Preferences) => void;
  reset: () => void;
};
const Context = createContext<Controls | null>(null);
export function usePreferences() {
  const controls = useContext(Context);
  if (!controls) throw Error("Preferences missing");
  return controls;
}
export default function PreferencesProvider({
  children,
  actorId,
  initial,
}: {
  children: ReactNode;
  actorId: string;
  initial: Partial<Preferences>;
}) {
  const [options, set] = useOptimistic({ ...defaults, ...initial });
  const [, start] = useTransition();
  const [error, report] = useState("");
  function apply(patch: Partial<Preferences>) {
    start(async () => {
      set((prev) => ({ ...prev, ...patch }));
      report(await accountSettings(actorId, { options: patch }));
    });
  }
  return (
    <Context.Provider
      value={{
        options,
        toggle: (k) => apply({ [k]: !options[k] }),
        reset: () => apply(defaults),
      }}
    >
      {error && <p role="alert">{error}</p>}
      {children}
    </Context.Provider>
  );
}
