import { Button } from '@nihasdesk/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useConversations } from '../inbox/api';
import { countByView } from '../inbox/filters';
import { CreateOrderDialog } from '../orders/CreateOrderDialog';
import { useOrderCounts } from '../orders/api';
import { useSession } from '../session/useSession';
import { ChannelStatus } from './ChannelStatus';
import { FollowUps } from './FollowUps';
import { NeedsYou } from './NeedsYou';
import { RecentOrders } from './RecentOrders';
import { TodayStats } from './TodayStats';

function greeting(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  return hour < 18 ? 'afternoon' : 'evening';
}

/**
 * One line under the greeting: what waits for the team, or that nothing does, and how many chats
 * the AI is handling. Empty while the numbers load, so it never flashes a wrong "all caught up".
 */
function Summary() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const conversations = useConversations();
  const counts = useOrderCounts();
  if (conversations.isPending || counts.isPending) return <p className="h-5" />;

  const views = countByView(conversations.data ?? []);
  const pending = counts.data?.pending ?? 0;
  const waiting = [
    views.waiting > 0 ? t('home.summary.chats', { count: views.waiting }) : null,
    pending > 0 ? t('home.summary.orders', { count: pending }) : null,
  ].filter((part): part is string => part !== null);

  return (
    <p className="text-sm text-secondary-foreground">
      {waiting.length > 0
        ? t('home.summary.waiting', {
            list: new Intl.ListFormat(language, { type: 'conjunction' }).format(waiting),
          })
        : t('home.summary.calm')}
      {views.ai > 0 && <> {t('home.summary.ai', { count: views.ai })}</>}
    </p>
  );
}

/**
 * Home (design canvas "Home", made livelier with the owner): a greeting card with a one-line
 * summary, today's numbers, what needs the team, the newest orders and, for owners and admins,
 * the channels. Each section is a card with its heading inside.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: session } = useSession();
  const [creating, setCreating] = useState(false);
  const now = new Date();
  const firstName = session?.user.name.trim().split(/\s+/)[0] ?? '';
  const managesChannels = session?.role === 'owner' || session?.role === 'admin';

  return (
    <div className="relative min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-260 flex-col gap-6 px-4 py-6 md:px-8 md:pt-7 md:pb-10">
        <header className="flex flex-wrap items-end gap-4 rounded-xl border border-brand-soft-border px-5 py-5 hero-glow md:px-6">
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <p className="text-xs text-muted-foreground">
              {new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(
                now,
              )}
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              {t(`home.greeting.${greeting(now.getHours())}`, { name: firstName })}
            </h1>
            <Summary />
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            {t('orders.new')}
          </Button>
        </header>
        {creating && <CreateOrderDialog onClose={() => setCreating(false)} />}

        <TodayStats />
        <NeedsYou />
        <FollowUps />

        <div
          className={
            managesChannels
              ? 'grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'
              : undefined
          }
        >
          <RecentOrders />
          {managesChannels && <ChannelStatus />}
        </div>
      </div>
    </div>
  );
}
