import { Badge, EmptyState, Table, TableCell, TableHead, TableHeader, TableRow } from '@nihasdesk/ui';
import { ShoppingBag, Sparkles } from 'lucide-react';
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
        <EmptyState
          size="sm"
          as="p"
          icon={ShoppingBag}
          title={t('home.orders.none')}
          description={t('orders.emptyText.all')}
        />
      ) : (
        // Inside the card the cells are 8px narrower, so the text lines up with the card's heading.
        <div className="overflow-x-auto p-2">
          <Table className="[&_td]:px-2 [&_th]:px-2">
            <caption className="sr-only">{t('home.orders.title')}</caption>
            <TableHeader>
              <tr>
                <TableHead>{t('orders.columns.order')}</TableHead>
                <TableHead>{t('orders.columns.customer')}</TableHead>
                <TableHead>{t('home.orders.status')}</TableHead>
                <TableHead className="text-right">{t('orders.columns.total')}</TableHead>
              </tr>
            </TableHeader>
            <tbody>
              {orders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="whitespace-nowrap">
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
                  </TableCell>
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ContactAvatar name={order.customerName} size="xs" />
                      <span className="max-w-40 truncate font-medium">{order.customerName}</span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge tone={statusTone[order.status]} className="rounded-full font-semibold">
                      {t(`orders.statuses.${order.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatMoney(order.total, order.currency, language)}
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </HomeCard>
  );
}
