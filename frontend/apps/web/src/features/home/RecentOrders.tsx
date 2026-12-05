import { Badge } from '@nihasdesk/ui';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge } from '../../lib/format';
import { formatMoney } from '../catalog/money';
import { useRecentOrders } from '../orders/api';
import { statusTone } from '../orders/status';
import { CardLink, CardSkeleton, HomeCard } from './HomeCard';

/**
 * The newest orders in any status (design canvas "Home"); the Orders page has the rest. Each row
 * shows how long ago the order came in, and an "AI" chip when the AI created it from a chat.
 */
export function RecentOrders() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: orders = [], isPending } = useRecentOrders(5);

  return (
    <HomeCard
      id="home-orders"
      title={t('home.orders.title')}
      action={<CardLink to="/orders">{t('home.orders.viewAll')}</CardLink>}
    >
      {isPending ? (
        <CardSkeleton rows={4} />
      ) : orders.length === 0 ? (
        <p className="px-4 py-5 text-sm text-secondary-foreground">{t('home.orders.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('home.orders.title')}</caption>
            <thead className="border-b bg-subtle/50 text-xs text-secondary-foreground">
              <tr>
                <th scope="col" className="px-4 py-2 font-semibold">
                  {t('orders.columns.order')}
                </th>
                <th scope="col" className="px-4 py-2 font-semibold">
                  {t('orders.columns.customer')}
                </th>
                <th scope="col" className="px-4 py-2 font-semibold">
                  {t('home.orders.status')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-semibold">
                  {t('orders.columns.total')}
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b last:border-b-0 hover:bg-subtle/50">
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <Link to={`/orders/${order.id}`} className="font-semibold hover:underline">
                      #{order.number}
                    </Link>
                    <span className="mt-0.5 flex items-center gap-1.5 text-2xs text-muted-foreground">
                      <time dateTime={order.createdAt}>{formatAge(order.createdAt, language)}</time>
                      {order.source === 'ai' && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-selected-foreground">
                          <Sparkles aria-hidden="true" className="size-3" />
                          {t('home.orders.byAi')}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ContactAvatar name={order.customerName} size="xs" />
                      <span className="max-w-40 truncate font-medium">{order.customerName}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={statusTone[order.status]} className="rounded-full font-semibold">
                      {t(`orders.statuses.${order.status}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium tabular-nums">
                    {formatMoney(order.total, order.currency, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </HomeCard>
  );
}
