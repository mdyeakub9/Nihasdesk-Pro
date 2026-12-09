import { Button, cn, initials } from '@nihasdesk/ui';
import { AlertCircle, ArrowRightLeft, CheckCheck, Clock, Lock, ShoppingBag, Sparkles } from 'lucide-react';
import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay, formatPrice, formatTime, isSameDay } from '../../lib/format';
import { useAiReplies, type RatedReply } from '../ai/api';
import { AiReplyTools } from '../ai/TracePanel';
import { useOlderMessages } from './api';
import { MessageMedia } from './MessageMedia';
import type { Conversation, Message, ProductCard } from './types';

function ProductMessage({ product }: { product: ProductCard }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  // As it was sent: catalog name and price at that moment (ADR 0024).
  const details = [
    product.variant,
    formatPrice(product.price.amount, product.price.currency, language),
    product.sku ? `${t('message.sku')} ${product.sku}` : null,
  ].filter(Boolean);
  return (
    <div
      role="group"
      aria-label={t('message.productCard', { name: product.name })}
      className="flex w-full max-w-90 flex-col gap-1 rounded-xl border bg-surface p-3"
    >
      <div className="flex items-center gap-2">
        <ShoppingBag className="size-4 text-secondary-foreground" aria-hidden="true" />
        <span className="flex-1 text-sm font-medium">{product.name}</span>
      </div>
      <p className="text-sm text-secondary-foreground">{details.join(' · ')}</p>
    </div>
  );
}

/** Bubble corners point at the sender: a tighter corner on the avatar's side. */
const bubble =
  'whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-relaxed text-foreground';

function DeliveryStatus({ delivery }: { delivery: NonNullable<Message['delivery']> }) {
  const { t } = useTranslation();
  return (
    <>
      <span aria-hidden="true">·</span>
      <span className={cn(delivery === 'failed' && 'font-medium text-destructive')}>
        {t(`message.delivery.${delivery}`)}
      </span>
      {delivery === 'failed' ? (
        <AlertCircle className="size-3.5 text-destructive" aria-hidden="true" />
      ) : delivery === 'pending' ? (
        <Clock className="size-3.5" aria-hidden="true" />
      ) : (
        <CheckCheck className="size-3.5" aria-hidden="true" />
      )}
    </>
  );
}

/**
 * One message in one of three voices (design canvas "Inbox"), told apart by avatar, label, badge
 * and bubble, never by colour alone: the customer on the left in grey; the AI agent on the right with
 * a sparkle, an "AI agent" badge and a white bubble with a brand border; a team member on the right
 * with initials, a "Team" badge and a brand-tinted bubble.
 */
