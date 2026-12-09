import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@nihasdesk/ui';
import { BotOff, Ellipsis, Link2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUpdateConversation } from './api';
import { useAssign } from './assign';
import { AssigneeMenuItems } from './Assignee';
import type { Conversation } from './types';

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * The conversation's ··· menu (design canvas "Dropdowns"): copy a link to it, turn the AI off or on
 * for this chat, and assign it to a team member (Issue 179). Turning the AI off hands the
 * conversation to the team, like the switch in the details; assigning leaves the AI as it is.
 */
export function ConversationMenu({ conversation }: { conversation: Conversation }) {
  const { t } = useTranslation();
  const update = useUpdateConversation(conversation.id);
  const assign = useAssign(conversation.id);
  const [copy, setCopy] = useState<CopyState>('idle');

  useEffect(() => {
    if (copy === 'idle') return;
    const timer = window.setTimeout(() => setCopy('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [copy]);

  const copyLink = () => {
    const link = new URL(`/inbox/${encodeURIComponent(conversation.id)}`, window.location.origin).href;
    // The clipboard needs a secure page and the user's permission; say so when it fails.
    (navigator.clipboard?.writeText(link) ?? Promise.reject(new Error('No clipboard'))).then(
      () => setCopy('copied'),
      () => setCopy('failed'),
    );
  };

  return (
    <>
      {/* Present from the start, so screen readers announce the change. */}
      <span role="status" className="text-xs text-muted-foreground empty:hidden">
        {copy === 'copied' && t('conversation.linkCopied')}
        {copy === 'failed' && t('conversation.linkCopyFailed')}
      </span>
      {assign.error && (
        <span role="alert" className="text-xs text-destructive">
          {assign.error}
        </span>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="icon" aria-label={t('conversation.more')}>
            <Ellipsis aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={copyLink}>
            <Link2 aria-hidden="true" />
            {t('conversation.copyLink')}
          </DropdownMenuItem>
          {conversation.aiEnabled ? (
            <DropdownMenuItem
              disabled={update.isPending}
              onSelect={() => update.mutate({ aiEnabled: false, responder: 'human' })}
            >
              <BotOff aria-hidden="true" />
              {t('conversation.aiOff')}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled={update.isPending} onSelect={() => update.mutate({ aiEnabled: true })}>
              <Sparkles aria-hidden="true" />
              {t('conversation.aiOn')}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t('conversation.assignTo')}</DropdownMenuLabel>
          <AssigneeMenuItems
            current={conversation.assigneeId}
            disabled={assign.pending}
            onPick={assign.pick}
          />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
