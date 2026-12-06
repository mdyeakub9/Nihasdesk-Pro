import { Checkbox, cn, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@nihasdesk/ui';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge } from '../../lib/format';
import type { Member } from '../team/api';
import { latestConversationId, useSetLeadOwner, useSetLeadStatus, type LeadSummary } from './api';
import { OwnerBadge, OwnerMenuItems, StatusMenuItems } from './LeadMenus';
import { leadPill } from './status';
import { followUpState, followUpText } from './when';

/** The name to show; people a channel shared no name for are "Unknown customer", as in the inbox. */
function useLeadName() {
  const { t } = useTranslation();
  return (lead: Pick<LeadSummary, 'name'>) => lead.name || t('inbox.unknownCustomer');
}

function LeadRow({
  lead,
  selected,
  onSelect,
  members,
  myId,
  onError,
}: {
  lead: LeadSummary;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  members: Member[];
  myId: string | undefined;
  onError: (error: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const name = useLeadName()(lead);
  const setStatus = useSetLeadStatus();
  const setOwner = useSetLeadOwner();
  const owner = members.find((m) => m.userId === lead.ownerId);
  const ownerName = owner
    ? owner.userId === myId
      ? t('leads.you', { name: owner.name })
      : owner.name
    : null;
  const statusLabel =
    lead.status === 'lost' && lead.lostReason
      ? t('leads.lostWith', { reason: t(`leads.lostReasons.${lead.lostReason}`) })
      : t(`leads.statuses.${lead.status}`);
  const follow = lead.followUpAt ? followUpState(lead.followUpAt) : null;
  const channel = lead.sourceChannel ?? lead.channels[0];

  // Until the lead drawer (PR 4), the name opens the person's newest conversation.
  const open = async () => {
    try {
      const id = await latestConversationId(lead.id);
      void navigate(id ? `/inbox/${id}` : '/inbox');
    } catch (error) {
      onError(error);
    }
  };

  return (
    <tr
      className={cn(
        'border-b last:border-b-0 hover:bg-subtle/50',
        selected && 'bg-selected/40 hover:bg-selected/50',
      )}
    >
      <td className="py-2.5 pr-1 pl-3.5">
        <Checkbox
          checked={selected}
          onCheckedChange={(value) => onSelect(value === true)}
          aria-label={t('leads.select', { name })}
        />
      </td>
      <td className="px-3.5 py-2.5">
        <span className="flex items-center gap-2.5">
          <ContactAvatar name={name} size="sm" {...(channel ? { channel } : {})} />
          <span className="min-w-0">
            <button
              type="button"
              onClick={() => void open()}
              className="block max-w-56 truncate text-left font-semibold hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
            >
              {name}
            </button>
            {(lead.phone || lead.email) && (
              <span className="block max-w-56 truncate text-xs text-muted-foreground">
                {lead.phone ?? lead.email}
              </span>
            )}
          </span>
        </span>
      </td>
      <td className="px-3.5 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t('leads.changeStatus', { name, status: statusLabel })}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-full pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              leadPill[lead.status],
            )}
          >
            {statusLabel}
            <ChevronDown className="size-3" strokeWidth={2.25} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <StatusMenuItems
              current={lead.status}
              onPick={(change) => setStatus.mutate({ id: lead.id, ...change }, { onError })}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
      <td className="px-3.5 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t('leads.changeOwner', { name, owner: ownerName ?? t('leads.unassigned') })}
            className={cn(
              '-ml-1 inline-flex h-7 max-w-48 items-center gap-1.5 rounded-md pr-2 pl-1 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              !ownerName && 'text-muted-foreground',
            )}
          >
            <OwnerBadge name={owner?.name ?? null} />
            <span className="truncate">{ownerName ?? t('leads.unassigned')}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <OwnerMenuItems
              members={members}
              current={lead.ownerId}
              myId={myId}
              onPick={(userId) => setOwner.mutate({ id: lead.id, userId }, { onError })}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
      <td className="px-3.5 py-2.5">
        {lead.tags.length > 0 ? (
          <span className="flex max-w-56 flex-wrap gap-1">
            {lead.tags.map((tag) => (
              <span key={tag.id} className="rounded-md border bg-subtle px-2 py-px text-xs font-medium">
                {tag.name}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3.5 py-2.5">
        {lead.followUpAt ? (
          <>
            <time
              dateTime={lead.followUpAt}
              className={cn(
                'block whitespace-nowrap',
                follow !== 'later' && 'font-semibold text-destructive',
              )}
            >
              {followUpText(lead.followUpAt, language, t)}
            </time>
            {lead.followUpNote && (
              <span className="block max-w-48 truncate text-xs text-muted-foreground">
                {lead.followUpNote}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="px-3.5 py-2.5 whitespace-nowrap text-secondary-foreground">
        <span className="flex items-center gap-1.5">
          <time dateTime={lead.lastActivityAt}>
            {t('leads.ago', { age: formatAge(lead.lastActivityAt, language) })}
          </time>
          {lead.channels.map((c) => (
            <ChannelIcon key={c} channel={c} size={14} labelled />
          ))}
        </span>
      </td>
    </tr>
  );
}

/** The leads table (design canvas "Leads"); selection lives in the page so the bulk bar can use it. */
export function LeadsTable({
  leads,
  selected,
  onSelect,
  members,
  myId,
  onError,
  caption,
}: {
  leads: LeadSummary[];
  selected: ReadonlySet<string>;
  onSelect: (ids: string[], selected: boolean) => void;
  members: Member[];
  myId: string | undefined;
  onError: (error: unknown) => void;
  caption: string;
}) {
  const { t } = useTranslation();
  const chosen = leads.filter((lead) => selected.has(lead.id)).length;
  const all = leads.length > 0 && chosen === leads.length;
  const head = 'px-3.5 py-2.5 font-semibold';

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-240 text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b bg-subtle/50 text-xs text-secondary-foreground">
          <tr>
            <th scope="col" className="w-9 py-2.5 pr-1 pl-3.5">
              <Checkbox
                checked={all ? true : chosen > 0 ? 'indeterminate' : false}
                onCheckedChange={() =>
                  onSelect(
                    leads.map((lead) => lead.id),
                    !all,
                  )
                }
                aria-label={t('leads.selectAll')}
              />
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.customer')}
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.status')}
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.owner')}
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.tags')}
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.followUp')}
            </th>
            <th scope="col" className={head}>
              {t('leads.columns.lastActivity')}
            </th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <LeadRow
              key={lead.id}
              lead={lead}
              selected={selected.has(lead.id)}
              onSelect={(value) => onSelect([lead.id], value)}
              members={members}
              myId={myId}
              onError={onError}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
