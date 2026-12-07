import { Button, cn, EmptyState, Input, Select, useScrolled } from '@nihasdesk/ui';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, Download, Search, SearchX, UserRoundCheck, X } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { languageName } from '../../lib/format';
import { authErrorMessage } from '../auth/errors';
import { channels } from '../inbox/types';
import { useTags } from '../leads/api';
import { useSession } from '../session/useSession';
import {
  canExportCustomers,
  canMergeCustomers,
  customerLanguages,
  customerSorts,
  customerKeys,
  customerTabs,
  defaultCustomerFilters,
  downloadCustomersCsv,
  useCustomers,
  type CustomerFilters,
  type CustomerScope,
  type CustomerSort,
  type CustomerTab,
} from './api';
import { CustomerDrawer } from './CustomerDrawer';
import { CustomersMenu } from './CustomersMenu';
import { CustomersTable } from './CustomersTable';
import { DuplicatesView } from './DuplicatesView';

const channelFilters = [...channels, 'website'] as const;

/** The scope as one string, for the phone-width select. */
function scopeKey(scope: CustomerScope) {
  return scope.kind === 'channel'
    ? `channel:${scope.channel}`
    : scope.kind === 'tag'
      ? `tag:${scope.tagId}`
      : scope.kind;
}

function scopeFromKey(key: string): CustomerScope {
  if (key.startsWith('channel:'))
    return { kind: 'channel', channel: key.slice(8) as (typeof channelFilters)[number] };
  if (key.startsWith('tag:')) return { kind: 'tag', tagId: key.slice(4) };
  return { kind: key as CustomerTab };
}

/**
 * Customers (Issue #168 PR 4, design canvas "Customers"): everyone who bought, with their order
 * totals; "All contacts" shows the people who haven't bought yet too.
 */
