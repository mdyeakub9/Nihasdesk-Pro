import { Button, cn, FieldError, Input, Label } from '@nihasdesk/ui';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import {
  canManageCustomStatuses,
  customColors,
  customDot,
  customMaxPerWorkspace,
  customNameMaxLength,
  customOf,
  customStatusError,
  useCreateCustomStatus,
  useCustomStatuses,
  useDeleteCustomStatus,
  useReorderCustomStatuses,
  useUpdateCustomStatus,
  type CustomColor,
  type CustomStatus,
} from '../leads/customStatus';
import { leadDot, leadStatuses, type LeadStatus } from '../leads/status';
import { useSession } from '../session/useSession';

/** The colours as a radio group of swatches; each one is named for screen readers. */
function ColorPicker({ value, onChange }: { value: CustomColor; onChange: (color: CustomColor) => void }) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-medium">{t('customStatuses.color')}</legend>
      <div className="flex flex-wrap gap-1.5">
        {customColors.map((color) => (
          <label
            key={color}
            className={cn(
              'flex size-7 cursor-pointer items-center justify-center rounded-full border-2 border-transparent has-focus-visible:ring-2 has-focus-visible:ring-ring',
              value === color && 'border-foreground',
            )}
          >
            <input
              type="radio"
              name={name}
              value={color}
              checked={value === color}
              onChange={() => onChange(color)}
              className="sr-only"
            />
            <span aria-hidden="true" className={cn('size-4 rounded-full', customDot[color])} />
            <span className="sr-only">{t(`customStatuses.colors.${color}`)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Create (with a group) or change one custom status: name and colour. */
function StatusForm({
  group,
  status,
  onDone,
}: {
  group: LeadStatus;
  status?: CustomStatus;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateCustomStatus();
  const update = useUpdateCustomStatus();
  const [name, setName] = useState(status?.name ?? '');
  const [color, setColor] = useState<CustomColor>(status?.color ?? 'brand');
  const id = useId();
  const clean = name.trim();
  const pending = create.isPending || update.isPending;
  const error = create.error ?? update.error;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!clean) return;
    if (status) update.mutate({ id: status.id, name: clean, color }, { onSuccess: onDone });
    else create.mutate({ name: clean, group, color }, { onSuccess: onDone });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 px-3.5 py-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor={id}>{t('customStatuses.name')}</Label>
        <Input
          id={id}
          value={name}
          maxLength={customNameMaxLength}
          autoFocus
          className="max-w-72"
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <ColorPicker value={color} onChange={setColor} />
      {error && <FieldError>{customStatusError(error, t) ?? authErrorMessage(error, t)}</FieldError>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!clean || pending}>
          {status ? t('customStatuses.save') : t('customStatuses.add')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {t('customStatuses.cancel')}
        </Button>
      </div>
    </form>
  );
}

function StatusRow({
  status,
  group,
  canManage,
  first,
  last,
  onMove,
  moving,
}: {
  status: CustomStatus;
  group: LeadStatus;
  canManage: boolean;
  first: boolean;
  last: boolean;
  onMove: (direction: -1 | 1) => void;
  moving: boolean;
}) {
  const { t } = useTranslation();
  const remove = useDeleteCustomStatus();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (editing) {
    return (
      <li className="border-t">
        <StatusForm group={group} status={status} onDone={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t px-3.5 py-2.5">
      <div className="flex min-w-40 flex-1 items-center gap-2 pl-4">
        <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', customDot[status.color])} />
        <span className="truncate text-sm font-medium">{status.name}</span>
        <span className="text-xs text-muted-foreground">
          {t('customStatuses.leadCount', { count: status.leads })}
        </span>
      </div>
      {canManage && (
        <div className="flex flex-wrap items-center gap-1.5">
          {confirming ? (
            <>
              <span className="text-xs">
                {t('customStatuses.deleteConfirm', {
                  count: status.leads,
                  group: t(`leads.statuses.${group}`),
                })}
              </span>
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(status.id)}
              >
                {t('customStatuses.delete')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                {t('customStatuses.cancel')}
              </Button>
            </>
          ) : (
            <>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('customStatuses.moveUp', { status: status.name })}
                disabled={first || moving}
                onClick={() => onMove(-1)}
              >
                <ArrowUp aria-hidden="true" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('customStatuses.moveDown', { status: status.name })}
                disabled={last || moving}
                onClick={() => onMove(1)}
              >
                <ArrowDown aria-hidden="true" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                aria-label={t('customStatuses.editStatus', { status: status.name })}
                onClick={() => setEditing(true)}
              >
                {t('customStatuses.edit')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('customStatuses.deleteStatus', { status: status.name })}
                onClick={() => setConfirming(true)}
              >
                {t('customStatuses.delete')}
              </Button>
            </>
          )}
          {remove.error && <FieldError>{authErrorMessage(remove.error, t)}</FieldError>}
        </div>
      )}
    </li>
  );
}

/** The new order of every custom status after moving one within its group. */
function movedOrder(statuses: CustomStatus[], id: string, direction: -1 | 1): string[] {
  return leadStatuses.flatMap((group) => {
    const ids = customOf(statuses, group).map((s) => s.id);
    const index = ids.indexOf(id);
    const other = index + direction;
    if (index >= 0 && other >= 0 && other < ids.length) {
      [ids[index], ids[other]] = [ids[other] as string, ids[index] as string];
    }
    return ids;
  });
}

/**
 * Settings → Statuses (Issue 189, ADR 0037): the seven built-in statuses are groups, each with the
 * workspace's own statuses under it. Everyone sees them; Owner and Admin add, change, reorder and
 * delete them (the API checks the role, SEC-10).
 */
export function StatusesPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: statuses = [], isPending } = useCustomStatuses();
  const reorder = useReorderCustomStatuses();
  const [adding, setAdding] = useState<LeadStatus | null>(null);
  const canManage = canManageCustomStatuses(session?.role);
  const full = statuses.length >= customMaxPerWorkspace;

  if (isPending) {
    return (
      <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground" aria-busy="true">
        {t('customStatuses.loading')}
      </p>
    );
  }

  // The page's title and intro are in the settings header.
  return (
    <div className="flex flex-col gap-3">
      {full && canManage && (
        <p className="text-sm text-muted-foreground">{t('customStatuses.errors.limit')}</p>
      )}
      {reorder.error && <FieldError>{authErrorMessage(reorder.error, t)}</FieldError>}
      {leadStatuses.map((group) => {
        const own = customOf(statuses, group);
        const headingId = `status-group-${group}`;
        return (
          <section key={group} aria-labelledby={headingId} className="rounded-lg border bg-surface">
            <div className="flex items-center gap-2 px-3.5 py-2.5">
              <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-full', leadDot[group])} />
              <h3 id={headingId} className="flex-1 text-sm font-semibold">
                {t(`leads.statuses.${group}`)}
              </h3>
              {canManage && adding !== group && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={full}
                  aria-label={t('customStatuses.addTo', { group: t(`leads.statuses.${group}`) })}
                  onClick={() => setAdding(group)}
                >
                  <Plus aria-hidden="true" />
                  {t('customStatuses.add')}
                </Button>
              )}
            </div>
            {(own.length > 0 || adding === group) && (
              <ul aria-label={t('customStatuses.listOf', { group: t(`leads.statuses.${group}`) })}>
                {own.map((status, index) => (
                  <StatusRow
                    key={status.id}
                    status={status}
                    group={group}
                    canManage={canManage}
                    first={index === 0}
                    last={index === own.length - 1}
                    moving={reorder.isPending}
                    onMove={(direction) => reorder.mutate(movedOrder(statuses, status.id, direction))}
                  />
                ))}
                {adding === group && (
                  <li className="border-t">
                    <StatusForm group={group} onDone={() => setAdding(null)} />
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
