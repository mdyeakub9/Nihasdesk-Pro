import {
  Button,
  cn,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@nihasdesk/ui';
import { AlertCircle, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay } from '../../lib/format';
import { authErrorMessage, isErrorCode } from '../auth/errors';
import { formatMoney } from '../catalog/money';
import { sharedChannels, useMergeContacts, type CustomerSummary, type DuplicatePair } from './api';
import { spentText } from './money';

/** What the kept contact looks like afterwards: its own facts first, the other's fill the gaps. */
function mergedPreview(kept: CustomerSummary, gone: CustomerSummary, language: string) {
  const channels = [...new Set([...kept.channels, ...gone.channels])];
  const tags = [...new Map([...kept.tags, ...gone.tags].map((tag) => [tag.id, tag])).values()];
  const orders = kept.ordersCount + gone.ordersCount;
  const currency = kept.currency ?? gone.currency;
  // Totals in two currencies can't be added; the API recounts them after the merge anyway.
  const sameMoney = !kept.currency || !gone.currency || kept.currency === gone.currency;
  const spent =
    currency && sameMoney ? formatMoney(kept.totalSpent + gone.totalSpent, currency, language) : null;
  return { name: kept.name ?? gone.name, channels, tags, orders, spent };
}

function Side({ customer, kept, onPick }: { customer: CustomerSummary; kept: boolean; onPick: () => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const name = customer.name || t('inbox.unknownCustomer');
  const channel = customer.channels[0];
  const facts: [string, string][] = [
    [t('customers.merge.contact'), customer.phone ?? customer.email ?? '—'],
    [
      t('customers.columns.orders'),
      customer.ordersCount > 0
        ? `${customer.ordersCount} · ${spentText(customer, language)}`
        : t('customers.merge.none'),
    ],
    [t('customers.columns.tags'), customer.tags.map((tag) => tag.name).join(', ') || '—'],
    [t('customers.merge.since'), formatDay(customer.createdAt, language)],
  ];

  return (
    <label
      className={cn(
        'flex cursor-pointer flex-col gap-3 rounded-xl border bg-surface p-3.5 has-focus-visible:ring-2 has-focus-visible:ring-ring',
        kept ? 'border-primary ring-3 ring-selected' : 'hover:border-brand-soft-border',
      )}
    >
      <span
        className={cn(
          'flex items-center gap-2 text-xs font-semibold',
          kept ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        <input type="radio" name="keep" checked={kept} onChange={onPick} className="size-4 accent-primary" />
        {kept ? t('customers.merge.keepThis') : t('customers.merge.moveThis')}
      </span>
      <span className="flex items-center gap-2.5">
        <ContactAvatar name={name} {...(channel ? { channel } : {})} />
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold">{name}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-secondary-foreground">
            {customer.channels.map((c) => (
              <span key={c} className="inline-flex items-center gap-1">
                <ChannelIcon channel={c} size={14} />
                {t(`channels.${c}`)}
              </span>
            ))}
          </span>
        </span>
      </span>
      <dl className="grid grid-cols-[5.5rem_1fr] gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 truncate">{value}</dd>
          </div>
        ))}
      </dl>
    </label>
  );
}

/**
 * Merge two contacts of one person (Issue #168 PR 5, design canvas "Customers · possible duplicates
 * and merge"). The user picks the one to keep; everything of the other moves into it and it is
 * deleted. Two contacts on the same channel can't be merged; the API refuses them too.
 */
export function MergeDialog({
  pair,
  onClose,
  onMerged,
}: {
  pair: DuplicatePair;
  onClose: () => void;
  onMerged: (kept: CustomerSummary) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const [keepId, setKeepId] = useState(pair.keep.id);
  const merge = useMergeContacts();
  const kept = keepId === pair.keep.id ? pair.keep : pair.merge;
  const gone = kept === pair.keep ? pair.merge : pair.keep;
  const clash = sharedChannels(pair.keep, pair.merge);
  const refused = clash.length > 0 || isErrorCode(merge.error, 'customer.merge_same_channel');
  const preview = mergedPreview(kept, gone, language);
  const goneName = gone.name || t('inbox.unknownCustomer');
  const clashChannel = clash[0] ? t(`channels.${clash[0]}`) : null;

  const rows: [string, string][] = [
    [t('customers.merge.name'), preview.name || t('inbox.unknownCustomer')],
    [t('customers.channelsHeading'), preview.channels.map((c) => t(`channels.${c}`)).join(', ') || '—'],
    [
      t('customers.columns.orders'),
      preview.orders > 0
        ? preview.spent
          ? `${preview.orders} · ${preview.spent}`
          : String(preview.orders)
        : t('customers.merge.none'),
    ],
    [t('customers.columns.tags'), preview.tags.map((tag) => tag.name).join(', ') || '—'],
    [t('customers.merge.history'), t('customers.merge.historyValue')],
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && !merge.isPending && onClose()}>
      <DialogContent size="lg">
        <DialogHeader closeLabel={t('actions.close')}>
          <DialogTitle>{t('customers.merge.title')}</DialogTitle>
          <DialogDescription>{t('customers.merge.intro')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">{t('customers.merge.pick')}</legend>
            {[pair.keep, pair.merge].map((customer) => (
              <Side
                key={customer.id}
                customer={customer}
                kept={customer.id === kept.id}
                onPick={() => {
                  setKeepId(customer.id);
                  merge.reset();
                }}
              />
            ))}
          </fieldset>

          {refused ? (
            <p
              role="alert"
              className="flex gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                <strong className="font-bold">{t('customers.merge.refusedTitle')}</strong>{' '}
                {clashChannel
                  ? t('customers.merge.refusedChannel', { channel: clashChannel })
                  : t('customers.merge.refused')}
              </span>
            </p>
          ) : (
            <>
              <section aria-labelledby="merge-after" className="rounded-lg border bg-subtle/50 px-3.5 py-3">
                <h3 id="merge-after" className="mb-2 text-sm font-bold">
                  {t('customers.merge.after')}
                </h3>
                <dl className="grid grid-cols-[7rem_1fr] gap-y-1 text-sm">
                  {rows.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <p className="flex items-start gap-2 text-sm text-warning-foreground">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('customers.merge.warning', { name: goneName })}
              </p>
              {merge.error && (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {authErrorMessage(merge.error, t)}
                </p>
              )}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={merge.isPending} onClick={onClose}>
            {t('team.cancel')}
          </Button>
          <Button
            disabled={refused || merge.isPending}
            onClick={() =>
              merge.mutate({ keepId: kept.id, mergeId: gone.id }, { onSuccess: (result) => onMerged(result) })
            }
          >
            {t('customers.merge.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
