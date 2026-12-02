import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, FieldError } from '@nihasdesk/ui';
import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { apiPost } from '../../lib/api';
import { authErrorMessage } from '../auth/errors';
import { Field } from '../auth/Field';
import { useReauthStore } from './reauth';

/** Asks for the password before a risky action (ADR 0015); mounted once in the app shell. */
export function ReauthDialog() {
  const { t } = useTranslation();
  const open = useReauthStore((state) => state.open);
  const close = useReauthStore((state) => state.close);
  const form = useForm<{ password: string }>({ defaultValues: { password: '' } });
  const check = useMutation({
    mutationFn: (password: string) => apiPost('/api/v1/account/reauth', { password }),
    onSuccess: () => close(true),
  });
  const { reset: resetForm } = form;
  const { reset: resetCheck } = check;

  useEffect(() => {
    if (open) {
      resetForm({ password: '' });
      resetCheck();
    }
  }, [open, resetForm, resetCheck]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close(false)}>
      {/* Outside clicks don't cancel: only Cancel or Escape do, so a stray click keeps the typed password. */}
      <DialogContent onPointerDownOutside={(event) => event.preventDefault()}>
        <div className="flex flex-col gap-1">
          <DialogTitle className="text-base font-semibold">{t('account.reauth.title')}</DialogTitle>
          <DialogDescription>{t('account.reauth.intro')}</DialogDescription>
        </div>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={form.handleSubmit(({ password }) => password && check.mutate(password))}
        >
          <Field
            label={t('auth.password')}
            type="password"
            autoComplete="current-password"
            autoFocus
            registration={form.register('password')}
          />
          {check.error && <FieldError>{authErrorMessage(check.error, t)}</FieldError>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => close(false)}>
              {t('team.cancel')}
            </Button>
            <Button type="submit" disabled={check.isPending}>
              {t('account.reauth.submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
