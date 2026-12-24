import Link from "next/link";
import { useId, type ReactNode } from "react";

export function AuthHeading({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <header>
      <p className="cf-kicker">Staff portal</p>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
export function EmailField() {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>Work email</label>
      <input
        id={id}
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="name@hospital.org"
        maxLength={100}
      />
    </div>
  );
}
export function AuthSwitch({ signup = false }: { signup?: boolean }) {
  return (
    <p className="cf-switch">
      {signup ? "Already have an account? " : "New to CareFlow? "}
      <Link href={signup ? "/login" : "/signup"}>
        {signup ? "Log in" : "Request access"}
      </Link>
    </p>
  );
}
export function SubmitButton({
  children,
  pending = false,
  disabled = false,
}: {
  children: ReactNode;
  pending?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="submit"
      className="cf-submit"
      disabled={pending || disabled}
      aria-busy={pending}
    >
      {children}
      <svg
        width="19"
        height="19"
        viewBox="0 0 20 20"
        stroke="currentColor"
        strokeWidth="1.75"
        fill="none"
        aria-hidden="true"
      >
        <path d="M3 10h14m-6-6 6 6-6 6" />
      </svg>
    </button>
  );
}
