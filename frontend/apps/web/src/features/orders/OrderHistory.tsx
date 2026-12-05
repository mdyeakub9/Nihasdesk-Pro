import { cn } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import type { Order } from './api';
import { orderDateTime } from './when';

type Step = { key: string; dot: string; title: string; detail: string };

/**
 * What happened to the order (design canvas "Order detail"): who created it, then whether it waits
 * for a person, was confirmed or was rejected. Built from the order itself; there is no event log.
 */
export function OrderHistory({ order }: { order: Order }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const decided = order.decidedAt ?? order.createdAt;

  const steps: Step[] = [
    {
      key: 'created',
      dot: 'bg-primary',
      title: t(order.source === 'ai' ? 'orders.history.createdByAi' : 'orders.history.createdByTeam'),
      detail: orderDateTime(order.createdAt, language),
    },
  ];
  if (order.status === 'pending')
    steps.push({
      key: 'waiting',
      dot: 'bg-warning-foreground/50',
      title: t('orders.history.waiting'),
      detail: t('orders.history.stockAfterApproval'),
    });
  // A team order is confirmed when it is created, so only a request gets its own step.
  if (order.status === 'confirmed' && order.source === 'ai')
    steps.push({
      key: 'approved',
      dot: 'bg-success-foreground',
      title: t('orders.history.approved'),
      detail: orderDateTime(decided, language),
    });
  if (order.status === 'rejected')
    steps.push({
      key: 'rejected',
      dot: 'bg-destructive',
      title: t('orders.history.rejected'),
      detail: orderDateTime(decided, language),
    });

  return (
    <section aria-labelledby="order-history" className="flex flex-col gap-3 rounded-lg border p-4.5">
      <h2 id="order-history" className="text-sm font-bold">
        {t('orders.history.title')}
      </h2>
      <ol className="flex flex-col gap-2.5">
        {steps.map((step) => (
          <li key={step.key} className="flex gap-2.5">
            <span aria-hidden="true" className={cn('mt-1.5 size-2 shrink-0 rounded-full', step.dot)} />
            <span>
              <span className="block font-semibold">{step.title}</span>
              <span className="block text-xs text-muted-foreground">{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
