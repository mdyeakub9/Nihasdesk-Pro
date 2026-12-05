import { Badge, cn } from '@nihasdesk/ui';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { OrderStatus } from './api';
import { statusTone } from './status';

/** An order's status as a round pill (design canvas "Orders"): always a word, never colour alone. */
export function StatusPill({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  return (
    <Badge tone={statusTone[status]} className="rounded-full font-semibold">
      {t(`orders.statuses.${status}`)}
    </Badge>
  );
}

/** Marks an order request the AI created; a person still approves it (ADR 0025). */
export function AiOrderBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone="ai" className={cn('rounded-full text-2xs font-bold tracking-wide uppercase', className)}>
      <Sparkles aria-hidden="true" />
      {t('orders.byAi')}
    </Badge>
  );
}
