"use client";
import "../dashboard.css";
import type { ReactNode } from "react";
type SummaryCardProps = {
  icon: ReactNode;
  trend?: ReactNode;
  value: number;
  label: string;
  onClick?: () => void;
};
export default function SummaryCard({
  icon,
  trend,
  value,
  label,
  onClick,
}: SummaryCardProps) {
  const content = (
    <>
      {icon}
      {trend}
      <strong>{value}</strong>
      <span>{label}</span>
    </>
  );
  return onClick ? (
    <button type="button" className="hca-metric" onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="hca-metric">{content}</div>
  );
}
