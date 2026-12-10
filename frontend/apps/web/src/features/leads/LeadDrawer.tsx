import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import type { TFunction } from 'i18next';
import { ChevronDown, MessageCircle, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay, formatTime } from '../../lib/format';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../session/useSession';
import { useMembers } from '../team/api';
import { latestConversationId, useLead, useSetLeadOwner, useSetLeadStatus, type LeadDetail } from './api';
import { ContactFacts } from './ContactFacts';
import { FollowUpEditor } from './FollowUpEditor';
import { LeadConversations, LeadInterests, LeadOrders } from './LeadActivity';
import { statusLook, useCustomStatuses } from './customStatus';
import { OwnerBadge, OwnerMenuItems, StatusMenuItems } from './LeadMenus';
import { LeadTags } from './LeadTags';
import { LeadTimeline } from './LeadTimeline';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5 border-b py-4 last:border-b-0">
      <h3 id={id} className="text-sm font-bold">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Why the lead has its status: what code saw, or that the team (or the AI's suggestion) set it. */
function whyText(detail: LeadDetail, language: string, t: TFunction) {
  const when = detail.reasonAt
    ? `${formatDay(detail.reasonAt, language)} ${formatTime(detail.reasonAt, language)}`
    : '';
  if (detail.reason === 'tapped_buy' && detail.reasonProductTitle)
    return t('customer.leadReason.tapped_buy', { product: detail.reasonProductTitle, when });
  if (detail.reason === 'order_requested' || detail.reason === 'order_confirmed')
    return t(`leads.why.${detail.reason}`, { when });
  return detail.lead.status === 'new' ? t('leads.why.new') : t('leads.why.team');
}

function DrawerBody({ detail, onClose }: { detail: LeadDetail; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const { data: session } = useSession();
  const myId = session?.user.id;
  const { data: members = [] } = useMembers();
  const [error, setError] = useState<string | null>(null);
  const setStatus = useSetLeadStatus();
  const setOwner = useSetLeadOwner();
  const onError = (failure: unknown) => setError(authErrorMessage(failure, t));
  const { lead } = detail;
  const name = lead.name || t('inbox.unknownCustomer');
  const owner = members.find((m) => m.userId === lead.ownerId);
  const ownerName = owner
    ? owner.userId === myId
      ? t('leads.you', { name: owner.name })
      : owner.name
    : null;
  const { data: customs = [] } = useCustomStatuses();
  const look = statusLook(lead, customs, t);
  const statusLabel = look.label;
  const channel = lead.sourceChannel ?? lead.channels[0];

  const openChat = async () => {
    try {
      const id = await latestConversationId(lead.id);
      void navigate(id ? `/inbox/${id}` : '/inbox');
    } catch (failure) {
      onError(failure);
    }
  };

  return (
    <>
      <header className="flex flex-col gap-3 border-b px-5 pt-4.5 pb-3.5">
        <div className="flex items-start gap-3">
          <ContactAvatar name={name} size="lg" {...(channel ? { channel } : {})} />
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-lg font-bold tracking-tight">{name}</DialogTitle>
            {(lead.phone || lead.email) && (
              <p className="truncate text-sm text-secondary-foreground">{lead.phone ?? lead.email}</p>
            )}
            {channel && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <ChannelIcon channel={channel} size={14} />
                {t('leads.drawer.firstWrote', {
                  channel: t(`channels.${channel}`),
                  date: formatDay(lead.createdAt, language),
                })}
              </p>
            )}
          </div>
          <Button variant="ghost" size="icon" aria-label={t('actions.close')} onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t('leads.changeStatus', { name, status: look.spoken })}
              {...(look.custom ? { title: look.group } : {})}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-full pr-2 pl-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                look.pill,
              )}
            >
              {statusLabel}
              <ChevronDown className="size-3" strokeWidth={2.25} aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <StatusMenuItems
                current={lead.status}
                currentCustom={lead.customStatusId}
                onPick={(change) => setStatus.mutate({ id: lead.id, ...change }, { onError })}
              />
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t('leads.changeOwner', { name, owner: ownerName ?? t('leads.unassigned') })}
              className={cn(
                'inline-flex h-7 max-w-52 items-center gap-1.5 rounded-full border pr-2 pl-1 text-xs hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                !ownerName && 'text-muted-foreground',
              )}
            >
              <OwnerBadge name={owner?.name ?? null} />
              <span className="truncate">{ownerName ?? t('leads.noOwner')}</span>
              <ChevronDown className="size-3" strokeWidth={2.25} aria-hidden="true" />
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
          <span className="flex-1" />
          <Button size="sm" onClick={() => void openChat()}>
            <MessageCircle aria-hidden="true" />
            {t('leads.drawer.openChat')}
          </Button>
        </div>
        {error && (
          <p
            role="alert"
            className="flex items-center gap-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <span className="flex-1">{error}</span>
            <button type="button" className="font-semibold underline" onClick={() => setError(null)}>
              {t('actions.close')}
            </button>
          </p>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <Section title={t('leads.drawer.followUp')}>
          <FollowUpEditor key={`${lead.followUpAt}|${lead.followUpNote}`} lead={lead} onError={onError} />
        </Section>
        <Section title={t('leads.tagsHeading')}>
          <LeadTags lead={lead} onError={onError} />
        </Section>
        <Section title={t('leads.drawer.why', { status: t(`leads.statuses.${lead.status}`) })}>
          <p className="rounded-lg border bg-subtle/50 px-3 py-2.5 text-sm text-secondary-foreground">
            {whyText(detail, language, t)}
          </p>
        </Section>
        <Section title={t('leads.drawer.contact')}>
          <ContactFacts
            facts={{
              id: lead.id,
              name: lead.name,
              phone: lead.phone,
              email: lead.email,
              language: detail.language,
              notes: detail.notes,
            }}
            onError={onError}
          />
        </Section>
        <Section title={t('customer.interests')}>
          <LeadInterests interests={detail.interests} />
        </Section>
        <Section title={t('leads.drawer.chats')}>
          <LeadConversations contactId={lead.id} />
        </Section>
        <Section title={t('customer.orders')}>
          <LeadOrders contactId={lead.id} />
        </Section>
        <Section title={t('leads.drawer.timeline')}>
          <LeadTimeline events={detail.timeline} members={members} />
        </Section>
      </div>
    </>
  );
}

/**
 * The lead drawer (Issue #157 PR 4, design canvas "Leads · lead drawer"): one person's lead on the
 * right, over the page. Escape, the × and a click outside close it; focus returns where it was.
 */
export function LeadDrawer({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { data: detail, isPending } = useLead(leadId);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        bare
        aria-describedby={undefined}
        overlayClassName="p-0"
        className="my-0 mr-0 ml-auto h-dvh w-full max-w-120 border-l bg-surface shadow-dialog"
      >
        {isPending ? (
          <div aria-busy="true" className="flex-1">
            <DialogTitle className="sr-only">{t('leads.drawer.loading')}</DialogTitle>
          </div>
        ) : detail ? (
          <DrawerBody detail={detail} onClose={onClose} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <DialogTitle className="text-base font-semibold">{t('leads.drawer.notFound')}</DialogTitle>
            <Button variant="outline" onClick={onClose}>
              {t('actions.close')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
