import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, FieldError } from '@nihasdesk/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { authErrorMessage } from '../auth/errors';
import { Field } from '../auth/Field';
import { newPasswordField } from '../auth/schemas';
import {
  useChangePassword,
  useDisableMfa,
  useEnableMfa,
  useMfaStatus,
  useNewRecoveryCodes,
  useRevokeOtherSessions,
  useRevokeSession,
  useSessions,
  useStartMfaSetup,
  type MfaSetup,
} from './api';
import { deviceLabel } from './device';
import { QrCode } from './QrCode';

/**
 * One row of the security card (design canvas "Settings"): the name and a line on the left, its
 * state and actions on the right, and anything it opens (a form, the QR code, the devices) below.
 */
function Row({
  id,
  title,
  intro,
  aside,
  children,
}: {
  id: string;
  title: string;
  intro?: string;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-b p-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-60 flex-1 flex-col gap-0.5">
          <h3 id={id} className="text-sm font-semibold">
            {title}
          </h3>
          {intro && <p className="text-xs text-secondary-foreground">{intro}</p>}
        </div>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <span
      className={
        on
          ? 'rounded-full bg-success px-2 py-0.5 text-xs font-semibold text-success-foreground'
          : 'rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-secondary-foreground'
      }
    >
      {children}
    </span>
  );
}

