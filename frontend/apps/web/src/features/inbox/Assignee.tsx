import { DropdownMenuItem, DropdownMenuSeparator } from '@nihasdesk/ui';
import { Check, UserRoundX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { OwnerBadge } from '../leads/LeadMenus';
import { useSession } from '../session/useSession';
import { useMembers, type Member } from '../team/api';

/**
 * The team in a menu, the viewer first so "assign to me" is one step, then "Unassign" (Issue 179). A
 * tick marks the current assignee. The server checks every pick (ADR 0016), so the list is a guide only.
 */
export function AssigneeMenuItems({
  current,
  disabled,
  onPick,
}: {
  current: string | null;
  disabled?: boolean;
  onPick: (userId: string | null) => void;
}) {
  const { t } = useTranslation();
  const { data: members = [] } = useMembers();
  const { data: session } = useSession();
  const myId = session?.user.id;
  const sorted: Member[] = [
    ...members.filter((m) => m.userId === myId),
    ...members.filter((m) => m.userId !== myId),
  ];

  return (
    <>
      {sorted.map((member) => (
        <DropdownMenuItem
          key={member.userId}
          disabled={disabled}
          onSelect={() => member.userId !== current && onPick(member.userId)}
        >
          <OwnerBadge name={member.name} />
          <span className="flex-1 truncate">
            {member.userId === myId ? t('conversation.assignMe', { name: member.name }) : member.name}
          </span>
          {current === member.userId && <Check className="text-primary!" aria-label={t('leads.current')} />}
        </DropdownMenuItem>
      ))}
      {sorted.length > 0 && <DropdownMenuSeparator />}
      <DropdownMenuItem disabled={disabled || current === null} onSelect={() => onPick(null)}>
        <UserRoundX aria-hidden="true" />
        <span className="flex-1">{t('conversation.unassign')}</span>
      </DropdownMenuItem>
    </>
  );
}
