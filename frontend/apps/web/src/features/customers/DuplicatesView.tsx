import { Button, EmptyState } from '@nihasdesk/ui';
import { CircleCheck, Link2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay } from '../../lib/format';
import { useDismissDuplicate, useDuplicates, type CustomerSummary, type DuplicatePair } from './api';
import { MergeDialog } from './MergeDialog';
import { spentText } from './money';

function Person({ customer }: { customer: CustomerSummary }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const name = customer.name || t('inbox.unknownCustomer');
  const channel = customer.channels[0];
  const orders =
    customer.ordersCount > 0
      ? t('customers.duplicates.orders', {
          count: customer.ordersCount,
          spent: spentText(customer, language),
        })
      : t('customers.duplicates.noOrders');

  return (
    <span className="flex min-w-55 flex-1 items-center gap-2.5">
      <ContactAvatar name={name} {...(channel ? { channel } : {})} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[channel ? t(`channels.${channel}`) : null, customer.phone ?? customer.email]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <span className="block truncate text-xs text-secondary-foreground">
          {t('customers.duplicates.summary', { orders, date: formatDay(customer.createdAt, language) })}
        </span>
      </span>
    </span>
  );
}

/**
 * Possible duplicates (Issue #168 PR 5, design canvas "Customers · possible duplicates and merge"):
 * contacts that share an email or a phone number, to merge or to mark as different people.
 * Owner and Admin only.
 */
export function DuplicatesView({
  onMerged,
  onError,
}: {
  onMerged: (kept: CustomerSummary) => void;
  onError: (error: unknown) => void;
}) {
  const { t } = useTranslation();
  const { data: pairs, isPending } = useDuplicates(true);
  const dismiss = useDismissDuplicate();
  const [merging, setMerging] = useState<DuplicatePair | null>(null);

  if (isPending)
    return <div aria-busy="true" className="h-40 rounded-lg bg-subtle/50 motion-safe:animate-pulse" />;
  if (!pairs?.length)
    return (
      <EmptyState
        icon={CircleCheck}
        title={t('customers.duplicates.empty.title')}
        description={t('customers.duplicates.empty.text')}
      />
    );

  return (
    <>
      <ul className="flex flex-col gap-3">
        {pairs.map((pair) => {
          const names = [pair.keep, pair.merge].map((c) => c.name || t('inbox.unknownCustomer'));
          const reason = t(
            `customers.duplicates.match.${pair.matches.length > 1 ? 'both' : (pair.matches[0] ?? 'phone')}`,
          );
          return (
            <li
              key={`${pair.keep.id}:${pair.merge.id}`}
              aria-label={t('customers.duplicates.pairLabel', { reason, a: names[0], b: names[1] })}
              className="flex flex-wrap items-center gap-4 rounded-xl border px-4 py-3.5"
            >
              <span className="inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-full bg-selected px-2.5 text-xs font-semibold text-selected-foreground">
                <Link2 className="size-3.5" aria-hidden="true" />
                {reason}
              </span>
              <Person customer={pair.keep} />
              <Person customer={pair.merge} />
              <span className="ml-auto flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={dismiss.isPending}
                  onClick={() => dismiss.mutate([pair.keep.id, pair.merge.id], { onError })}
                >
                  {t('customers.duplicates.dismiss')}
                </Button>
                <Button size="sm" onClick={() => setMerging(pair)}>
                  {t('customers.duplicates.merge')}
                </Button>
              </span>
            </li>
          );
        })}
      </ul>
      {merging && (
        <MergeDialog
          pair={merging}
          onClose={() => setMerging(null)}
          onMerged={(kept) => {
            setMerging(null);
            onMerged(kept);
          }}
        />
      )}
    </>
  );
}
