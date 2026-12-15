"use client";

import { useState, type ChangeEventHandler } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordFieldProps {
  id: string;
  name: string;
  /** Used as the accessible name and the placeholder. */
  label: string;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement>;
  autoComplete: "current-password" | "new-password";
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
}

/**
 * Password input with a show/hide toggle. The toggle is a real button with a
 * constant name and aria-pressed, so assistive tech announces its state.
 */
export function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  required = true,
  invalid = false,
  describedBy,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const ToggleIcon = visible ? EyeOff : Eye;

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required={required}
        autoComplete={autoComplete}
        placeholder={label}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        value={value}
        onChange={onChange}
        className="block w-full rounded-lg border border-slate-300 py-3 pl-4 pr-12 text-base placeholder:text-slate-400 focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={`Show ${label.toLowerCase()}`}
        aria-pressed={visible}
        aria-controls={id}
        title={visible ? "Hide" : "Show"}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-slate-500 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <ToggleIcon aria-hidden="true" className="h-5 w-5" />
      </button>
    </div>
  );
}
