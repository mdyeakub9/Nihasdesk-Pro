import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldError,
} from '@nihasdesk/ui';
import { LockKeyhole } from 'lucide-react';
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
      <DialogContent size="sm" onPointerDownOutside={(event) => event.preventDefault()}>
        <DialogHeader icon={<LockKeyhole />} closeLabel={t('actions.close')}>
          <DialogTitle>{t('account.reauth.title')}</DialogTitle>
          <DialogDescription>{t('account.reauth.intro')}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={form.handleSubmit(({ password }) => password && check.mutate(password))}
        >
          <DialogBody>
            <Field
              label={t('auth.password')}
              type="password"
              autoComplete="current-password"
              autoFocus
              hint={t('account.reauth.window')}
              registration={form.register('password')}
            />
            {check.error && <FieldError>{authErrorMessage(check.error, t)}</FieldError>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              {t('team.cancel')}
            </Button>
            <Button type="submit" disabled={check.isPending}>
              {t('account.reauth.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
