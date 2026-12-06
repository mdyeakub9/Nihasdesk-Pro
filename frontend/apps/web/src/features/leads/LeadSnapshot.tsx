import { cn } from '@nihasdesk/ui';
import { ArrowUpRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSession } from '../session/useSession';
import { useMembers } from '../team/api';
import { useLead } from './api';
import { followUpState, followUpText } from './when';

/**
 * The lead in the inbox's customer panel (Issue #157 PR 4): owner, next follow-up and tags, with a
 * link to the lead drawer, where they are changed.
 */
export function LeadSnapshot({ contactId }: { contactId: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: detail } = useLead(contactId);
  const { data: members = [] } = useMembers();
  const { data: session } = useSession();
  if (!detail) return null;

  const { lead } = detail;
  const owner = members.find((m) => m.userId === lead.ownerId);
  const ownerName = owner
    ? owner.userId === session?.user.id
      ? t('leads.you', { name: owner.name })
      : owner.name
    : t('leads.noOwner');
  const due = lead.followUpAt ? followUpState(lead.followUpAt) !== 'later' : false;

  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-y-1.5 text-xs">
        <dt className="text-muted-foreground">{t('leads.columns.owner')}</dt>
        <dd className={cn('truncate', !owner && 'text-muted-foreground')}>{ownerName}</dd>
        <dt className="text-muted-foreground">{t('leads.columns.followUp')}</dt>
        <dd
          className={cn(!lead.followUpAt && 'text-muted-foreground', due && 'font-semibold text-destructive')}
        >
          {lead.followUpAt ? followUpText(lead.followUpAt, language, t) : '—'}
          {lead.followUpNote && (
            <span className="block truncate font-normal text-muted-foreground">{lead.followUpNote}</span>
          )}
        </dd>
        {lead.tags.length > 0 && (
          <>
            <dt className="text-muted-foreground">{t('leads.columns.tags')}</dt>
            <dd className="flex flex-wrap gap-1">
              {lead.tags.map((tag) => (
                <span key={tag.id} className="rounded-md border bg-subtle px-1.5 text-xs font-medium">
                  {tag.name}
                </span>
              ))}
            </dd>
          </>
        )}
      </dl>
      <Link
        to={`/leads?${new URLSearchParams({ lead: lead.id })}`}
        className="inline-flex items-center gap-1 self-start text-xs font-semibold text-primary hover:underline"
      >
        {t('leads.openLead')}
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}