export function CustomersPage() {
  const { t, i18n } = useTranslation();
  const uiLanguage = i18n.resolvedLanguage ?? 'en';
  const { data: session } = useSession();
  const { data: tags = [] } = useTags();
  // The open profile lives in the address (`?customer=`), so other pages can link straight to it.
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState<CustomerFilters>(defaultCustomerFilters);
  const [search, setSearch] = useState('');
  const { scrolled, onScroll } = useScrolled();
  const query = useDeferredValue(search.trim());
  const shown = { ...filters, query };
  const customers = useCustomers(shown);
  const items = customers.data?.pages.flatMap((page) => page.items) ?? [];
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  // Owner and Admin also see the possible duplicates in place of the list (Issue #168 PR 5).
  const canMerge = canMergeCustomers(session?.role);
  const [duplicates, setDuplicates] = useState(false);
  const [merged, setMerged] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const openCustomer = params.get('customer');
  const showCustomer = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('customer', id);
        else next.delete('customer');
        return next;
      },
      { replace: id === null },
    );

  const change = (patch: Partial<CustomerFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    if (patch.scope) setDuplicates(false);
  };
  const onError = (failure: unknown) => setError(authErrorMessage(failure, t));

  const scope = filters.scope;
  const title = duplicates
    ? t('customers.duplicates.title')
    : scope.kind === 'channel'
      ? t('customers.channelTitle', { channel: t(`channels.${scope.channel}`) })
      : scope.kind === 'tag'
        ? t('leads.tagTitle', { tag: tags.find((tag) => tag.id === scope.tagId)?.name ?? '' })
        : t(`customers.tabs.${scope.kind}`);
  const intro = duplicates
    ? t('customers.duplicates.intro')
    : t(`customers.intro.${scope.kind === 'all' || scope.kind === 'repeat' ? scope.kind : 'customers'}`);
  const filtered = query !== '' || filters.language !== 'all' || scope.kind !== 'customers';

  const exportCsv = async () => {
    setExporting(true);
    setNotice(null);
    try {
      const { truncated } = await downloadCustomersCsv(shown);
      if (truncated) setNotice(t('customers.exportTruncated'));
    } catch (failure) {
      onError(failure);
    } finally {
      setExporting(false);
    }
  };

  const scopeOptions = [
    ...customerTabs.map((tab) => ({ value: tab, label: t(`customers.tabs.${tab}`) })),
    ...channelFilters.map((channel) => ({
      value: `channel:${channel}`,
      label: t('customers.channelTitle', { channel: t(`channels.${channel}`) }),
    })),
    ...tags.map((tag) => ({ value: `tag:${tag.id}`, label: tag.name })),
    ...(canMerge ? [{ value: 'duplicates', label: t('customers.duplicates.title') }] : []),
  ];

  return (
    // Panels on the canvas (ADR 0033), as in Leads: the menu sits on the canvas, the list is a card.
    <div className="flex min-h-0 flex-1 gap-2">
      <nav aria-label={t('customers.menu')} className="hidden w-49 shrink-0 lg:block">
        <CustomersMenu
          scope={duplicates ? null : filters.scope}
          onScope={(next) => change({ scope: next })}
          onDuplicates={() => setDuplicates(true)}
        />
      </nav>

      {/* The title, search and filters stay put; only the rows scroll, under the column names (redesign K). */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-surface shadow-sm">
        <div className={cn('relative z-20 bg-surface transition-shadow', scrolled && 'shadow-float')}>
          <header className="flex flex-wrap items-center gap-3 px-4 pt-5 md:px-6">
            <div className="min-w-55 flex-1">
              <h1 className="text-xl font-bold tracking-tight">{title}</h1>
              <p className="mt-0.5 text-sm text-secondary-foreground">{intro}</p>
            </div>
            {!duplicates && canExportCustomers(session?.role) && (
              <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
                <Download aria-hidden="true" />
                {t('customers.export')}
              </Button>
            )}
          </header>

          <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 pb-3 md:px-6">
            <Select
              className="w-48 lg:hidden"
              aria-label={t('customers.menu')}
              value={duplicates ? 'duplicates' : scopeKey(filters.scope)}
              onValueChange={(key) =>
                key === 'duplicates' ? setDuplicates(true) : change({ scope: scopeFromKey(key) })
              }
              options={scopeOptions}
            />
            {!duplicates && (
              <>
                <div className="relative max-w-80 min-w-50 flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label={t('customers.search')}
                    placeholder={t('leads.searchPlaceholder')}
                    className="bg-subtle/50 pl-9"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <Select
                  className="w-44"
                  aria-label={t('customers.language')}
                  value={filters.language}
                  onValueChange={(language) => change({ language: language as CustomerFilters['language'] })}
                  options={[
                    { value: 'all', label: t('customers.allLanguages') },
                    ...customerLanguages.map((code) => ({
                      value: code,
                      label: languageName(code, uiLanguage),
                    })),
                  ]}
                />
                <span className="hidden flex-1 md:block" />
                <Select
                  className="w-48"
                  aria-label={t('customers.sortLabel')}
                  value={filters.sort}
                  onValueChange={(sort) => change({ sort: sort as CustomerSort })}
                  options={customerSorts.map((sort) => ({ value: sort, label: t(`customers.sort.${sort}`) }))}
                />
              </>
            )}
          </div>

          {(error || notice) && (
            <div className="px-4 pb-3 md:px-6">
              {error && (
                <p
                  role="alert"
                  className="flex items-center gap-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  <span className="flex-1">{error}</span>
                  <button type="button" className="font-semibold underline" onClick={() => setError(null)}>
                    {t('actions.close')}
                  </button>
                </p>
              )}
              {notice && (
                <p role="status" className="rounded-lg bg-warning px-3 py-2 text-sm text-warning-foreground">
                  {notice}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="relative min-h-0 flex-1 overflow-auto px-4 pb-10 md:px-6" onScroll={onScroll}>
          <div>
            {duplicates ? (
              <DuplicatesView
                onError={onError}
                onMerged={(kept) => setMerged(kept.name || t('inbox.unknownCustomer'))}
              />
            ) : customers.isPending ? (
              <div aria-busy="true" className="h-40 rounded-lg bg-subtle/50 motion-safe:animate-pulse" />
            ) : items.length === 0 ? (
              filtered ? (
                <EmptyState icon={SearchX} title={t('leads.noMatch')} description={t('leads.noMatchText')} />
              ) : (
                <EmptyState
                  icon={UserRoundCheck}
                  title={t('customers.empty.title')}
                  description={t('customers.empty.text')}
                />
              )
            ) : (
              <>
                <CustomersTable customers={items} onOpen={showCustomer} caption={title} />
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <p className="flex-1 px-0.5 text-xs text-muted-foreground">
                    {t('customers.showing', { count: items.length })}
                  </p>
                  {customers.hasNextPage && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={customers.isFetchingNextPage}
                      onClick={() => void customers.fetchNextPage()}
                    >
                      {t('leads.more')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {merged && (
          <p
            role="status"
            className="absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-foreground py-2 pr-2 pl-3.5 text-sm whitespace-nowrap text-background shadow-float"
          >
            <CircleCheck className="size-4" aria-hidden="true" />
            {t('customers.merge.done', { name: merged })}
            <button
              type="button"
              aria-label={t('actions.close')}
              onClick={() => setMerged(null)}
              className="flex size-7 items-center justify-center rounded-lg hover:bg-background/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </p>
        )}
      </div>

      {openCustomer && (
        <CustomerDrawer
          key={openCustomer}
          customerId={openCustomer}
          onClose={() => {
            showCustomer(null);
            // Name, tags or contact changed in the drawer show in the list too.
            void queryClient.invalidateQueries({ queryKey: customerKeys.all });
          }}
        />
      )}
    </div>
  );
}
