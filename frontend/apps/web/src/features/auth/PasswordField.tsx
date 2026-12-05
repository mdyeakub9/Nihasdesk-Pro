import { Button, FieldError, Input, Label } from '@nihasdesk/ui';
import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> & {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string | undefined;
  hint?: string;
  /** Shown at the end of the label row, e.g. the "Forgot password?" link. */
  aside?: ReactNode;
};

/**
 * A password input with a button that shows what was typed (design canvas "Sign in"). The button
 * keeps one name and says whether it is on with aria-pressed, so screen readers hear one thing.
 */
export function PasswordField({ label, registration, error, hint, aside, ...input }: PasswordFieldProps) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={shown ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="pr-10"
          {...input}
          {...registration}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('auth.showPassword')}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
          className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-secondary-foreground"
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}
