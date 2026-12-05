import { FieldError, Input, Label } from '@nihasdesk/ui';
import { useId, type ReactNode } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

/** A labelled control with an optional hint and error; `children` gets the control's ID. */
export function Field({
  label,
  error,
  hint,
  children,
  id,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  id?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      {children(fieldId, hintId)}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  registration,
  type = 'text',
  inputMode,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  registration: UseFormRegisterReturn;
  type?: string;
  inputMode?: 'decimal' | 'numeric';
}) {
  return (
    <Field label={label} error={error} {...(hint ? { hint } : {})}>
      {(id, describedBy) => (
        <Input
          id={id}
          type={type}
          inputMode={inputMode}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          {...registration}
        />
      )}
    </Field>
  );
}

/** A bordered section with a heading (design canvas "Product editor"), and an optional action. */
export function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg border bg-surface p-4.5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id={id} className="flex-1 text-sm font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
