import { cn } from '@nihasdesk/ui';
import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../session/useSession';
import { useMembers } from '../team/api';
import { useLead } from './api';
import { LeadTags } from './LeadTags';
import { tagError } from './tagErrors';
import { followUpState, followUpText } from './when';

/**
 * The lead in the inbox's customer panel (Issue #157 PR 4): owner and next follow-up, with a link to
 * the lead drawer, where they are changed. Tags are put on and taken off right here (Issue 185).
 */
export function LeadSnapshot({ contactId }: { contactId: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: detail } = useLead(contactId);
  const { data: members = [] } = useMembers();
  const { data: session } = useSession();
  const [tagFailure, setTagFailure] = useState<string | null>(null);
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
        <dt className="pt-1 text-muted-foreground">{t('leads.columns.tags')}</dt>
        <dd>
          <LeadTags
            lead={lead}
            onError={(error) => setTagFailure(tagError(error, t) ?? authErrorMessage(error, t))}
          />
        </dd>
      </dl>
      {tagFailure && (
        <p role="alert" className="text-xs text-destructive">
          {tagFailure}
        </p>
      )}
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
