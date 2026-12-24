"use client";
import { useEffect, useRef, type ReactNode } from "react";
import SymbolIcon from "./Symbol";
export default function Overlay({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>("input[type=search]")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"workspace-overlay" + (drawer ? " drawer" : "")}
      aria-label={title}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="spread">
          <h2>{title}</h2>
          <button aria-label="Close panel" className="tool" onClick={close}>
            <SymbolIcon name="Close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
