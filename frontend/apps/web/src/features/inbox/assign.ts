import { useTranslation } from 'react-i18next';
import { useMembers } from '../team/api';
import { useAssignConversation } from './api';

/** The assignee's name, or null when nobody is assigned (or the member left the team). */
export function useAssigneeName(assigneeId: string | null) {
  const { data: members = [] } = useMembers();
  return assigneeId ? (members.find((m) => m.userId === assigneeId)?.name ?? null) : null;
}

/** Assigns or unassigns, and says so when the server refuses (for example a member who just left). */
export function useAssign(conversationId: string) {
  const { t } = useTranslation();
  const assign = useAssignConversation(conversationId);
  return {
    pick: (userId: string | null) => assign.mutate(userId),
    pending: assign.isPending,
    error: assign.isError ? t('conversation.assignFailed') : null,
  };
}
