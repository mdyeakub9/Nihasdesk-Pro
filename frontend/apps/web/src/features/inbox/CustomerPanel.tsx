import { Badge, Switch } from '@nihasdesk/ui';
import { ShoppingBag } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge, formatDay, formatTime } from '../../lib/format';
import { useUpdateConversation } from './api';
import { ConversationOrderCount, ConversationOrders } from './ConversationOrders';
import { NoteCount, TeamNotes } from './TeamNotes';
import type { Conversation, LeadInfo, LeadStatus } from './types';

const leadTone: Record<LeadStatus, 'ai' | 'success' | 'info' | 'neutral' | 'warning'> = {
  new: 'info',
  hot: 'ai',
  customer: 'success',
  support: 'neutral',
  spam: 'warning',
};

/** One block of the details under a thin line (design canvas): a bold heading, a count on the right. */
function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center gap-2">
        <h3 id={id} className="flex-1 text-sm font-bold">
          {title}
        </h3>
        {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
      </div>
      <div className="text-sm text-secondary-foreground">{children}</div>
    </section>
  );
}

/** The language's name in the dashboard's language ("it" → "Italian"); the code if unknown. */
function languageName(code: string, uiLanguage: string): string {
  try {
    return new Intl.DisplayNames([uiLanguage], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Why the lead has its status: the tap that made it hot, or who classifies it (PRD 4.5). */
function LeadReason({ lead, language }: { lead: LeadInfo; language: string }) {
  const { t } = useTranslation();
  if (lead.reason === 'tapped_buy' && lead.reasonProductTitle && lead.reasonAt) {
    return (
      <p className="text-xs text-foreground">
        {t('customer.leadReason.tapped_buy', {
          product: lead.reasonProductTitle,
          when: `${formatDay(lead.reasonAt, language)} ${formatTime(lead.reasonAt, language)}`,
        })}
      </p>
    );
  }
  return <p className="text-xs text-muted-foreground">{t('customer.leadHint')}</p>;
}

/** The products the customer tapped on, most wanted first as the API sends them (PRD 4.5). */
function Interests({ lead }: { lead: LeadInfo }) {
  const { t } = useTranslation();
  if (lead.interests.length === 0)
    return <p className="text-muted-foreground">{t('customer.noInterests')}</p>;
  return (
    <ul aria-label={t('customer.interests')} className="flex flex-col gap-1.5">
      {lead.interests.map((interest) => (
        <li key={interest.productId} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex size-7.5 shrink-0 items-center justify-center rounded-md bg-subtle text-muted-foreground"
          >
            <ShoppingBag className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate text-foreground">{interest.title}</span>
          {interest.wanted && <Badge tone="success">{t('customer.interestWanted')}</Badge>}
          <span className="shrink-0 text-xs text-muted-foreground">
            {t('customer.interestTaps', { count: interest.taps })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The Details tab (design canvas "Inbox"): who the customer is, lead and channel, contact facts,
 * then products of interest, orders, team notes and who answers.
 */
export function CustomerPanel({ conversation }: { conversation: Conversation }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const update = useUpdateConversation(conversation.id);
  const aiSwitchId = useId();
  const { contact } = conversation;
  const place = [contact.city, contact.country].filter(Boolean).join(', ');
  const about = [
    place,
    contact.language && t('customer.speaks', { language: languageName(contact.language, language) }),
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-3.5 p-3.5">
      {/* The aside is named "Customer details"; the heading keeps the panel's outline for screen readers. */}
      <h2 className="sr-only">{t('customer.title')}</h2>
      <div className="flex items-center gap-2.5">
        <ContactAvatar name={conversation.contactName} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{conversation.contactName}</p>
          {about.length > 0 && (
            <p className="truncate text-xs text-secondary-foreground">{about.join(' · ')}</p>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={leadTone[conversation.leadStatus]} className="rounded-full font-semibold">
            {t(`leadStatus.${conversation.leadStatus}`)}
          </Badge>
          <Badge className="rounded-full font-semibold">
            <ChannelIcon channel={conversation.channel} size={14} />
            {t(`channels.${conversation.channel}`)}
          </Badge>
          {conversation.labels.length > 0 && (
            <ul aria-label={t('customer.labels')} className="flex flex-wrap gap-1.5">
              {conversation.labels.map((label) => (
                <li key={label}>
                  <Badge>{label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
        <LeadReason lead={conversation.lead} language={language} />
      </div>

      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-y-2 text-xs">
        {contact.phone && (
          <>
            <dt className="text-muted-foreground">{t('customer.phone')}</dt>
            <dd className="truncate">{contact.phone}</dd>
          </>
        )}
        {contact.email && (
          <>
            <dt className="text-muted-foreground">{t('customer.email')}</dt>
            <dd className="truncate">{contact.email}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{t('customer.firstSeen')}</dt>
        <dd>{formatDay(contact.firstSeenAt, language)}</dd>
        <dt className="text-muted-foreground">{t('customer.lastActive')}</dt>
        <dd>{t('customer.ago', { age: formatAge(contact.lastActiveAt, language) })}</dd>
      </dl>

      <Section title={t('customer.interests')}>
        <Interests lead={conversation.lead} />
      </Section>

      <Section
        title={t('customer.orders')}
        aside={<ConversationOrderCount conversationId={conversation.id} />}
      >
        <ConversationOrders conversationId={conversation.id} />
      </Section>

      <Section title={t('customer.teamNote')} aside={<NoteCount conversationId={conversation.id} />}>
        <TeamNotes conversationId={conversation.id} />
      </Section>

      <Section title={t('customer.aiOrPerson')}>
        <p>{t(conversation.responder === 'ai' ? 'customer.aiAnswering' : 'customer.personAnswering')}</p>
        <div className="mt-2 flex items-center gap-2">
          <Switch
            id={aiSwitchId}
            checked={conversation.aiEnabled}
            disabled={update.isPending}
            // Turning the AI off hands the conversation to the team.
            onCheckedChange={(checked) =>
              update.mutate(checked ? { aiEnabled: true } : { aiEnabled: false, responder: 'human' })
            }
          />
          <label htmlFor={aiSwitchId} className="text-sm font-medium text-foreground">
            {t('customer.aiAssistance')}
          </label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {t('customer.handoffs', { count: conversation.handoffCount })}
        </p>
      </Section>
    </div>
  );
}
