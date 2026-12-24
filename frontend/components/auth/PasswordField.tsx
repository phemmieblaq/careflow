"use client";

import Image from "next/image";
import { useState } from "react";

type PasswordFieldProps = {
  name: string;
  label: string;
  minLength?: number;
  current?: boolean;
};

export default function PasswordField({
  name,
  label,
  minLength,
  current,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={current ? "current-password" : "new-password"}
          required
          minLength={minLength}
          maxLength={128}
          aria-describedby={minLength ? name + "-hint" : undefined}
          className="pr-12"
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg hover:bg-slate-100"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}
        >
          <Image src="/auth/eye.svg" alt="" width={20} height={20} />
          {visible && (
            <span className="absolute w-5 rotate-45 border-t-2 border-slate-600" />
          )}
        </button>
      </div>
      {minLength && (
        <p id={name + "-hint"} className="mt-1 text-sm text-slate-600">
          Use at least {minLength} characters.
        </p>
      )}
    </div>
  );
}
