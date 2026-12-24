"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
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
const key = "careflow.display.v1";
export default function PreferencesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [options, set] = useState(defaults);
  useEffect(() => {
    function read() {
      try {
        const raw = localStorage.getItem(key);
        set(
          raw
            ? { ...defaults, ...JSON.parse(raw) }
            : {
                ...defaults,
                dark: matchMedia("(prefers-color-scheme:dark)").matches,
              },
        );
      } catch {
        set(defaults);
      }
    }
    const timer = setTimeout(read, 0);
    function sync(e: StorageEvent) {
      if (e.key === key) read();
    }
    window.addEventListener("storage", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", sync);
    };
  }, []);
  function apply(next: Preferences) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Settings still work for this session. */
    }
  }
  return (
    <Context.Provider
      value={{
        options,
        toggle: (k) => apply({ ...options, [k]: !options[k] }),
        reset: () => apply(defaults),
      }}
    >
      {children}
    </Context.Provider>
  );
}