/** Shown once after turning MFA on or asking for new codes; copy or download, then done. */
function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useTranslation();
  const text = codes.join('\n');

  function download() {
    const url = URL.createObjectURL(
      new Blob([`Nihasdesk recovery codes\n\n${text}\n`], { type: 'text/plain' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nihasdesk-recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-md bg-warning px-3 py-2 text-sm text-warning-foreground">
        {t('account.mfa.codesWarning')}
      </p>
      <ul
        aria-label={t('account.mfa.codesLabel')}
        className="grid max-w-md grid-cols-2 gap-1 rounded-md bg-subtle p-3 font-mono text-sm"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={download}>
          {t('account.mfa.download')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(text)}>
          {t('account.mfa.copy')}
        </Button>
        <Button size="sm" onClick={onDone}>
          {t('account.mfa.saved')}
        </Button>
      </div>
    </div>
  );
}

function PasswordRow() {
  const { t } = useTranslation();
  const change = useChangePassword();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const schema = z
    .object({
      currentPassword: z.string().min(1, t('validation.required')),
      newPassword: newPasswordField(t),
      confirmPassword: z.string(),
    })
    .refine((v) => v.newPassword === v.confirmPassword, {
      path: ['confirmPassword'],
      message: t('validation.passwordMismatch'),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const { errors } = form.formState;

  // Opening moves focus into the form; closing puts it back on the button that opened it.
  useEffect(() => {
    if (open) form.setFocus('currentPassword');
    else if (returnFocus.current) {
      returnFocus.current = false;
      opener.current?.focus();
    }
  }, [open, form]);

  function close() {
    returnFocus.current = true;
    form.reset();
    setOpen(false);
  }

  return (
    <Row
      id="security-password"
      title={t('account.password.title')}
      intro={t('account.password.intro')}
      aside={
        !open && (
          <Button
            ref={opener}
            variant="outline"
            onClick={() => {
              change.reset();
              setOpen(true);
            }}
          >
            {t('account.password.submit')}
          </Button>
        )
      }
    >
      {open && (
        <form
          noValidate
          className="flex max-w-sm flex-col gap-3"
          // Built inside the handler: `close` touches a ref, which must not happen during render.
          onSubmit={(event) =>
            void form.handleSubmit(({ currentPassword, newPassword }) =>
              change.mutate({ currentPassword, newPassword }, { onSuccess: close }),
            )(event)
          }
        >
          <Field
            label={t('account.password.current')}
            type="password"
            autoComplete="current-password"
            registration={form.register('currentPassword')}
            error={errors.currentPassword?.message}
          />
          <Field
            label={t('auth.reset.newPassword')}
            type="password"
            autoComplete="new-password"
            hint={t('auth.passwordHint')}
            registration={form.register('newPassword')}
            error={errors.newPassword?.message}
          />
          <Field
            label={t('auth.reset.confirmPassword')}
            type="password"
            autoComplete="new-password"
            registration={form.register('confirmPassword')}
            error={errors.confirmPassword?.message}
          />
          {change.error && <FieldError>{authErrorMessage(change.error, t)}</FieldError>}
          <div className="flex gap-2">
            <Button type="submit" disabled={change.isPending}>
              {t('account.password.submit')}
            </Button>
            <Button type="button" variant="ghost" onClick={close}>
              {t('team.cancel')}
            </Button>
          </div>
        </form>
      )}
      {!open && change.isSuccess && (
        <p role="status" className="text-sm text-success-foreground">
          {t('account.password.changed')}
        </p>
      )}
    </Row>
  );
}

function TwoStepRow() {
  const { t } = useTranslation();
  const { data: status } = useMfaStatus();
  const start = useStartMfaSetup();
  const enable = useEnableMfa();
  const disable = useDisableMfa();
  const newCodes = useNewRecoveryCodes();
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const form = useForm<{ code: string }>({ defaultValues: { code: '' } });
  const error = start.error ?? enable.error ?? disable.error ?? newCodes.error;
  const enabled = status?.enabled === true;
  const pill = <Pill on={enabled}>{enabled ? t('account.mfa.on') : t('account.mfa.off')}</Pill>;

  if (codes) {
    return (
      <Row id="security-mfa" title={t('account.mfa.title')} aside={pill}>
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      </Row>
    );
  }

  if (setup) {
    return (
      <Row id="security-mfa" title={t('account.mfa.title')} intro={t('account.mfa.scan')} aside={pill}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <QrCode value={setup.otpauthUri} label={t('account.mfa.qrLabel')} />
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-xs text-muted-foreground">
              {t('account.mfa.manual')}{' '}
              <code className="rounded bg-subtle px-1 py-0.5 break-all">
                {setup.secret.match(/.{1,4}/g)?.join(' ')}
              </code>
            </p>
            <form
              noValidate
              className="flex max-w-xs flex-col gap-3"
              onSubmit={form.handleSubmit(({ code }) =>
                enable.mutate(code.trim(), {
                  onSuccess: (result) => {
                    setSetup(null);
                    setCodes(result.recoveryCodes);
                  },
                }),
              )}
            >
              <Field
                label={t('auth.mfa.code')}
                autoComplete="one-time-code"
                inputMode="numeric"
                maxLength={6}
                registration={form.register('code')}
              />
              {error && <FieldError>{authErrorMessage(error, t)}</FieldError>}
              <div className="flex gap-2">
                <Button type="submit" disabled={enable.isPending}>
                  {t('account.mfa.turnOn')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setSetup(null)}>
                  {t('team.cancel')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </Row>
    );
  }

  return (
    <Row
      id="security-mfa"
      title={t('account.mfa.title')}
      intro={t('account.mfa.intro')}
      aside={
        enabled ? (
          <>
            {pill}
            <Button
              size="sm"
              variant="outline"
              disabled={newCodes.isPending}
              onClick={() =>
                newCodes.mutate(undefined, { onSuccess: (result) => setCodes(result.recoveryCodes) })
              }
            >
              {t('account.mfa.newCodes')}
            </Button>
            {confirmOff ? (
              <>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={disable.isPending}
                  onClick={() => disable.mutate(undefined, { onSettled: () => setConfirmOff(false) })}
                >
                  {t('account.mfa.confirmOff')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmOff(false)}>
                  {t('team.cancel')}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmOff(true)}>
                {t('account.mfa.turnOff')}
              </Button>
            )}
          </>
        ) : (
          <>
            {pill}
            <Button
              disabled={start.isPending}
              onClick={() => start.mutate(undefined, { onSuccess: setSetup })}
            >
              {t('account.mfa.setUp')}
            </Button>
          </>
        )
      }
    >
      {enabled && (
        <p className="text-xs text-muted-foreground">
          {t('account.mfa.codesLeft', { count: status?.recoveryCodesLeft ?? 0 })}
        </p>
      )}
      {error && <FieldError>{authErrorMessage(error, t)}</FieldError>}
    </Row>
  );
}

function DevicesRow() {
  const { t, i18n } = useTranslation();
  const { data: sessions = [] } = useSessions();
  const revoke = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();
  const format = (iso: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'en', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));

  return (
    <Row
      id="security-devices"
      title={t('account.sessions.title')}
      intro={t('account.sessions.intro')}
      aside={
        sessions.length > 1 && (
          <Button
            size="sm"
            variant="outline"
            disabled={revokeOthers.isPending}
            onClick={() => revokeOthers.mutate(undefined)}
          >
            {t('account.sessions.signOutOthers')}
          </Button>
        )
      }
    >
      <ul aria-labelledby="security-devices" className="flex flex-col divide-y rounded-md border">
        {sessions.map((session) => {
          const { browser, os } = deviceLabel(session.userAgent);
          const name =
            browser && os
              ? t('account.sessions.device', { browser, os })
              : (browser ?? os ?? t('account.sessions.unknown'));
          return (
            <li key={session.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-2 text-sm font-medium">
                  {name}
                  {session.current && <Badge tone="success">{t('account.sessions.thisDevice')}</Badge>}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t('account.sessions.lastActive', { date: format(session.lastSeenAt) })}
                </span>
              </div>
              {!session.current && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(session.id)}
                >
                  {t('account.sessions.signOut')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Row>
  );
}

/**
 * Settings → Security (ADR 0015, design canvas "Settings"): one card with password, two-step
 * sign-in and signed-in devices.
 */
export function SecurityPage() {
  return (
    <div className="rounded-lg border bg-surface">
      <PasswordRow />
      <TwoStepRow />
      <DevicesRow />
    </div>
  );
}
