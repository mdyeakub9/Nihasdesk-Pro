import { cn, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, initials } from '@nihasdesk/ui';
import { Check, UserRoundX } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../team/api';
import type { StatusChange } from './api';
import { customDot, customOf, useCustomStatuses } from './customStatus';
import { leadDot, leadStatuses, lostReasons, type LeadStatus } from './status';

/**
 * The status choices in a menu (design canvas "Leads"): every status but lost, each followed by the
 * workspace's own statuses of that group, indented (ADR 0037); then "Lost, because…" with the reasons,
 * so a lost lead always says why without a second step, and lost's own statuses.
 */
export function StatusMenuItems({
  current,
  currentCustom,
  onPick,
}: {
  current?: LeadStatus;
  currentCustom?: string | null;
  onPick: (change: StatusChange) => void;
}) {
  const { t } = useTranslation();
  const { data: customs = [] } = useCustomStatuses();
  const check = <Check className="text-primary!" aria-label={t('leads.current')} />;
  const own = (group: LeadStatus) =>
    customOf(customs, group).map((custom) => (
      <DropdownMenuItem
        key={custom.id}
        onSelect={() => onPick({ status: group, lostReason: null, customStatusId: custom.id })}
        className="pl-6"
      >
        <span
          aria-hidden="true"
          className={cn('mx-1 size-2 shrink-0 rounded-full', customDot[custom.color])}
        />
        <span className="flex-1 truncate">{custom.name}</span>
        {currentCustom === custom.id && check}
      </DropdownMenuItem>
    ));
  return (
    <>
      {leadStatuses
        .filter((status) => status !== 'lost')
        .map((status) => (
          <Fragment key={status}>
            <DropdownMenuItem onSelect={() => onPick({ status, lostReason: null })}>
              <span aria-hidden="true" className={cn('mx-1 size-2 shrink-0 rounded-full', leadDot[status])} />
              <span className="flex-1">{t(`leads.statuses.${status}`)}</span>
              {current === status && !currentCustom && check}
            </DropdownMenuItem>
            {own(status)}
          </Fragment>
        ))}
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{t('leads.lostBecause')}</DropdownMenuLabel>
      {lostReasons.map((reason) => (
        <DropdownMenuItem key={reason} onSelect={() => onPick({ status: 'lost', lostReason: reason })}>
          <span aria-hidden="true" className={cn('mx-1 size-2 shrink-0 rounded-full', leadDot.lost)} />
          {t(`leads.lostReasons.${reason}`)}
        </DropdownMenuItem>
      ))}
      {own('lost')}
    </>
  );
}

/** A small round with the member's initials; dashed and empty for "no owner". */
export function OwnerBadge({ name }: { name: string | null }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-5.5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
        name ? 'bg-selected text-selected-foreground' : 'border border-dashed border-disabled-foreground',
      )}
    >
      {name ? initials(name) : null}
    </span>
  );
}

/** Team members to own the lead (owner decision 3: separate from the conversation's assignee). */
export function OwnerMenuItems({
  members,
  current,
  myId,
  onPick,
}: {
  members: Member[];
  current?: string | null;
  myId: string | undefined;
  onPick: (userId: string | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {members.map((member) => (
        <DropdownMenuItem key={member.userId} onSelect={() => onPick(member.userId)}>
          <OwnerBadge name={member.name} />
          <span className="flex-1 truncate">
            {member.userId === myId ? t('leads.you', { name: member.name }) : member.name}
          </span>
          {current === member.userId && <Check className="text-primary!" aria-label={t('leads.current')} />}
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => onPick(null)}>
        <UserRoundX aria-hidden="true" />
        <span className="flex-1">{t('leads.noOwner')}</span>
        {current === null && <Check className="text-primary!" aria-label={t('leads.current')} />}
      </DropdownMenuItem>
    </>
  );
}
