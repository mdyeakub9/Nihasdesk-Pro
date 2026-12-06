import {
  Button,
  cn,
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useScrolled,
} from '@nihasdesk/ui';
import { Plus, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatMoney } from '../catalog/money';
import { CreateOrderDialog } from './CreateOrderDialog';
import { AiOrderBadge, StatusPill } from './OrderBadges';
import { orderStatuses, useOrderCounts, useOrders, type OrderCounts, type OrderFilter } from './api';
import { orderWhen } from './when';

const filters: OrderFilter[] = ['all', ...orderStatuses];

function countFor(filter: OrderFilter, counts: OrderCounts) {
  return filter === 'all' ? orderStatuses.reduce((sum, s) => sum + counts[s], 0) : counts[filter];
}

/** One tab's orders, newest first, 30 at a time. */
function OrdersTable({ filter, total }: { filter: OrderFilter; total: number | undefined }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const orders = useOrders(filter);
  const items = orders.data?.pages.flatMap((page) => page.items) ?? [];

  if (orders.isPending)
    return <div aria-busy="true" className="h-40 rounded-lg bg-subtle/50 motion-safe:animate-pulse" />;
  if (items.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
        <ShoppingBag className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h2 className="text-base font-semibold">{t(`orders.empty.${filter}`)}</h2>
      </div>
    );

  return (
    <>
      <Table className="min-w-190">
        <caption className="sr-only">
          {filter === 'all' ? t('nav.orders') : t(`orders.statuses.${filter}`)}
        </caption>
        <TableHeader sticky>
          <tr>
            <TableHead>{t('orders.columns.order')}</TableHead>
            <TableHead>{t('orders.columns.customer')}</TableHead>
            <TableHead>{t('orders.columns.items')}</TableHead>
            <TableHead>{t('orders.columns.status')}</TableHead>
            <TableHead>{t('orders.columns.created')}</TableHead>
            <TableHead className="text-right">{t('orders.columns.total')}</TableHead>
          </tr>
        </TableHeader>
        <tbody>
          {items.map((order) => (
            <TableRow key={order.id}>
              <TableCell className="py-3">
                <span className="flex items-center gap-2">
                  <Link to={`/orders/${order.id}`} className="font-semibold text-primary hover:underline">
                    #{order.number}
                  </Link>
                  {order.source === 'ai' && <AiOrderBadge />}
                </span>
              </TableCell>
              <TableCell className="max-w-56 truncate py-3 font-medium">{order.customerName}</TableCell>
              <TableCell className="py-3 text-secondary-foreground">
                {t('orders.itemCount', { count: order.itemCount })}
              </TableCell>
              <TableCell className="py-3">
                <StatusPill status={order.status} />
              </TableCell>
              <TableCell className="py-3 whitespace-nowrap text-secondary-foreground">
                <time dateTime={order.createdAt}>{orderWhen(order.createdAt, language, t)}</time>
              </TableCell>
              <TableCell className="py-3 text-right tabular-nums">
                {formatMoney(order.total, order.currency, language)}
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
      <div className="mt-2.5 flex flex-wrap items-center gap-3">
        {total !== undefined && (
          <p className="flex-1 px-0.5 text-xs text-muted-foreground">
            {t('orders.showing', { shown: items.length, count: total })}
          </p>
        )}
        {orders.hasNextPage && (
          <Button
            variant="outline"
            size="sm"
            disabled={orders.isFetchingNextPage}
            onClick={() => void orders.fetchNextPage()}
          >
            {t('orders.more')}
          </Button>
        )}
      </div>
    </>
  );
}

/** Orders (PRD 4.9, design canvas "Orders"): every order, or one status; AI requests wait for a person. */
export function OrdersPage() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [creating, setCreating] = useState(false);
  const { data: counts } = useOrderCounts();
  const { scrolled, onScroll, reset } = useScrolled();

  return (
    // The title and the tabs stay put; only the rows scroll, under the column names (redesign K).
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        value={filter}
        onValueChange={(value) => {
          setFilter(value as OrderFilter);
          reset();
        }}
      >
        <header className="flex flex-col gap-3.5 px-4 pt-5 md:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-55 flex-1">
              <h1 className="text-xl font-bold tracking-tight">{t('nav.orders')}</h1>
              <p className="mt-0.5 text-sm text-secondary-foreground">{t('orders.intro')}</p>
            </div>
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" />
              {t('orders.new')}
            </Button>
          </div>
        </header>
        <div
          className={cn(
            'relative z-20 bg-surface px-4 pt-3.5 pb-3 transition-shadow md:px-6',
            scrolled && 'shadow-float',
          )}
        >
          {/* Scrolls sideways on phones. The grey line is an inset shadow, so the chosen tab's line can
              cover it without the -1px overlap that would make the row scroll up and down. */}
          <TabsList
            aria-label={t('orders.status')}
            className="flex flex-nowrap gap-4.5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]"
          >
            {filters.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                variant="underline"
                className="mb-0 h-9 font-semibold whitespace-nowrap"
              >
                {value === 'all' ? t('orders.all') : t(`orders.statuses.${value}`)}
                {counts && (
                  <span className="rounded-full bg-subtle px-1.5 text-2xs font-semibold text-secondary-foreground">
                    {countFor(value, counts)}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {creating && <CreateOrderDialog onClose={() => setCreating(false)} />}

        {filters.map((value) => (
          <TabsContent
            key={value}
            value={value}
            className="min-h-0 flex-1 overflow-auto px-4 pb-6 md:px-6"
            onScroll={onScroll}
          >
            <OrdersTable filter={value} total={counts && countFor(value, counts)} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
