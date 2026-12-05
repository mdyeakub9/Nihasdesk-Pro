import { cn } from '@nihasdesk/ui';
import { Flame, MessagesSquare, ShoppingBag, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useConversations } from '../inbox/api';
import { countByView } from '../inbox/filters';
import { useOrderCounts } from '../orders/api';

/**
 * Four numbers for today (design canvas "Home"), all from data the dashboard already loads. "The AI
 * is handling" counts open chats now; a count of today's AI answers needs a stats API first.
 *
 * Each tile is a card with a tinted icon; its label is a link that covers the tile, so the whole
 * tile opens the Inbox or Orders while screen readers still hear label, number and note.
 */
export function TodayStats() {
  const { t } = useTranslation();
  const { data: conversations = [] } = useConversations();
  const { data: counts } = useOrderCounts();
  const views = countByView(conversations);
  const hot = conversations.filter((c) => c.leadStatus === 'hot' && c.status !== 'done').length;

  const tiles = [
    {
      key: 'open',
      value: views.open,
      note: t('home.today.openNote', { count: views.waiting }),
      to: '/inbox',
      Icon: MessagesSquare,
      tint: 'bg-selected text-selected-foreground',
    },
    {
      key: 'ai',
      value: views.ai,
      note: t('home.today.aiNote'),
      to: '/inbox',
      Icon: Sparkles,
      tint: 'bg-info text-info-foreground',
    },
    {
      key: 'orders',
      value: counts?.pending ?? 0,
      note: t('home.today.ordersNote'),
      to: '/orders',
      Icon: ShoppingBag,
      tint: 'bg-warning text-warning-foreground',
    },
    {
      key: 'hot',
      value: hot,
      note: t('home.today.hotNote'),
      to: '/inbox',
      Icon: Flame,
      tint: 'bg-destructive/10 text-destructive',
    },
  ] as const;

  return (
    <section aria-labelledby="home-today" className="flex flex-col gap-2.5">
      <h2 id="home-today" className="text-base font-bold">
        {t('home.today.title')}
      </h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ key, value, note, to, Icon, tint }) => (
          <div
            key={key}
            className="relative flex flex-col gap-1 rounded-xl border bg-surface p-4 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring hover:border-brand-soft-border hover:bg-brand-softer"
          >
            <dt className="flex items-center gap-2 text-xs text-secondary-foreground">
              <span
                aria-hidden="true"
                className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', tint)}
              >
                <Icon className="size-4" />
              </span>
              <Link
                to={to}
                className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
              >
                {t(`home.today.${key}`)}
              </Link>
            </dt>
            <dd className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
            <dd className="text-xs text-secondary-foreground">{note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
