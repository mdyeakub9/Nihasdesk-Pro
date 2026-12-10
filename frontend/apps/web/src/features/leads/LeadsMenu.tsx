import { cn } from '@nihasdesk/ui';
import { AlarmClock, Plus, Tag, UserRound, UserRoundX, Users, type LucideIcon } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuItem } from '../inbox/InboxMenu';
import { useLeadCounts, useTags, type LeadScope } from './api';
import { customDot, customOf, useCustomStatuses } from './customStatus';
import { leadDot, leadStatuses } from './status';
import { leadViews, viewCount, type LeadView } from './views';

const viewIcons: Record<LeadView, LucideIcon> = {
  all: Users,
  mine: UserRound,
  unassigned: UserRoundX,
  today: AlarmClock,
};

/**
 * The Leads page's own menu on the canvas (design canvas "Leads"), like the inbox's: views, then each
 * status with the workspace's own statuses of it indented below (ADR 0037), then the tags. One is
 * picked at a time.
 */
export function LeadsMenu({
  scope,
  onScope,
  onNewTag,
}: {
  scope: LeadScope;
  onScope: (scope: LeadScope) => void;
  onNewTag: () => void;
}) {
  const { t } = useTranslation();
  const { data: counts } = useLeadCounts();
  const { data: tags = [] } = useTags();
  const { data: customs = [] } = useCustomStatuses();
  const icon = (Icon: LucideIcon) => (
    <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
  );
  const heading = 'px-2.5 pt-5 pb-1.5 text-2xs font-semibold tracking-wide text-muted-foreground uppercase';

  return (
    <div className="flex h-full flex-col overflow-y-auto px-1 py-1">
      <h2 className="px-2.5 pt-1 pb-2.5 text-lg font-bold tracking-tight">{t('nav.leads')}</h2>
      <h3 id="lead-views-heading" className="sr-only">
        {t('leads.viewsHeading')}
      </h3>
      <div role="group" aria-labelledby="lead-views-heading" className="flex flex-col gap-0.5">
        {leadViews.map((view) => (
          <MenuItem
            key={view}
            pressed={scope.kind === view}
            onClick={() => onScope({ kind: view })}
            icon={icon(viewIcons[view])}
            label={t(`leads.views.${view}`)}
            count={viewCount(view, counts)}
          />
        ))}
      </div>

      <h3 id="lead-statuses-heading" className={heading}>
        {t('leads.statusHeading')}
      </h3>
      <div role="group" aria-labelledby="lead-statuses-heading" className="flex flex-col gap-0.5">
        {leadStatuses.map((status) => (
          <Fragment key={status}>
            <MenuItem
              compact
              pressed={scope.kind === 'status' && scope.status === status}
              onClick={() => onScope({ kind: 'status', status })}
              icon={
                <span
                  aria-hidden="true"
                  className={cn('mx-1 size-2 shrink-0 rounded-full', leadDot[status])}
                />
              }
              label={t(`leads.statuses.${status}`)}
              count={counts?.byStatus[status] ?? 0}
            />
            {customOf(customs, status).map((custom) => (
              <div key={custom.id} className="pl-4">
                <MenuItem
                  compact
                  pressed={scope.kind === 'customStatus' && scope.id === custom.id}
                  onClick={() => onScope({ kind: 'customStatus', id: custom.id })}
                  icon={
                    <span
                      aria-hidden="true"
                      className={cn('mx-1 size-2 shrink-0 rounded-full', customDot[custom.color])}
                    />
                  }
                  label={custom.name}
                  count={counts?.byCustomStatus[custom.id] ?? 0}
                />
              </div>
            ))}
          </Fragment>
        ))}
      </div>

      <h3 id="lead-tags-heading" className={heading}>
        {t('leads.tagsHeading')}
      </h3>
      <div role="group" aria-labelledby="lead-tags-heading" className="flex flex-col gap-0.5">
        {tags.map((tag) => (
          <MenuItem
            key={tag.id}
            compact
            pressed={scope.kind === 'tag' && scope.tagId === tag.id}
            onClick={() => onScope({ kind: 'tag', tagId: tag.id })}
            icon={icon(Tag)}
            label={tag.name}
            count={tag.leads}
          />
        ))}
        <button
          type="button"
          onClick={onNewTag}
          className="flex h-7.5 w-full shrink-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-secondary-foreground hover:bg-surface/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          {t('leads.newTag')}
        </button>
      </div>
    </div>
  );
}
