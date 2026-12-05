import { useTranslation } from 'react-i18next';
import { useConversations } from '../inbox/api';
import { countByView } from '../inbox/filters';
import { useOrderCounts } from '../orders/api';

/**
 * Four numbers for today (design canvas "Home"), all from data the dashboard already loads. "The AI
 * is handling" counts open chats now; a count of today's AI answers needs a stats API first.
 */
export function TodayStats() {
  const { t } = useTranslation();
  const { data: conversations = [] } = useConversations();
  const { data: counts } = useOrderCounts();
  const views = countByView(conversations);
  const hot = conversations.filter((c) => c.leadStatus === 'hot' && c.status !== 'done').length;

  const tiles = [
    { key: 'open', value: views.open, note: t('home.today.openNote', { count: views.waiting }) },
    { key: 'ai', value: views.ai, note: t('home.today.aiNote') },
    { key: 'orders', value: counts?.pending ?? 0, note: t('home.today.ordersNote') },
    { key: 'hot', value: hot, note: t('home.today.hotNote') },
  ] as const;

  return (
    <section aria-labelledby="home-today" className="flex flex-col gap-2.5">
      <h2 id="home-today" className="text-base font-bold">
        {t('home.today.title')}
      </h2>
      <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.key} className="flex flex-col gap-1 rounded-lg bg-subtle px-4 py-3.5">
            <dt className="text-xs text-secondary-foreground">{t(`home.today.${tile.key}`)}</dt>
            <dd className="text-2xl font-bold tracking-tight tabular-nums">{tile.value}</dd>
            <dd className="text-xs text-secondary-foreground">{tile.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
