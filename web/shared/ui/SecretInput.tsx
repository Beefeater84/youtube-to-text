"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

type SecretInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

/** Password-style input with an eye button to show or hide what was typed. */
export function SecretInput({ className = "", ...props }: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? "Hide" : "Show";

  return (
    <div className="relative">
      <input
        {...props}
        type={visible ? "text" : "password"}
        spellCheck={false}
        className={`${className} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
        className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
