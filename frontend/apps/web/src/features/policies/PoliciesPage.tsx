import {
  Button,
  EmptyState,
  FieldError,
  Input,
  Label,
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from '@nihasdesk/ui';
import type { TFunction } from 'i18next';
import { Banknote, PackageOpen, Pencil, Phone, Plus, RotateCcw, Trash2, Truck } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import { Answers } from '../ai/Answers';
import { formatMoney, moneyInput, parseMoney } from '../catalog/money';
import { useSession } from '../session/useSession';
import { SectionCard } from '../settings/SectionCard';
import {
  usePolicies,
  useSavePolicies,
  useSaveShippingZones,
  useShippingZones,
  type ShippingZone,
  type ShopPolicies,
  type ZoneInput,
} from './api';
import { Sites } from './Sites';
import { Sources } from './Sources';

const maxZones = 30;

/** Owner and Admin change what the AI tells customers (docs/standards/permissions.md); the API checks it again. */
const canManage = (role: string | undefined) => role === 'owner' || role === 'admin';

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

type ZoneRow = {
  key: string;
  id?: string | undefined;
  name: string;
  areas: string;
  price: string;
  freeOver: string;
  minDays: string;
  maxDays: string;
  currency: string;
};

let rowKey = 0;
const newKey = () => `zone-${++rowKey}`;

const emptyRow = (): ZoneRow => ({
  key: newKey(),
  name: '',
  areas: '',
  price: '',
  freeOver: '',
  minDays: '',
  maxDays: '',
  currency: 'EUR',
});

const toRow = (zone: ShippingZone): ZoneRow => ({
  key: zone.id,
  id: zone.id,
  name: zone.name,
  areas: zone.areas ?? '',
  price: moneyInput(zone.price),
  freeOver: moneyInput(zone.freeOver),
  minDays: zone.minDays === null ? '' : String(zone.minDays),
  maxDays: zone.maxDays === null ? '' : String(zone.maxDays),
  currency: zone.currency,
});

const days = (text: string) => {
  const value = text.trim();
  if (!value) return null;
  return /^\d{1,3}$/.test(value) && Number(value) <= 365 ? Number(value) : undefined;
};

/** The rows as the API wants them, or the key of the first row that isn't valid. */
function toInput(rows: ZoneRow[]): { zones: ZoneInput[] } | { invalid: string } {
  const zones: ZoneInput[] = [];
  for (const row of rows) {
    const price = parseMoney(row.price);
    const freeOver = parseMoney(row.freeOver);
    const minDays = days(row.minDays);
    const maxDays = days(row.maxDays);
    if (
      !row.name.trim() ||
      price === null ||
      price === undefined ||
      freeOver === undefined ||
      minDays === undefined ||
      maxDays === undefined ||
      (minDays !== null && maxDays !== null && maxDays < minDays)
    ) {
      return { invalid: row.key };
    }
    zones.push({
      ...(row.id ? { id: row.id } : {}),
      name: row.name.trim(),
      areas: row.areas.trim() || null,
      price,
      currency: row.currency,
      freeOver,
      minDays,
      maxDays,
    });
  }
  return { zones };
}

/** "2–4 days", "3 days", "From 2 days", "Up to 5 days", or null when no days are set. */
function deliveryText({ minDays: min, maxDays: max }: ShippingZone, t: TFunction): string | null {
  if (min !== null && max !== null) {
    return min === max
      ? t('policies.zones.days', { count: min })
      : t('policies.zones.dayRange', { min, max });
  }
  if (min !== null) return t('policies.zones.daysFrom', { count: min });
  if (max !== null) return t('policies.zones.daysUpTo', { count: max });
  return null;
}

/** The zones as a table (design canvas "Shop knowledge"): zone, delivery time and cost. */
function ZoneTable({ zones, labelledBy }: { zones: ShippingZone[]; labelledBy: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';

  return (
    // Inside the card the cells are 8px narrower, so the text lines up with the card's heading.
    <div className="overflow-x-auto px-2 pb-2">
      <Table aria-labelledby={labelledBy} className="[&_td]:px-2 [&_th]:px-2">
        <TableHeader>
          <tr>
            <TableHead>{t('policies.zones.name')}</TableHead>
            <TableHead>{t('policies.zones.delivery')}</TableHead>
            <TableHead className="text-right">{t('policies.zones.cost')}</TableHead>
          </tr>
        </TableHeader>
        <tbody>
          {zones.map((zone) => {
            const delivery = deliveryText(zone, t);
            return (
              <TableRow key={zone.id}>
                <TableCell className="align-top">
                  <p className="font-semibold break-words">{zone.name}</p>
                  {zone.areas && (
                    <p className="text-xs break-words text-secondary-foreground">{zone.areas}</p>
                  )}
                </TableCell>
                <TableCell className="align-top whitespace-nowrap text-secondary-foreground">
                  {delivery ?? <span className="text-muted-foreground">{t('policies.zones.noDays')}</span>}
                </TableCell>
                <TableCell className="text-right align-top whitespace-nowrap">
                  <p className="font-medium tabular-nums">
                    {zone.price === 0
                      ? t('policies.zones.free')
                      : formatMoney(zone.price, zone.currency, language)}
                  </p>
                  {zone.freeOver !== null && zone.price > 0 && (
                    <p className="text-xs text-secondary-foreground">
                      {t('policies.zones.freeFrom', {
                        amount: formatMoney(zone.freeOver, zone.currency, language),
                      })}
                    </p>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}

function ZoneEditor({
  row,
  invalid,
  onChange,
  onRemove,
}: {
  row: ZoneRow;
  invalid: boolean;
  onChange: (row: ZoneRow) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const set = (field: keyof ZoneRow) => (e: { target: { value: string } }) =>
    onChange({ ...row, [field]: e.target.value });

  return (
    <li data-zone={row.key} className="flex flex-col gap-3 border-b px-4 py-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('policies.zones.name')}>
          {(id) => (
            <Input
              id={id}
              maxLength={100}
              placeholder={t('policies.zones.namePlaceholder')}
              value={row.name}
              onChange={set('name')}
            />
          )}
        </Field>
        <Field label={t('policies.zones.areas')}>
          {(id) => (
            <Input
              id={id}
              maxLength={500}
              placeholder={t('policies.zones.areasPlaceholder')}
              value={row.areas}
              onChange={set('areas')}
            />
          )}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label={t('policies.zones.price', { currency: row.currency })}>
          {(id) => <Input id={id} inputMode="decimal" value={row.price} onChange={set('price')} />}
        </Field>
        <Field label={t('policies.zones.freeOver', { currency: row.currency })}>
          {(id) => <Input id={id} inputMode="decimal" value={row.freeOver} onChange={set('freeOver')} />}
        </Field>
        <Field label={t('policies.zones.minDays')}>
          {(id) => <Input id={id} inputMode="numeric" value={row.minDays} onChange={set('minDays')} />}
        </Field>
        <Field label={t('policies.zones.maxDays')}>
          {(id) => <Input id={id} inputMode="numeric" value={row.maxDays} onChange={set('maxDays')} />}
        </Field>
      </div>
      <div className="flex items-center gap-3">
        {invalid && <FieldError className="flex-1">{t('policies.zones.invalid')}</FieldError>}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onRemove}>
          <Trash2 aria-hidden="true" />
          {t('policies.zones.remove')}
        </Button>
      </div>
    </li>
  );
}

type Opener = 'edit' | 'add';

/**
 * Shipping zones: a table for everyone. Owner and Admin press "Edit zones" (or "Add a zone" when there
 * are none) to change them all at once; the focus goes into the first field, and back to the button
 * after Save or Cancel.
 */
function ShippingZones({ zones, canEdit }: { zones: ShippingZone[]; canEdit: boolean }) {
  const { t } = useTranslation();
  const save = useSaveShippingZones();
  const headingId = useId();
  // null while the table shows; the rows being edited otherwise.
  const [rows, setRows] = useState<ZoneRow[] | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  // Which button gets the focus back when the editor closes: "Edit zones", or "Add a zone" when none
  // are left. After a save the new list arrives a moment later, so it waits for that button.
  const returnFocus = useRef<Opener | null>(null);
  const editing = rows !== null;
  const openerKind: Opener = zones.length > 0 ? 'edit' : 'add';

  useEffect(() => {
    if (editing) {
      editor.current?.querySelector('input')?.focus();
    } else if (returnFocus.current === openerKind) {
      returnFocus.current = null;
      opener.current?.focus();
    }
  }, [editing, openerKind]);

  useEffect(() => {
    if (focusKey) editor.current?.querySelector<HTMLInputElement>(`[data-zone="${focusKey}"] input`)?.focus();
  }, [focusKey]);

  function open(withNewRow: boolean) {
    save.reset();
    setInvalid(null);
    setRows([...zones.map(toRow), ...(withNewRow ? [emptyRow()] : [])]);
  }

  function close(next: Opener = openerKind) {
    returnFocus.current = next;
    setInvalid(null);
    setFocusKey(null);
    setRows(null);
  }

  function addRow() {
    const row = emptyRow();
    setRows((current) => [...(current ?? []), row]);
    setFocusKey(row.key);
  }

  function submit() {
    if (!rows) return;
    const result = toInput(rows);
    if ('invalid' in result) {
      setInvalid(result.invalid);
      return;
    }
    setInvalid(null);
    save.mutate(result.zones, { onSuccess: (saved) => close(saved.length > 0 ? 'edit' : 'add') });
  }

  const showEdit = canEdit && !editing && zones.length > 0;
  const showSaved = !editing && save.isSuccess;

  return (
    <SectionCard
      id={headingId}
      icon={<Truck />}
      title={t('policies.zones.title')}
      intro={t('policies.zones.intro')}
      action={
        showEdit || showSaved ? (
          <>
            {showSaved && <span className="text-sm text-success-foreground">{t('aiSettings.saved')}</span>}
            {showEdit && (
              <Button ref={opener} size="sm" variant="outline" onClick={() => open(false)}>
                <Pencil aria-hidden="true" />
                {t('policies.zones.edit')}
              </Button>
            )}
          </>
        ) : null
      }
    >
      {editing ? (
        <div ref={editor} className="flex flex-col border-t">
          {rows.length === 0 ? (
            <p className="border-b px-4 py-4 text-sm text-secondary-foreground">
              {t('policies.zones.empty')}
            </p>
          ) : (
            <ul aria-label={t('policies.zones.title')}>
              {rows.map((row) => (
                <ZoneEditor
                  key={row.key}
                  row={row}
                  invalid={invalid === row.key}
                  onChange={(next) =>
                    setRows((current) => current?.map((r) => (r.key === row.key ? next : r)) ?? null)
                  }
                  onRemove={() => setRows((current) => current?.filter((r) => r.key !== row.key) ?? null)}
                />
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <Button variant="outline" size="sm" disabled={rows.length >= maxZones} onClick={addRow}>
              <Plus aria-hidden="true" />
              {t('policies.zones.add')}
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => close()}>
              {t('team.cancel')}
            </Button>
            <Button size="sm" disabled={save.isPending} onClick={submit}>
              {t('policies.zones.save')}
            </Button>
          </div>
          {save.error && <FieldError className="px-4 pb-3">{authErrorMessage(save.error, t)}</FieldError>}
        </div>
      ) : zones.length === 0 ? (
        <EmptyState
          size="sm"
          as="p"
          icon={Truck}
          title={t('policies.zones.emptyTitle')}
          description={t('policies.zones.emptyText')}
          className="border-t"
        >
          {canEdit && (
            <Button ref={opener} size="sm" variant="outline" onClick={() => open(true)}>
              <Plus aria-hidden="true" />
              {t('policies.zones.add')}
            </Button>
          )}
        </EmptyState>
      ) : (
        <ZoneTable zones={zones} labelledBy={headingId} />
      )}
    </SectionCard>
  );
}

/**
 * The shop's policies as cards (design canvas "Shop knowledge"): shipping notes, then returns and
 * payment side by side, then contact. One form and one Save, as the API takes them together.
 */
function PoliciesForm({ policies, canEdit }: { policies: ShopPolicies; canEdit: boolean }) {
  const { t } = useTranslation();
  const save = useSavePolicies();
  const ids = { shipping: useId(), returns: useId(), payment: useId(), contact: useId() };
  const [values, setValues] = useState({
    shippingNotes: policies.shippingNotes ?? '',
    returnDays: policies.returnDays === null ? '' : String(policies.returnDays),
    returnPolicy: policies.returnPolicy ?? '',
    paymentNotes: policies.paymentNotes ?? '',
    contactPhone: policies.contactPhone ?? '',
    contactEmail: policies.contactEmail ?? '',
    contactAddress: policies.contactAddress ?? '',
    openingHours: policies.openingHours ?? '',
  });
  const [daysInvalid, setDaysInvalid] = useState(false);
  const set = (field: keyof typeof values) => (e: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: e.target.value }));
  const text = (value: string) => value.trim() || null;

  return (
    <form
      noValidate
      aria-label={t('policies.title')}
      onSubmit={(event) => {
        event.preventDefault();
        const returnDays = days(values.returnDays);
        setDaysInvalid(returnDays === undefined);
        if (returnDays === undefined) return;
        save.mutate({
          shippingNotes: text(values.shippingNotes),
          returnDays,
          returnPolicy: text(values.returnPolicy),
          paymentNotes: text(values.paymentNotes),
          contactPhone: text(values.contactPhone),
          contactEmail: text(values.contactEmail),
          contactAddress: text(values.contactAddress),
          openingHours: text(values.openingHours),
        });
      }}
    >
      <fieldset disabled={!canEdit} className="flex min-w-0 flex-col gap-4">
        <SectionCard id={ids.shipping} icon={<PackageOpen />} title={t('policies.shipping')}>
          <div className="px-4 pb-4">
            <Field label={t('policies.shippingNotes')} hint={t('policies.shippingNotesHint')}>
              {(id) => (
                <Textarea
                  id={id}
                  rows={2}
                  maxLength={1000}
                  value={values.shippingNotes}
                  onChange={set('shippingNotes')}
                />
              )}
            </Field>
          </div>
        </SectionCard>
        <div className="grid gap-4 @2xl:grid-cols-2">
          <SectionCard id={ids.returns} icon={<RotateCcw />} title={t('policies.returns')}>
            <div className="flex flex-col gap-3 px-4 pb-4">
              <Field label={t('policies.returnDays')}>
                {(id) => (
                  <Input
                    id={id}
                    className="max-w-40"
                    inputMode="numeric"
                    aria-invalid={daysInvalid || undefined}
                    value={values.returnDays}
                    onChange={set('returnDays')}
                  />
                )}
              </Field>
              {daysInvalid && <FieldError>{t('policies.returnDaysInvalid')}</FieldError>}
              <Field label={t('policies.returnPolicy')}>
                {(id) => (
                  <Textarea
                    id={id}
                    rows={3}
                    maxLength={2000}
                    placeholder={t('policies.returnPolicyPlaceholder')}
                    value={values.returnPolicy}
                    onChange={set('returnPolicy')}
                  />
                )}
              </Field>
            </div>
          </SectionCard>
          <SectionCard id={ids.payment} icon={<Banknote />} title={t('policies.payment')}>
            <div className="flex flex-col gap-3 px-4 pb-4">
              <p className="text-sm">
                <span className="font-semibold">
                  {policies.paymentMethods
                    .map((m) => t(`policies.methods.${m}`, { defaultValue: m }))
                    .join(', ')}
                </span>
                <span className="text-secondary-foreground"> · {t('policies.paymentFixed')}</span>
              </p>
              <Field label={t('policies.paymentNotes')}>
                {(id) => (
                  <Textarea
                    id={id}
                    rows={3}
                    maxLength={1000}
                    value={values.paymentNotes}
                    onChange={set('paymentNotes')}
                  />
                )}
              </Field>
            </div>
          </SectionCard>
        </div>
        <SectionCard
          id={ids.contact}
          icon={<Phone />}
          title={t('policies.contact')}
          intro={t('policies.contactIntro')}
        >
          <div className="flex flex-col gap-3 px-4 pb-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('policies.phone')}>
                {(id) => (
                  <Input
                    id={id}
                    type="tel"
                    maxLength={40}
                    value={values.contactPhone}
                    onChange={set('contactPhone')}
                  />
                )}
              </Field>
              <Field label={t('policies.email')}>
                {(id) => (
                  <Input
                    id={id}
                    type="email"
                    maxLength={254}
                    value={values.contactEmail}
                    onChange={set('contactEmail')}
                  />
                )}
              </Field>
            </div>
            <Field label={t('policies.address')}>
              {(id) => (
                <Input
                  id={id}
                  maxLength={300}
                  value={values.contactAddress}
                  onChange={set('contactAddress')}
                />
              )}
            </Field>
            <Field label={t('policies.openingHours')}>
              {(id) => (
                <Textarea
                  id={id}
                  rows={2}
                  maxLength={500}
                  placeholder={t('policies.openingHoursPlaceholder')}
                  value={values.openingHours}
                  onChange={set('openingHours')}
                />
              )}
            </Field>
          </div>
        </SectionCard>
        {canEdit && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Button type="submit" disabled={save.isPending}>
              {t('aiSettings.save')}
            </Button>
            {save.isSuccess && (
              <span className="text-sm text-success-foreground">{t('aiSettings.saved')}</span>
            )}
            <p className="text-xs text-secondary-foreground">{t('policies.emptyHint')}</p>
          </div>
        )}
        {save.error && <FieldError>{authErrorMessage(save.error, t)}</FieldError>}
      </fieldset>
    </form>
  );
}

/**
 * Settings → Shop knowledge (PRD 4.7, ADR 0020): shipping zones, policies, the FAQ, the website and
 * documents — what the AI may tell customers. Everyone sees it; Owner and Admin change it.
 */
export function PoliciesPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: zones } = useShippingZones();
  const { data: policies } = usePolicies();
  const canEdit = canManage(session?.role);

  return (
    // A container, so Returns and Payment sit side by side only when the content is wide enough.
    <div className="@container flex flex-col gap-4">
      {!canEdit && (
        <p role="note" className="text-sm text-secondary-foreground">
          {t('policies.readOnly')}
        </p>
      )}
      {zones && <ShippingZones zones={zones} canEdit={canEdit} />}
      {policies && <PoliciesForm policies={policies} canEdit={canEdit} />}
      <Answers canEdit={canEdit} />
      <Sites canEdit={canEdit} />
      <Sources canEdit={canEdit} />
    </div>
  );
}
