import { zodResolver } from '@hookform/resolvers/zod';
import { Button, FieldError, Input, Label, Select } from '@nihasdesk/ui';
import { useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { authErrorMessage } from '../auth/errors';
import { emailField } from '../auth/schemas';
import { useInvite } from './api';

/**
 * Invite by email, on one line (design canvas "Settings"). The labels are for screen readers; the
 * placeholder shows what goes in. Only Owners see the Admin option; the API checks it too.
 */
export function InviteForm({ canInviteAdmin }: { canInviteAdmin: boolean }) {
  const { t } = useTranslation();
  const ids = { heading: useId(), email: useId(), role: useId(), error: useId() };
  const invite = useInvite();

  const schema = z.object({ email: emailField(t), role: z.enum(['member', 'admin']) });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', role: 'member' },
  });
  const emailError = form.formState.errors.email;

  const submit = form.handleSubmit((values) =>
    invite.mutate(values, { onSuccess: () => form.reset({ email: '', role: values.role }) }),
  );

  return (
    <form noValidate onSubmit={submit} aria-labelledby={ids.heading} className="flex flex-col gap-2">
      <h3 id={ids.heading} className="sr-only">
        {t('team.invite.title')}
      </h3>
      <div className="flex flex-wrap gap-2">
        <div className="flex min-w-56 flex-1">
          <Label htmlFor={ids.email} className="sr-only">
            {t('auth.email')}
          </Label>
          <Input
            id={ids.email}
            type="email"
            autoComplete="off"
            placeholder={t('team.invite.placeholder')}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? ids.error : undefined}
            {...form.register('email')}
          />
        </div>
        <Label htmlFor={ids.role} className="sr-only">
          {t('team.role')}
        </Label>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Select
              id={ids.role}
              className="w-auto"
              value={field.value}
              onValueChange={field.onChange}
              options={[
                { value: 'member', label: t('roles.member') },
                ...(canInviteAdmin ? [{ value: 'admin', label: t('roles.admin') }] : []),
              ]}
            />
          )}
        />
        <Button type="submit" disabled={invite.isPending}>
          {t('team.invite.submit')}
        </Button>
      </div>
      {emailError && <FieldError id={ids.error}>{emailError.message}</FieldError>}
      {invite.error && <FieldError>{authErrorMessage(invite.error, t)}</FieldError>}
      {invite.isSuccess && (
        <p role="status" className="text-sm text-success-foreground">
          {t('team.invite.sent')}
        </p>
      )}
    </form>
  );
}
