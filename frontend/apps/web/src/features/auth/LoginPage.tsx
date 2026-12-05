import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Checkbox, FieldError, Label } from '@nihasdesk/ui';
import { useMutation } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { apiPost } from '../../lib/api';
import { safeReturnTo } from '../session/returnTo';
import type { Session } from '../session/types';
import { useStartSession } from '../session/useSession';
import { AuthCard, AuthFooter, authLinkClass } from './AuthLayout';
import { authErrorMessage, isErrorCode } from './errors';
import { Field } from './Field';
import { MfaStep } from './MfaStep';
import { PasswordField } from './PasswordField';
import { emailField, passwordMax } from './schemas';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const startSession = useStartSession();

  const schema = z.object({
    email: emailField(t),
    // Only an upper bound: the API decides, and every failure looks the same (SEC-26).
    password: z.string().min(1, t('validation.required')).max(passwordMax),
    rememberMe: z.boolean(),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });
  const [needsCode, setNeedsCode] = useState(false);
  const finish = (session: Session) => {
    startSession(session);
    void navigate(safeReturnTo(params.get('returnTo')), { replace: true });
  };
  const login = useMutation({
    mutationFn: (values: Values) => apiPost<Session | { mfaRequired: true }>('/api/v1/auth/login', values),
    // People with two-step sign-in get no session yet, only the request for a code.
    onSuccess: (result) => ('mfaRequired' in result ? setNeedsCode(true) : finish(result)),
  });

  const { errors } = form.formState;
  const rememberMe = useWatch({ control: form.control, name: 'rememberMe' });

  if (needsCode) {
    return (
      <MfaStep
        onSignedIn={finish}
        onRestart={() => {
          setNeedsCode(false);
          login.reset();
        }}
      />
    );
  }

  return (
    <AuthCard title={t('auth.login.title')} intro={t('auth.login.intro')}>
      {notice && (
        <p role="status" className="rounded-md bg-success px-3 py-2 text-sm text-success-foreground">
          {t(notice)}
        </p>
      )}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => login.mutate(values))}
      >
        <Field
          label={t('auth.email')}
          type="email"
          autoComplete="username"
          registration={form.register('email')}
          error={errors.email?.message}
        />
        <PasswordField
          label={t('auth.password')}
          autoComplete="current-password"
          registration={form.register('password')}
          error={errors.password?.message}
          aside={
            <Link to="/forgot-password" className={`text-xs ${authLinkClass}`}>
              {t('auth.login.forgot')}
            </Link>
          }
        />
        <div className="flex items-center gap-2">
          <Checkbox
            id="remember-me"
            checked={rememberMe}
            onCheckedChange={(checked) => form.setValue('rememberMe', checked === true)}
          />
          <Label htmlFor="remember-me" className="font-normal">
            {t('auth.rememberMe')}
          </Label>
        </div>
        {login.error && (
          <div className="flex flex-col gap-1">
            <FieldError>{authErrorMessage(login.error, t)}</FieldError>
            {isErrorCode(login.error, 'auth.email_not_verified') && (
              <Link
                to="/check-email"
                state={{ email: form.getValues('email') }}
                className={`self-start text-xs ${authLinkClass}`}
              >
                {t('auth.checkEmail.resend')}
              </Link>
            )}
          </div>
        )}
        <Button type="submit" size="lg" disabled={login.isPending}>
          {t('auth.login.submit')}
        </Button>
        <p className="flex items-center gap-1.5 text-xs text-secondary-foreground">
          <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
          {t('auth.login.twoStepHint')}
        </p>
      </form>
      <AuthFooter>
        {t('auth.login.noAccount')}{' '}
        <Link to="/signup" className={authLinkClass}>
          {t('auth.login.signupLink')}
        </Link>
      </AuthFooter>
    </AuthCard>
  );
}
