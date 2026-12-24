"use client";
import { useState } from "react";
import { stamp } from "@/lib/demo/records";
export type Point = { at: number; value: number };
export function Spark({ values }: { values: number[] }) {
  if (!values.length) return null;
  const low = Math.min(...values),
    high = Math.max(...values);
  const line = values
    .map((v, i) =>
      [
        2 + (i * 94) / Math.max(1, values.length - 1),
        high === low ? 19 : 31 - (26 * (v - low)) / (high - low),
      ].join(","),
    )
    .join(" ");
  return (
    <svg className="spark" viewBox="0 0 100 38" fill="none" aria-hidden="true">
      <polygon
        points={"2,38 " + line + " 96,38"}
        fill="currentColor"
        opacity=".1"
      />
      <polyline
        points={line}
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
export default function Trend({
  points,
  label,
}: {
  points: Point[];
  label: string;
}) {
  const [hover, focus] = useState<number>();
  if (!points.length)
    return <p className="empty">No values for this period.</p>;
  const values = points.map((p) => p.value),
    min = Math.min(...values) - 1,
    max = Math.max(...values) + 1;
  const index =
    hover !== undefined && points[hover] ? hover : points.length - 1;
  const selected = points[index];
  const elapsed = points.at(-1)!.at - points[0].at;
  const coords = points.map((p) => ({
    x: elapsed ? 36 + (528 * (p.at - points[0].at)) / elapsed : 300,
    y: 175 - (150 * (p.value - min)) / (max - min),
  }));
  return (
    <div className="interactive-chart">
      <div className="spread">
        <b>{label}</b>
        <output>
          {stamp(selected.at)} · <b>{selected.value}</b>
        </output>
      </div>
      <svg
        className="trend"
        viewBox="0 0 600 200"
        role="img"
        aria-label={label + " from oldest to newest"}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect(),
            x = (600 * (e.clientX - box.left)) / box.width;
          focus(
            coords.reduce(
              (best, p, i) =>
                Math.abs(p.x - x) < Math.abs(coords[best].x - x) ? i : best,
              0,
            ),
          );
        }}
      >
        {[25, 75, 125, 175].map((y) => (
          <path key={y} d={"M36 " + y + "H565"} stroke="var(--line)" />
        ))}
        <polyline
          fill="none"
          stroke="var(--link)"
          strokeWidth={3}
          points={coords.map((p) => p.x + "," + p.y).join(" ")}
        />
        <line
          x1={coords[index].x}
          x2={coords[index].x}
          y1="15"
          y2="184"
          stroke="var(--mint)"
          strokeDasharray="4 4"
        />
        {coords.map(({ x, y }, i) => (
          <circle
            cx={x}
            cy={y}
            fill="var(--mint)"
            key={i}
            r={i === index ? 8 : 4}
          >
            <title>
              {stamp(points[i].at)} · {points[i].value}
            </title>
          </circle>
        ))}
      </svg>
      {points.length > 1 && (
        <input
          type="range"
          aria-label={"Explore " + label}
          aria-valuetext={stamp(selected.at) + ", " + selected.value}
          min={0}
          max={points.length - 1}
          value={index}
          onChange={(e) => focus(Number(e.target.value))}
        />
      )}
      <div className="spread">
        <small>{stamp(points[0].at)}</small>
        <small>{stamp(points.at(-1)!.at)}</small>
      </div>
    </div>
  );
}
