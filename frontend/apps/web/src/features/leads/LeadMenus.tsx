import { cn, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, initials } from '@nihasdesk/ui';
import { Check, UserRoundX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../team/api';
import type { StatusChange } from './api';
import { leadDot, leadStatuses, lostReasons, type LeadStatus } from './status';

/**
 * The status choices in a menu (design canvas "Leads"): every status but lost, then "Lost, because…"
 * with the reasons, so a lost lead always says why without a second step.
 */
export function StatusMenuItems({
  current,
  onPick,
}: {
  current?: LeadStatus;
  onPick: (change: StatusChange) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      {leadStatuses
        .filter((status) => status !== 'lost')
        .map((status) => (
          <DropdownMenuItem key={status} onSelect={() => onPick({ status, lostReason: null })}>
            <span aria-hidden="true" className={cn('mx-1 size-2 shrink-0 rounded-full', leadDot[status])} />
            <span className="flex-1">{t(`leads.statuses.${status}`)}</span>
            {current === status && <Check className="text-primary!" aria-label={t('leads.current')} />}
          </DropdownMenuItem>
        ))}
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{t('leads.lostBecause')}</DropdownMenuLabel>
      {lostReasons.map((reason) => (
        <DropdownMenuItem key={reason} onSelect={() => onPick({ status: 'lost', lostReason: reason })}>
          <span aria-hidden="true" className={cn('mx-1 size-2 shrink-0 rounded-full', leadDot.lost)} />
          {t(`leads.lostReasons.${reason}`)}
        </DropdownMenuItem>
      ))}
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
