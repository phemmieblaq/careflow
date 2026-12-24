"use client";
import "../dashboard.css";
import type { ComponentProps } from "react";
type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "secondary";
};
export default function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={["hca-" + variant, className].join(" ")}
      {...props}
    />
  );
}
