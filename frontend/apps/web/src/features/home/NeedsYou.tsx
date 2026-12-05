import { cn } from '@nihasdesk/ui';
import { CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge } from '../../lib/format';
import { useConversations } from '../inbox/api';
import type { Channel } from '../inbox/types';
import { useOrderCounts, useOrders } from '../orders/api';
import { CardLink, CardSkeleton, HomeCard } from './HomeCard';

/** How many items the list shows; the rest wait in the Inbox and Orders. */
const shown = 5;

type Item = {
  key: string;
  at: string;
  kind: 'handoff' | 'orderRequest';
  name: string;
  title: string;
  detail: string;
  to: string;
  channel?: Channel;
};

/**
 * What waits for the team (design canvas "Home"), newest first: conversations the AI handed over
 * ("Waiting for team") and order requests a person must approve. Mentions follow once there is a
 * notifications API.
 */
export function NeedsYou() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const conversations = useConversations();
  const pending = useOrders('pending');
  const { data: counts } = useOrderCounts();

  const handoffs = (conversations.data ?? []).filter((c) => c.status === 'waiting');
  const requests = pending.data?.pages[0]?.items ?? [];
  const items: Item[] = [
    ...handoffs.map((c) => ({
      key: `c-${c.id}`,
      at: c.lastMessageAt,
      kind: 'handoff' as const,
      name: c.contactName || t('inbox.unknownCustomer'),
      title: c.contactName || t('inbox.unknownCustomer'),
      detail: `${t(`channels.${c.channel}`)} · ${c.preview}`,
      to: `/inbox/${c.id}`,
      channel: c.channel,
    })),
    ...requests.map((o) => ({
      key: `o-${o.id}`,
      at: o.createdAt,
      kind: 'orderRequest' as const,
      name: o.customerName,
      title: `${o.customerName} · #${o.number}`,
      detail: t(o.source === 'ai' ? 'home.needs.orderFromAi' : 'home.needs.orderWaiting'),
      to: `/orders/${o.id}`,
    })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, shown);
  const total = handoffs.length + (counts?.pending ?? requests.length);
  const loading = conversations.isPending || pending.isPending;

  return (
    <HomeCard
      id="home-needs"
      title={t('home.needs.title')}
      count={loading ? undefined : { value: total, label: t('home.needs.count', { count: total }) }}
      action={<CardLink to="/inbox">{t('home.needs.openInbox')}</CardLink>}
    >
      {loading ? (
        <CardSkeleton rows={2} />
      ) : items.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-5">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground"
          >
            <CircleCheck className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold">{t('home.needs.allDone')}</p>
            <p className="text-xs text-secondary-foreground">{t('home.needs.none')}</p>
          </div>
        </div>
      ) : (
        <ul aria-labelledby="home-needs">
          {items.map((item) => (
            <li key={item.key} className="border-b last:border-b-0">
              <Link
                to={item.to}
                className="group flex items-center gap-3 px-4 py-3 hover:bg-subtle/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <ContactAvatar name={item.name} size="sm" {...(item.channel && { channel: item.channel })} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="truncate text-sm font-semibold">{item.title}</span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold',
                        item.kind === 'handoff'
                          ? 'bg-warning text-warning-foreground'
                          : 'bg-selected text-selected-foreground',
                      )}
                    >
                      {t(`home.needs.${item.kind}`)}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-secondary-foreground">
                    {item.detail}
                  </span>
                </span>
                <time dateTime={item.at} className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  {formatAge(item.at, language)}
                </time>
                <span className="inline-flex h-7 shrink-0 items-center rounded-md border bg-surface px-2.5 text-xs font-semibold group-hover:border-brand-soft-border group-hover:text-primary">
                  {t(item.kind === 'handoff' ? 'home.needs.open' : 'home.needs.review')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}