function MessageItem({
  message,
  contactName,
  conversationId,
  aiReply,
}: {
  message: Message;
  contactName: string;
  conversationId: string;
  /** Set for AI answers that have a trace: 👍/👎 and "Why this answer" (PRD 4.8). */
  aiReply?: RatedReply | undefined;
}) {
  const { t, i18n } = useTranslation();
  const time = formatTime(message.sentAt, i18n.resolvedLanguage ?? 'en');

  if (message.author === 'customer') {
    return (
      <li className="flex max-w-3/4 items-end gap-2 self-start">
        <ContactAvatar name={contactName} size="xs" />
        <div className="flex min-w-0 flex-col items-start gap-1">
          {message.attachments && (
            <div className="rounded-2xl rounded-bl-sm border bg-surface p-1.5">
              <MessageMedia attachments={message.attachments} />
            </div>
          )}
          {/* A media-only message has no text (ADR 0031); old rows still read "[attachment]". */}
          {message.text && <p className={cn(bubble, 'rounded-bl-sm border bg-surface')}>{message.text}</p>}
          <time dateTime={message.sentAt} className="text-2xs text-muted-foreground">
            {time}
          </time>
        </div>
      </li>
    );
  }

  const fromAi = message.author === 'ai';
  const sender = fromAi ? t('message.aiName') : (message.authorName ?? t('message.team'));

  if (message.internal) {
    // The AI's note to the team (e.g. why it handed over), as an event line: team-only, never sent
    // to the customer. Team notes are not shown here; they live in the details' Team notes (ADR 0021).
    return (
      <li className="flex justify-center py-1">
        <div
          role="note"
          aria-label={t('message.internalNote')}
          className="flex max-w-125 flex-col items-center gap-0.5 rounded-xl border bg-surface px-3 py-1.5 text-center"
        >
          <p className="flex items-start gap-1.5 text-xs whitespace-pre-wrap break-words text-secondary-foreground">
            <ArrowRightLeft className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>{message.text}</span>
          </p>
          <p className="flex items-center gap-1 text-2xs text-muted-foreground">
            <Lock className="size-3" aria-hidden="true" />
            {t('message.teamOnly')} · {sender} · <time dateTime={message.sentAt}>{time}</time>
          </p>
        </div>
      </li>
    );
  }

  const tail = fromAi
    ? 'rounded-br-sm border border-brand-soft-border bg-surface'
    : 'rounded-br-sm bg-selected';

  return (
    <li className="flex max-w-3/4 flex-row-reverse items-end gap-2 self-end">
      {fromAi ? (
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brand-soft-border bg-selected text-primary"
        >
          <Sparkles className="size-3.5" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-2xs font-bold text-background"
        >
          {initials(sender)}
        </span>
      )}
      <div className="flex min-w-0 flex-col items-end gap-1">
        <p className="flex items-center gap-1.5 text-xs">
          <span className="font-semibold">{sender}</span>
          <span
            className={cn(
              'rounded-full px-1.5 text-2xs font-bold tracking-wide uppercase',
              fromAi ? 'bg-selected text-selected-foreground' : 'bg-foreground text-background',
            )}
          >
            {t(fromAi ? 'message.aiBadge' : 'message.teamBadge')}
          </span>
        </p>
        {message.product && <ProductMessage product={message.product} />}
        {/* A photo the team sent from the + menu (ADR 0031 §6). */}
        {message.attachments && (
          <div className={cn('rounded-2xl p-1.5', tail)}>
            <MessageMedia attachments={message.attachments} />
          </div>
        )}
        {!message.product && message.text && <p className={cn(bubble, tail)}>{message.text}</p>}
        <p className="flex flex-wrap items-center justify-end gap-1 text-2xs text-muted-foreground">
          <time dateTime={message.sentAt}>{time}</time>
          {fromAi && (
            <>
              <span aria-hidden="true">·</span>
              {t('message.answeredAutomatically')}
            </>
          )}
          {message.delivery && <DeliveryStatus delivery={message.delivery} />}
        </p>
        {aiReply && (
          <AiReplyTools conversationId={conversationId} messageId={message.id} rating={aiReply.rating} />
        )}
      </div>
    </li>
  );
}

export function MessageList({ conversation }: { conversation: Conversation }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const endRef = useRef<HTMLLIElement>(null);
  const today = new Date().toISOString();
  const older = useOlderMessages(conversation.id);
  const aiReplies = useAiReplies(conversation.id);
  const rated = new Map(aiReplies.data?.map((reply) => [reply.messageId, reply]));
  // Team notes live in the side panel's Notes section only (ADR 0021); the AI's handoff notes stay.
  const messages = conversation.messages.filter((m) => !(m.internal && m.author === 'agent'));
  const lastId = messages.at(-1)?.id;

  // Follow new messages at the bottom; loading older ones above doesn't jump.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [lastId]);

  // The doodles sit on this wrapper, which doesn't scroll, so they stay still behind the messages.
  return (
    <div className="chat-doodles flex min-h-0 flex-1 flex-col bg-subtle/40">
      <ol
        aria-label={t('message.history')}
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-5 py-4.5"
      >
        {conversation.olderCursor && (
          <li className="flex justify-center">
            <Button
              size="sm"
              variant="ghost"
              disabled={older.isPending}
              onClick={() => conversation.olderCursor && older.mutate(conversation.olderCursor)}
            >
              {t('message.loadOlder')}
            </Button>
          </li>
        )}
        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const newDay = !previous || !isSameDay(previous.sentAt, message.sentAt);
          return (
            <Fragment key={message.id}>
              {newDay && (
                <li className="my-1 self-center rounded-full border bg-surface px-2.5 py-0.5 text-2xs text-secondary-foreground">
                  {isSameDay(message.sentAt, today)
                    ? t('message.today', { date: formatDay(message.sentAt, language) })
                    : formatDay(message.sentAt, language)}
                </li>
              )}
              <MessageItem
                message={message}
                contactName={conversation.contactName}
                conversationId={conversation.id}
                aiReply={rated.get(message.id)}
              />
            </Fragment>
          );
        })}
        <li ref={endRef} aria-hidden="true" />
      </ol>
    </div>
  );
}
