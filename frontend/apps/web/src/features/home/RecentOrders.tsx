import { Badge } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatMoney } from '../catalog/money';
import { useRecentOrders } from '../orders/api';
import { statusTone } from '../orders/status';

/** The newest orders in any status (design canvas "Home"); the Orders page has the rest. */
export function RecentOrders() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: orders = [], isPending } = useRecentOrders(5);

  return (
    <section aria-labelledby="home-orders" className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="home-orders" className="text-base font-bold">
          {t('home.orders.title')}
        </h2>
        <Link to="/orders" className="text-xs font-semibold text-primary hover:underline">
          {t('home.orders.viewAll')}
        </Link>
      </div>
      {isPending ? (
        <div aria-busy="true" className="h-40 rounded-lg border" />
      ) : orders.length === 0 ? (
        <p className="rounded-lg border px-3.5 py-3 text-sm text-secondary-foreground">
          {t('home.orders.none')}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('home.orders.title')}</caption>
            <thead className="border-b text-xs text-secondary-foreground">
              <tr>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {t('orders.columns.order')}
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {t('orders.columns.customer')}
                </th>
                <th scope="col" className="px-3.5 py-2.5 font-semibold">
                  {t('home.orders.status')}
                </th>
                <th scope="col" className="px-3.5 py-2.5 text-right font-semibold">
                  {t('orders.columns.total')}
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b last:border-b-0 hover:bg-subtle">
                  <td className="px-3.5 py-2.5">
                    <Link to={`/orders/${order.id}`} className="font-semibold hover:underline">
                      #{order.number}
                    </Link>
                  </td>
                  <td className="max-w-40 truncate px-3.5 py-2.5">{order.customerName}</td>
                  <td className="px-3.5 py-2.5">
                    <Badge tone={statusTone[order.status]} className="rounded-full font-semibold">
                      {t(`orders.statuses.${order.status}`)}
                    </Badge>
                  </td>
                  <td className="px-3.5 py-2.5 text-right tabular-nums">
                    {formatMoney(order.total, order.currency, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
