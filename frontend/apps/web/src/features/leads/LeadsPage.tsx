import { Button, cn, EmptyState, Input, Select, useScrolled } from '@nihasdesk/ui';
import { Download, Search, SearchX, Users } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { authErrorMessage } from '../auth/errors';
import { channels } from '../inbox/types';
import { useSession } from '../session/useSession';
import { useMembers } from '../team/api';
import {
  defaultLeadFilters,
  downloadLeadsCsv,
  useBulkLeads,
  useLeads,
  useTags,
  type LeadFilters,
  type LeadScope,
  type LeadSort,
} from './api';
import { BulkBar } from './BulkBar';
import { customOf, useCustomStatuses } from './customStatus';
import { LeadDrawer } from './LeadDrawer';
import { LeadsMenu } from './LeadsMenu';
import { LeadsTable } from './LeadsTable';
import { NewTagDialog } from './NewTagDialog';
import { canExportLeads, leadStatuses } from './status';
import { leadViews } from './views';

const sorts: LeadSort[] = ['recent', 'newest', 'follow_up'];
const channelFilters = [...channels, 'website'] as const;

/** The scope as one string, for the phone-width select. */
function scopeKey(scope: LeadScope) {
  return scope.kind === 'status'
    ? `status:${scope.status}`
    : scope.kind === 'tag'
      ? `tag:${scope.tagId}`
      : scope.kind === 'customStatus'
        ? `custom:${scope.id}`
        : scope.kind;
}

function scopeFromKey(key: string): LeadScope {
  if (key.startsWith('status:'))
    return { kind: 'status', status: key.slice(7) as (typeof leadStatuses)[number] };
  if (key.startsWith('tag:')) return { kind: 'tag', tagId: key.slice(4) };
  if (key.startsWith('custom:')) return { kind: 'customStatus', id: key.slice(7) };
  return { kind: key as (typeof leadViews)[number] };
}

