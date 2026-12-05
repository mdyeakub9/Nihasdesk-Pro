import { Button } from '@nihasdesk/ui';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CreateOrderDialog } from '../orders/CreateOrderDialog';
import { useSession } from '../session/useSession';
import { ChannelStatus } from './ChannelStatus';
import { NeedsYou } from './NeedsYou';
import { RecentOrders } from './RecentOrders';
import { TodayStats } from './TodayStats';

function greeting(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  return hour < 18 ? 'afternoon' : 'evening';
}

/**
 * Home (design canvas "Home"): a greeting, what needs the team, today's numbers, the newest orders
 * and, for owners and admins, the channels.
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
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-260 flex-col gap-7 px-4 py-6 md:px-8 md:pt-7 md:pb-10">
        <header className="flex flex-wrap items-end gap-4">
          <div className="min-w-60 flex-1">
            <p className="mb-1 text-xs text-muted-foreground">
              {new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' }).format(
                now,
              )}
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              {t(`home.greeting.${greeting(now.getHours())}`, { name: firstName })}
            </h1>
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden="true" />
            {t('orders.new')}
          </Button>
        </header>
        {creating && <CreateOrderDialog onClose={() => setCreating(false)} />}

        <NeedsYou />
        <TodayStats />

        <div
          className={managesChannels ? 'grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : undefined}
        >
          <RecentOrders />
          {managesChannels && <ChannelStatus />}
        </div>
      </div>
    </div>
  );
}
