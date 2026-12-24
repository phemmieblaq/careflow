import type { ReactNode } from "react";
import HeartDisplay from "../../components/auth/HeartDisplay";
import "./auth.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="cf-auth">
      <section className="cf-visual" aria-label="CareFlow">
        <div className="cf-brand">
          <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
            <rect width="40" height="40" rx="12" fill="#43e6d2" />
            <path
              d="M6 21h7l4-11 6 20 4-9h7"
              stroke="#082b45"
              fill="none"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          CareFlow
        </div>
        <HeartDisplay />
        <div className="cf-caption">
          <h2>Care in sync.</h2>
          <p>One workspace for your whole ward.</p>
        </div>
      </section>
      <section className="cf-content" aria-label="Staff account">
        <div className="cf-form">{children}</div>
      </section>
    </main>
  );
}
