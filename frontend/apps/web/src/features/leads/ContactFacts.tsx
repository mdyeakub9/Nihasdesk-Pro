import { Button, Input, Label, Select, Textarea } from '@nihasdesk/ui';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { languageName } from '../../lib/format';
import { useUpdateContact, type ContactInput } from './api';

/** Codes the language picker offers; a contact's other code stays in the list. */
const languages = ['it', 'en'];
const none = 'none';

type Facts = { id: string } & ContactInput;

function Field({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={wide ? 'col-span-2 flex flex-col gap-1' : 'flex flex-col gap-1'}>
      <Label htmlFor={id} className="text-xs font-normal text-secondary-foreground">
        {label}
      </Label>
      {children(id)}
    </div>
  );
}

/** Name, phone, email, language and notes of the person, read-only until Edit (PUT /contacts/{id}). */
export function ContactFacts({ facts, onError }: { facts: Facts; onError: (error: unknown) => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ContactInput>(facts);
  const update = useUpdateContact();
  const set = (patch: Partial<ContactInput>) => setDraft((current) => ({ ...current, ...patch }));
  const clean = (value: string | null) => value?.trim() || null;

  const save = () =>
    update.mutate(
      {
        id: facts.id,
        name: clean(draft.name),
        phone: clean(draft.phone),
        email: clean(draft.email),
        language: draft.language,
        notes: clean(draft.notes),
      },
      { onSuccess: () => setEditing(false), onError },
    );

  const rows: [string, string | null][] = [
    [t('leads.drawer.name'), facts.name],
    [t('customer.phone'), facts.phone],
    [t('customer.email'), facts.email],
    [t('leads.drawer.language'), facts.language ? languageName(facts.language, language) : null],
    [t('leads.drawer.notes'), facts.notes],
  ];
  const codes = [...new Set([...languages, ...(facts.language ? [facts.language] : [])])];

  if (!editing)
    return (
      <div className="flex flex-col gap-2">
        <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-y-1.5 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className={value ? 'break-words whitespace-pre-line' : 'text-muted-foreground'}>
                {value ?? '—'}
              </dd>
            </div>
          ))}
        </dl>
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(facts);
              setEditing(true);
            }}
          >
            {t('leads.drawer.editContact')}
          </Button>
        </div>
      </div>
    );

  return (
    <form
      className="grid grid-cols-2 gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Field label={t('leads.drawer.name')}>
        {(id) => (
          <Input
            id={id}
            maxLength={200}
            value={draft.name ?? ''}
            onChange={(e) => set({ name: e.target.value })}
          />
        )}
      </Field>
      <Field label={t('leads.drawer.language')}>
        {(id) => (
          <Select
            id={id}
            value={draft.language ?? none}
            onValueChange={(value) => set({ language: value === none ? null : value })}
            options={[
              { value: none, label: t('leads.drawer.noLanguage') },
              ...codes.map((code) => ({ value: code, label: languageName(code, language) })),
            ]}
          />
        )}
      </Field>
      <Field label={t('customer.phone')}>
        {(id) => (
          <Input
            id={id}
            type="tel"
            maxLength={50}
            value={draft.phone ?? ''}
            onChange={(e) => set({ phone: e.target.value })}
          />
        )}
      </Field>
      <Field label={t('customer.email')}>
        {(id) => (
          <Input
            id={id}
            type="email"
            maxLength={254}
            value={draft.email ?? ''}
            onChange={(e) => set({ email: e.target.value })}
          />
        )}
      </Field>
      <Field label={t('leads.drawer.notes')} wide>
        {(id) => (
          <Textarea
            id={id}
            rows={3}
            maxLength={2000}
            value={draft.notes ?? ''}
            onChange={(e) => set({ notes: e.target.value })}
          />
        )}
      </Field>
      <div className="col-span-2 flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
          {t('leads.drawer.cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={update.isPending}>
          {t('leads.drawer.save')}
        </Button>
      </div>
    </form>
  );
}