/** Leads (Issue #157 PR 3, design canvas "Leads"): the team's list of people to follow up, with bulk changes. */
export function LeadsPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const myId = session?.user.id;
  const { data: members = [] } = useMembers();
  const { data: tags = [] } = useTags();
  const { data: customs = [] } = useCustomStatuses();
  // The open lead lives in the address (`?lead=`), so Home and the inbox can link straight to it.
  const [params, setParams] = useSearchParams();
  // Home's "See all" opens the follow-ups due today (`?view=today`).
  const [filters, setFilters] = useState<LeadFilters>(() =>
    params.get('view') === 'today' ? { ...defaultLeadFilters, scope: { kind: 'today' } } : defaultLeadFilters,
  );
  const [search, setSearch] = useState('');
  const { scrolled, onScroll } = useScrolled();
  const query = useDeferredValue(search.trim());
  const shown = { ...filters, query };
  const leads = useLeads(shown);
  const items = leads.data?.pages.flatMap((page) => page.items) ?? [];
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [newTag, setNewTag] = useState<'menu' | 'bulk' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const bulk = useBulkLeads();
  const openLead = params.get('lead');
  const showLead = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('lead', id);
        else next.delete('lead');
        return next;
      },
      { replace: id === null },
    );

  const change = (patch: Partial<LeadFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setSelected(new Set());
  };
  const onError = (failure: unknown) => setError(authErrorMessage(failure, t));
  const select = (ids: string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  // Only rows still on screen count, so a filter change never changes hidden leads.
  const chosen = items.filter((lead) => selected.has(lead.id)).map((lead) => lead.id);

  const title = (() => {
    const scope = filters.scope;
    if (scope.kind === 'status')
      return t('leads.statusTitle', { status: t(`leads.statuses.${scope.status}`) });
    if (scope.kind === 'tag')
      return t('leads.tagTitle', { tag: tags.find((tag) => tag.id === scope.tagId)?.name ?? '' });
    if (scope.kind === 'customStatus')
      return t('leads.statusTitle', { status: customs.find((c) => c.id === scope.id)?.name ?? '' });
    return t(`leads.views.${scope.kind}`);
  })();
  const filtered = query !== '' || filters.channel !== 'all' || filters.scope.kind !== 'all';

  const exportCsv = async () => {
    setExporting(true);
    setNotice(null);
    try {
      const { truncated } = await downloadLeadsCsv(shown);
      if (truncated) setNotice(t('leads.exportTruncated'));
    } catch (failure) {
      onError(failure);
    } finally {
      setExporting(false);
    }
  };

  const scopeOptions = [
    ...leadViews.map((view) => ({ value: view, label: t(`leads.views.${view}`) })),
    ...leadStatuses.flatMap((status) => [
      { value: `status:${status}`, label: t(`leads.statuses.${status}`) },
      ...customOf(customs, status).map((custom) => ({
        value: `custom:${custom.id}`,
        label: `${t(`leads.statuses.${status}`)} · ${custom.name}`,
      })),
    ]),
    ...tags.map((tag) => ({ value: `tag:${tag.id}`, label: tag.name })),
  ];

  return (
    // Panels on the canvas (ADR 0033), as in the inbox: the menu sits on the canvas, the list is a card.
    <div className="flex min-h-0 flex-1 gap-2">
      <nav aria-label={t('leads.menu')} className="hidden w-49 shrink-0 lg:block">
        <LeadsMenu
          scope={filters.scope}
          onScope={(scope) => change({ scope })}
          onNewTag={() => setNewTag('menu')}
        />
      </nav>

      {/* The title, search and filters stay put; only the rows scroll, under the column names (redesign K). */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-surface shadow-sm">
        <div className={cn('relative z-20 bg-surface transition-shadow', scrolled && 'shadow-float')}>
          <header className="flex flex-wrap items-center gap-3 px-4 pt-5 md:px-6">
            <div className="min-w-55 flex-1">
              <h1 className="text-xl font-bold tracking-tight">{title}</h1>
              <p className="mt-0.5 text-sm text-secondary-foreground">{t('leads.intro')}</p>
            </div>
            {canExportLeads(session?.role) && (
              <Button variant="outline" disabled={exporting} onClick={() => void exportCsv()}>
                <Download aria-hidden="true" />
                {t('leads.export')}
              </Button>
            )}
          </header>

          <div className="flex flex-wrap items-center gap-2 px-4 pt-3.5 pb-3 md:px-6">
            <Select
              className="w-44 lg:hidden"
              aria-label={t('leads.menu')}
              value={scopeKey(filters.scope)}
              onValueChange={(key) => change({ scope: scopeFromKey(key) })}
              options={scopeOptions}
            />
            <div className="relative max-w-80 min-w-50 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label={t('leads.search')}
                placeholder={t('leads.searchPlaceholder')}
                className="bg-subtle/50 pl-9"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSelected(new Set());
                }}
              />
            </div>
            <Select
              className="w-44"
              aria-label={t('leads.channel')}
              value={filters.channel}
              onValueChange={(channel) => change({ channel: channel as LeadFilters['channel'] })}
              options={[
                { value: 'all', label: t('leads.allChannels') },
                ...channelFilters.map((channel) => ({ value: channel, label: t(`channels.${channel}`) })),
              ]}
            />
            <span className="hidden flex-1 md:block" />
            <Select
              className="w-48"
              aria-label={t('leads.sortLabel')}
              value={filters.sort}
              onValueChange={(sort) => change({ sort: sort as LeadSort })}
              options={sorts.map((sort) => ({ value: sort, label: t(`leads.sort.${sort}`) }))}
            />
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

        <div className="relative min-h-0 flex-1 overflow-auto px-4 pb-24 md:px-6" onScroll={onScroll}>
          <div>
            {leads.isPending ? (
              <div aria-busy="true" className="h-40 rounded-lg bg-subtle/50 motion-safe:animate-pulse" />
            ) : items.length === 0 ? (
              filtered ? (
                <EmptyState icon={SearchX} title={t('leads.noMatch')} description={t('leads.noMatchText')} />
              ) : (
                <EmptyState icon={Users} title={t('leads.empty.title')} description={t('leads.empty.text')} />
              )
            ) : (
              <>
                <LeadsTable
                  leads={items}
                  selected={selected}
                  onSelect={select}
                  members={members}
                  myId={myId}
                  onError={onError}
                  onOpen={showLead}
                  caption={title}
                />
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <p className="flex-1 px-0.5 text-xs text-muted-foreground">
                    {t('leads.showing', { count: items.length })}
                  </p>
                  {leads.hasNextPage && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={leads.isFetchingNextPage}
                      onClick={() => void leads.fetchNextPage()}
                    >
                      {t('leads.more')}
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {chosen.length > 0 && (
          <BulkBar
            ids={chosen}
            members={members}
            myId={myId}
            onDone={() => setSelected(new Set())}
            onNewTag={() => setNewTag('bulk')}
            onError={onError}
          />
        )}
      </div>

      {openLead && <LeadDrawer key={openLead} leadId={openLead} onClose={() => showLead(null)} />}

      {newTag && (
        <NewTagDialog
          onClose={() => setNewTag(null)}
          onCreated={(tag) => {
            // From the bulk bar, the new tag goes on the chosen leads straight away.
            if (newTag === 'bulk' && chosen.length > 0)
              bulk.mutate(
                { contactIds: chosen, action: 'add_tag', tagId: tag.id },
                { onSuccess: () => setSelected(new Set()), onError },
              );
          }}
        />
      )}
    </div>
  );
}
