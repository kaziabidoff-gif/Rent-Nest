import type { FieldIssue } from "../../../shared/api/client";

/** Inline validation messages for one field, announced to screen readers. */
export function FieldError({ issues, field }: { issues: FieldIssue[]; field: string }) {
  const messages = issues.filter((issue) => issue.field === field).map((issue) => issue.message);
  if (messages.length === 0) return null;
  return (
    <p className="field-error" role="alert">
      {messages.join(" ")}
    </p>
  );
}
