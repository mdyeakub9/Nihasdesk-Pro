import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { apiDelete, apiGet, apiPost, apiPut } from '../../lib/api';
import { isErrorCode } from '../auth/errors';
import { inboxKeys } from '../inbox/api';
import { leadKeys } from './api';
import { leadDot, leadPill, type LeadStatus, type LostReason } from './status';

/*
 * Custom lead statuses (ADR 0037): a workspace's own statuses under the seven built-in groups. Every
 * member reads them and puts them on leads; Owner and Admin manage them (the API checks it again).
 */

/** Design-system colours only, never a free colour (ADR 0037 §2). */
export const customColors = ['brand', 'blue', 'green', 'amber', 'red', 'gray'] as const;
export type CustomColor = (typeof customColors)[number];

export type CustomStatus = {
  id: string;
  name: string;
  group: LeadStatus;
  color: CustomColor;
  position: number;
  /** How many leads have it now. */
  leads: number;
};

/** Names are unique in the workspace ignoring case, up to 30 characters; at most 30 statuses. */
export const customNameMaxLength = 30;
export const customMaxPerWorkspace = 30;

export const customPill: Record<CustomColor, string> = {
  brand: 'bg-selected text-selected-foreground',
  blue: 'bg-info text-info-foreground',
  green: 'bg-success text-success-foreground',
  amber: 'bg-warning text-warning-foreground',
  red: 'bg-destructive/10 text-destructive',
  gray: 'bg-subtle text-secondary-foreground',
};

export const customDot: Record<CustomColor, string> = {
  brand: 'bg-primary',
  blue: 'bg-info-foreground',
  green: 'bg-success-foreground',
  amber: 'bg-warning-foreground',
  red: 'bg-destructive',
  gray: 'bg-muted-foreground',
};

const customKeys = ['lead-statuses'] as const;

export function useCustomStatuses() {
  return useQuery({
    queryKey: customKeys,
    queryFn: () => apiGet<CustomStatus[]>('/api/v1/lead-statuses'),
  });
}

/** Changes refresh the statuses, the leads (names and counts) and the inbox. */
function useCustomMutation<TArgs, TResult>(mutationFn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: customKeys });
      void queryClient.invalidateQueries({ queryKey: leadKeys.all });
      void queryClient.invalidateQueries({ queryKey: inboxKeys.all });
    },
  });
}

export const useCreateCustomStatus = () =>
  useCustomMutation((input: { name: string; group: LeadStatus; color: CustomColor }) =>
    apiPost<CustomStatus>('/api/v1/lead-statuses', input),
  );

export const useUpdateCustomStatus = () =>
  useCustomMutation(({ id, ...input }: { id: string; name: string; color: CustomColor }) =>
    apiPut<CustomStatus>(`/api/v1/lead-statuses/${encodeURIComponent(id)}`, input),
  );

/** Every custom status ID, in the new order. */
export const useReorderCustomStatuses = () =>
  useCustomMutation((ids: string[]) => apiPut<CustomStatus[]>('/api/v1/lead-statuses/order', { ids }));

/** Its leads go back to their group. */
export const useDeleteCustomStatus = () =>
  useCustomMutation((id: string) => apiDelete(`/api/v1/lead-statuses/${encodeURIComponent(id)}`));

/** Owner and Admin manage them (docs/standards/permissions.md); the API checks the role again. */
export const canManageCustomStatuses = (role: string | undefined) => role === 'owner' || role === 'admin';

/** The custom statuses of one group, in the workspace's order. */
export const customOf = (statuses: CustomStatus[], group: LeadStatus) =>
  statuses.filter((s) => s.group === group).sort((a, b) => a.position - b.position);

/**
 * How a lead's status looks (owner decision, Issue 189 PR 2): the custom status's name and colour when it
 * has one, with the group for a tooltip; else the group, with the lost reason.
 */
export function statusLook(
  lead: { status: LeadStatus; lostReason: LostReason | null; customStatusId?: string | null },
  statuses: CustomStatus[],
  t: TFunction,
): { label: string; spoken: string; custom: boolean; pill: string; dot: string; group: string } {
  const group = t(`leads.statuses.${lead.status}`);
  const custom = lead.customStatusId ? statuses.find((s) => s.id === lead.customStatusId) : undefined;
  if (custom)
    return {
      label: custom.name,
      // Screen readers hear the group too; sighted users get it on hover.
      spoken: `${custom.name} (${group})`,
      custom: true,
      pill: customPill[custom.color],
      dot: customDot[custom.color],
      group,
    };
  const label =
    lead.status === 'lost' && lead.lostReason
      ? t('leads.lostWith', { reason: t(`leads.lostReasons.${lead.lostReason}`) })
      : group;
  return {
    label,
    spoken: label,
    custom: false,
    pill: leadPill[lead.status],
    dot: leadDot[lead.status],
    group,
  };
}

/** Problem codes of the custom status API in words; null for any other error. */
export function customStatusError(error: unknown, t: (key: string) => string) {
  if (isErrorCode(error, 'lead_status.exists')) return t('customStatuses.errors.exists');
  if (isErrorCode(error, 'lead_status.limit')) return t('customStatuses.errors.limit');
  if (isErrorCode(error, 'lead_status.group_mismatch')) return t('customStatuses.errors.groupMismatch');
  if (isErrorCode(error, 'lead_status.not_found')) return t('customStatuses.errors.notFound');
  return null;
}
