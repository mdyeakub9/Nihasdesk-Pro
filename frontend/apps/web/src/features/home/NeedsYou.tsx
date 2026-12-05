import { cn } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatAge } from '../../lib/format';
import { useConversations } from '../inbox/api';
import { useOrderCounts, useOrders } from '../orders/api';

/** How many items the list shows; the rest wait in the Inbox and Orders. */
const shown = 5;

type Item = {
  key: string;
  at: string;
  kind: 'handoff' | 'orderRequest';
  title: string;
  detail: string;
  to: string;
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
      title: c.contactName || t('inbox.unknownCustomer'),
      detail: `${t(`channels.${c.channel}`)} · ${c.preview}`,
      to: `/inbox/${c.id}`,
    })),
    ...requests.map((o) => ({
      key: `o-${o.id}`,
      at: o.createdAt,
      kind: 'orderRequest' as const,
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
    <section aria-labelledby="home-needs" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="home-needs" className="text-base font-bold">
          {t('home.needs.title')}
        </h2>
        {!loading && total > 0 && (
          <span className="text-xs text-muted-foreground">{t('home.needs.count', { count: total })}</span>
        )}
      </div>
      {loading ? (
        <div aria-busy="true" className="h-24 rounded-lg border" />
      ) : items.length === 0 ? (
        <p className="rounded-lg border px-3.5 py-3 text-sm text-secondary-foreground">
          {t('home.needs.none')}
        </p>
      ) : (
        <ul aria-labelledby="home-needs" className="overflow-hidden rounded-lg border">
          {items.map((item) => (
            <li key={item.key} className="border-b last:border-b-0">
              <Link
                to={item.to}
                className="flex items-center gap-3 px-3.5 py-3 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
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
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{item.title}</span>
                  <span className="block truncate text-xs text-secondary-foreground">{item.detail}</span>
                </span>
                <time dateTime={item.at} className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  {formatAge(item.at, language)}
                </time>
                <span className="shrink-0 text-xs font-semibold text-primary">
                  {t(item.kind === 'handoff' ? 'home.needs.open' : 'home.needs.review')}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
