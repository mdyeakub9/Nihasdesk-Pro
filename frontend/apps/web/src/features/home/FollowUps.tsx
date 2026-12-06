import { cn } from '@nihasdesk/ui';
import { CalendarCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { formatTime } from '../../lib/format';
import { useFollowUpsToday } from '../leads/api';
import { OwnerBadge } from '../leads/LeadMenus';
import { leadPill } from '../leads/status';
import { followUpState } from '../leads/when';
import { useSession } from '../session/useSession';
import { useMembers } from '../team/api';
import { CardLink, CardSkeleton, HomeCard } from './HomeCard';

/**
 * "Follow-ups today" on Home (Issue #157 PR 4, design canvas "Home"): overdue and today's
 * follow-ups, soonest first; each opens the lead drawer.
 */
export function FollowUps() {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: session } = useSession();
  const everyone = session?.role === 'owner' || session?.role === 'admin';
  const { data: leads, isPending } = useFollowUpsToday(everyone);
  const { data: members = [] } = useMembers();

  return (
    <HomeCard
      id="home-follow-ups"
      title={t('home.followUps.title')}
      action={<CardLink to="/leads?view=today">{t('home.followUps.seeAll')}</CardLink>}
    >
      {isPending ? (
        <CardSkeleton rows={2} />
      ) : !leads?.length ? (
        <div className="flex items-center gap-3 px-4 py-5">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle text-muted-foreground"
          >
            <CalendarCheck className="size-5" />
          </span>
          <p className="text-sm text-secondary-foreground">{t('home.followUps.none')}</p>
        </div>
      ) : (
        <ul aria-labelledby="home-follow-ups">
          {leads.map((lead) => {
            const at = lead.followUpAt ?? lead.lastActivityAt;
            const overdue = followUpState(at) === 'overdue';
            const name = lead.name || t('inbox.unknownCustomer');
            const owner = members.find((m) => m.userId === lead.ownerId);
            return (
              <li key={lead.id} className="border-b last:border-b-0">
                <Link
                  to={`/leads?${new URLSearchParams({ lead: lead.id })}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-subtle/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <time
                    dateTime={at}
                    className={cn(
                      'w-24 shrink-0 text-xs font-semibold tabular-nums',
                      overdue && 'text-destructive',
                    )}
                  >
                    {t(overdue ? 'home.followUps.overdue' : 'home.followUps.today', {
                      time: formatTime(at, language),
                    })}
                  </time>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold">{name}</span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold',
                          leadPill[lead.status],
                        )}
                      >
                        {t(`leads.statuses.${lead.status}`)}
                      </span>
                    </span>
                    {lead.followUpNote && (
                      <span className="mt-0.5 block truncate text-xs text-secondary-foreground">
                        {lead.followUpNote}
                      </span>
                    )}
                  </span>
                  <span className="sr-only">
                    {owner ? t('home.followUps.owner', { name: owner.name }) : t('leads.noOwner')}
                  </span>
                  <OwnerBadge name={owner?.name ?? null} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeCard>
  );
}
