"use client";

import { useId, useState, type Dispatch, type FormEvent, type InputHTMLAttributes, type ReactNode, type SetStateAction } from "react";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  help?: ReactNode;
  error?: string;
  full?: boolean;
}

/** A labelled input that shows its own help and its own error. */
export function Field({ label, name, help, error, full = true, type = "text", required, className, ...input }: FieldProps) {
  const id = useId();
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  const described = [help ? `${id}-help` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  const control = (
    <input
      {...input}
      aria-describedby={described}
      aria-invalid={error ? true : undefined}
      className={["field", className].filter(Boolean).join(" ")}
      id={id}
      name={name}
      required={required}
      type={isPassword && revealed ? "text" : type}
    />
  );

  return (
    <div className={full ? "form-field form-field--full" : "form-field"}>
      <label className="field-label" htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="field-reveal">
          {control}
          <button aria-label={revealed ? "Hide password" : "Show password"} onClick={() => setRevealed((shown) => !shown)} type="button">{revealed ? "Hide" : "Show"}</button>
        </div>
      ) : control}
      {error ? <p className="field-error" id={`${id}-error`}>{error}</p> : null}
      {help ? <p className="field-help" id={`${id}-help`}>{help}</p> : null}
    </div>
  );
}

/** The first message for each field in a rejected request. */
export function fieldErrors(fields?: Record<string, string[]>): Record<string, string> {
  return Object.fromEntries(Object.entries(fields ?? {}).map(([name, messages]) => [name, messages[0] ?? ""]));
}

/** For a form's onInput: a field stops complaining once somebody edits it. */
export function clearErrorOnInput(setErrors: Dispatch<SetStateAction<Record<string, string>>>) {
  return (event: FormEvent<HTMLFormElement>) => {
    const { name } = event.target as HTMLInputElement;
    setErrors((errors) => (errors[name] ? { ...errors, [name]: "" } : errors));
  };
}
