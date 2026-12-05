import { Button, cn } from '@nihasdesk/ui';
import {
  ArrowLeft,
  Check,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { useUiStore } from '../../stores/ui-store';
import { useConversation, useUpdateConversation } from './api';
import { Composer } from './Composer';
import { ConversationMenu } from './ConversationMenu';
import { SidePanel } from './SidePanel';
import { MessageList } from './MessageList';

export function ConversationView({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data: conversation, isPending } = useConversation(id);
  const update = useUpdateConversation(id);
  const detailsId = useId();
  const detailsOpen = useUiStore((state) => state.detailsOpen);
  const toggleDetails = useUiStore((state) => state.toggleDetails);

  if (isPending) {
    return <div className="flex-1 rounded-xl border bg-surface shadow-sm" aria-busy="true" />;
  }

  if (!conversation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center rounded-xl border bg-surface shadow-sm">
        <h2 className="text-base font-semibold">{t('conversation.notFound')}</h2>
        <Button asChild variant="outline" size="sm">
          <Link to="/inbox">{t('conversation.backToInbox')}</Link>
        </Button>
      </div>
    );
  }

  const done = conversation.status === 'done';
  const aiAnswering = conversation.responder === 'ai';

  return (
    // One card (design canvas "Inbox"): the header across the top, then the chat and its details.
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-surface shadow-sm">
      <header className="flex min-h-15 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5">
        <Button asChild variant="ghost" size="icon" className="lg:hidden">
          <Link to="/inbox" aria-label={t('conversation.backToInbox')}>
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
        <ContactAvatar name={conversation.contactName} size="sm" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-base font-bold tracking-tight">{conversation.contactName}</h2>
          <p className="flex items-center gap-1.5 text-xs text-secondary-foreground">
            <ChannelIcon channel={conversation.channel} size={14} />
            <span className="truncate">
              {t(`channels.${conversation.channel}`)} ·{' '}
              {t(aiAnswering ? 'conversation.aiAnswering' : 'conversation.teamAnswering')}
              {conversation.handoffCount > 0 && (
                <> · {t('conversation.handoffs', { count: conversation.handoffCount })}</>
              )}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {aiAnswering ? (
            <Button
              size="sm"
              variant="outline"
              disabled={update.isPending}
              onClick={() => update.mutate({ responder: 'human' })}
            >
              <UserCheck aria-hidden="true" />
              {t('conversation.takeOver')}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={update.isPending || !conversation.aiEnabled}
              title={conversation.aiEnabled ? undefined : t('conversation.aiOffHint')}
              onClick={() => update.mutate({ responder: 'ai' })}
            >
              <Sparkles aria-hidden="true" />
              {t('conversation.returnToAi')}
            </Button>
          )}
          <Button
            size="sm"
            variant={done ? 'outline' : 'default'}
            disabled={update.isPending}
            onClick={() => update.mutate({ status: done ? 'open' : 'done' })}
          >
            {done ? <RotateCcw aria-hidden="true" /> : <Check aria-hidden="true" />}
            {t(done ? 'conversation.reopen' : 'conversation.done')}
          </Button>
          {/* From 1536px the details are always shown, so the button is only for narrower screens. */}
          <Button
            variant="outline"
            size="icon"
            className="2xl:hidden"
            aria-label={t('conversation.details')}
            title={t('conversation.details')}
            aria-controls={detailsId}
            aria-expanded={detailsOpen}
            onClick={toggleDetails}
          >
            {detailsOpen ? <PanelRightClose aria-hidden="true" /> : <PanelRightOpen aria-hidden="true" />}
          </Button>
          <ConversationMenu conversation={conversation} />
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <MessageList conversation={conversation} />
          <Composer conversation={conversation} />
        </div>
        {/* Narrower than 1536px the details open over the chat, so the chat keeps its width. */}
        <aside
          id={detailsId}
          aria-label={t('customer.title')}
          className={cn(
            'absolute inset-y-0 right-0 z-10 w-80 max-w-full flex-col overflow-y-auto border-l bg-surface shadow-popover 2xl:static 2xl:flex 2xl:shrink-0 2xl:shadow-none',
            detailsOpen ? 'flex' : 'hidden',
          )}
        >
          <SidePanel key={conversation.id} conversation={conversation} />
        </aside>
      </div>
    </div>
  );
}
