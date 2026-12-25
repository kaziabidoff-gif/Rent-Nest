import type { InputHTMLAttributes } from "react";
import "./input.css";

/** A text box with its name above it. */
export function Input({
  label,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      {label}
      <input {...rest} />
    </label>
  );
}
