"use client";
import "../dashboard.css";
import type { ReactNode } from "react";
type StatusBadgeProps = {
  tone: "urgent" | "waiting" | "normal";
  children: ReactNode;
};
export default function StatusBadge({ tone, children }: StatusBadgeProps) {
  return (
    <span className="hca-status" data-tone={tone}>
      {children}
    </span>
  );
}
