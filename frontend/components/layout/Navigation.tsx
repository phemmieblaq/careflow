"use client";
import "../dashboard.css";
type NavigationProps<T extends string> = {
  tabs: readonly T[];
  current: T;
  onChange: (tab: T) => void;
};
export default function Navigation<T extends string>({
  tabs,
  current,
  onChange,
}: NavigationProps<T>) {
  return (
    <nav className="hca-navigation flex justify-between w-full sm:w-[348px]">
      {tabs.map((t) => (
        <button
          key={t}
          aria-current={t === current ? "page" : undefined}
          onClick={() => onChange(t)}
        >
          {t}
        </button>
      ))}
    </nav>
  );
}
