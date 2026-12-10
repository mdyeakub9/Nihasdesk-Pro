import { Badge, cn, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@nihasdesk/ui';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import { useLead, useSetLeadStatus } from './api';
import { customStatusError, statusLook, useCustomStatuses } from './customStatus';
import { StatusMenuItems } from './LeadMenus';
import { leadPill, type LeadStatus } from './status';

/**
 * The lead's status in the inbox's customer panel (Issue 189): a pill that opens the same choices as on
 * the Leads page, the workspace's own statuses included. A custom status shows its name; the group is in
 * the tooltip. Until the lead is loaded, the conversation's status shows without a menu.
 */
export function LeadStatusPicker({ contactId, fallback }: { contactId: string; fallback: LeadStatus }) {
  const { t } = useTranslation();
  const { data: detail } = useLead(contactId);
  const { data: customs = [] } = useCustomStatuses();
  const setStatus = useSetLeadStatus();
  const [error, setError] = useState<string | null>(null);

  if (!detail) {
    return (
      <Badge className={cn('rounded-full font-semibold', leadPill[fallback])}>
        {t(`leads.statuses.${fallback}`)}
      </Badge>
    );
  }

  const { lead } = detail;
  const look = statusLook(lead, customs, t);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t('leads.changeStatus', {
            name: lead.name || t('inbox.unknownCustomer'),
            status: look.spoken,
          })}
          {...(look.custom ? { title: look.group } : {})}
          className={cn(
            'inline-flex h-6 items-center gap-1 rounded-full pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            look.pill,
          )}
        >
          {look.label}
          <ChevronDown className="size-3" strokeWidth={2.25} aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-80 w-56 overflow-y-auto">
          <StatusMenuItems
            current={lead.status}
            currentCustom={lead.customStatusId}
            onPick={(change) => {
              setError(null);
              setStatus.mutate(
                { id: lead.id, ...change },
                {
                  onError: (failure) =>
                    setError(customStatusError(failure, t) ?? authErrorMessage(failure, t)),
                },
              );
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="basis-full text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  );
}
