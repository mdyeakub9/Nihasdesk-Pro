import {
  Button,
  cn,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FieldError,
  Textarea,
} from '@nihasdesk/ui';
import { RotateCcw, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import { useTestChat, type TestMessage, type Trace } from './api';
import { WhyThisTestAnswer } from './TracePanel';

type Line =
  | { kind: 'customer'; text: string }
  // `trace`: "Why this answer" (PRD 4.8), under the reply or under the handoff / held-back notice.
  | { kind: 'ai'; text: string; disclosure?: boolean; trace?: Trace }
  | { kind: 'notice'; text: string; trace?: Trace };

/**
 * Try the AI before going live (PRD 4.8): type as a customer, see what the AI would answer with
 * the saved settings, the catalog and taught answers. Nothing is stored or sent to anyone.
 *
 * Opens in a dialog from "Test the AI" (design canvas "Settings → AI agent"). The conversation lives
 * here, outside the dialog's content, so closing and reopening the dialog keeps it until the page is
 * left; "Start over" clears it.
 */
export function TestChatDialog({
  open,
  onOpenChange,
  providerConfigured,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providerConfigured: boolean;
}) {
  const { t } = useTranslation();
  const test = useTestChat();
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const turns = lines.length + (test.isPending ? 1 : 0);

  // Keep the newest message in view, also when the dialog opens again.
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [turns, open]);

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = text.trim();
    if (!value || test.isPending) return;

    const next: Line[] = [...lines, { kind: 'customer', text: value }];
    setLines(next);
    setText('');
    // The disclosure is the shop's fixed text, not part of what the AI said.
    const history: TestMessage[] = next.flatMap((line): TestMessage[] =>
      line.kind === 'customer'
        ? [{ author: 'customer', text: line.text }]
        : line.kind === 'ai' && !line.disclosure
          ? [{ author: 'ai', text: line.text }]
          : [],
    );
    test.mutate(history, {
      onSuccess: (result) => {
        const added: Line[] = [];
        if (result.disclosure) added.push({ kind: 'ai', text: result.disclosure, disclosure: true });
        if (result.reply) added.push({ kind: 'ai', text: result.reply });
        if (result.failed) {
          added.push({
            kind: 'notice',
            text: t('aiTest.failed', {
              reason: t(`aiTest.failedReasons.${result.failed}`, {
                defaultValue: t('aiTest.failedReasons.other', { code: result.failed }),
              }),
            }),
          });
        } else if (result.handoff) {
          added.push({
            kind: 'notice',
            text:
              t('aiTest.handoff', {
                reason: t(`aiTest.reasons.${result.handoff}`, { defaultValue: result.handoff }),
              }) + (result.handoff === 'unknown_answer' ? ` ${t('aiTest.unknownHint')}` : ''),
          });
        }
        if (result.blocked) {
          added.push({
            kind: 'notice',
            text: t('aiTest.blocked', {
              reason: t(`aiTest.blockedReasons.${result.blocked}`, { defaultValue: result.blocked }),
            }),
          });
        }
        // Tools and sources are in the trace now, under the last line of this turn.
        const last = added.at(-1);
        if (last && last.kind !== 'customer' && !result.failed) last.trace = result.trace;
        setLines((current) => [...current, ...added]);
      },
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        onOpenAutoFocus={(event) => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          // Straight to the message box; without the AI it is off, so Radix picks the first button.
          if (!input.current || input.current.disabled) return;
          event.preventDefault();
          input.current.focus();
        }}
        onCloseAutoFocus={(event) => {
          // Radix only returns focus to a DialogTrigger; "Test the AI" is a plain button in the form.
          event.preventDefault();
          opener.current?.focus();
        }}
      >
        <DialogHeader icon={<Sparkles />} closeLabel={t('actions.close')}>
          <DialogTitle>{t('aiTest.title')}</DialogTitle>
          <DialogDescription>{t('aiTest.intro')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ol
            ref={list}
            aria-label={t('aiTest.messages')}
            aria-live="polite"
            className="flex h-90 flex-col gap-2 overflow-y-auto rounded-lg bg-subtle p-3"
          >
            {lines.map((line, index) => (
              <li
                key={index}
                className={cn(
                  'max-w-4/5 rounded-lg px-3 py-2 text-sm',
                  line.kind === 'customer' && 'self-end bg-selected text-selected-foreground',
                  line.kind === 'ai' && 'self-start border bg-surface',
                  line.kind === 'notice' &&
                    'self-center bg-transparent text-center text-xs text-muted-foreground',
                )}
              >
                {line.text}
                {line.kind !== 'customer' && line.trace && <WhyThisTestAnswer trace={line.trace} />}
              </li>
            ))}
            {test.isPending && (
              <li className="self-start text-xs text-muted-foreground">{t('aiTest.thinking')}</li>
            )}
          </ol>
          <form onSubmit={submit} className="flex flex-col gap-2">
            <Textarea
              ref={input}
              aria-label={t('aiTest.input')}
              placeholder={t('aiTest.placeholder')}
              rows={2}
              maxLength={1000}
              disabled={!providerConfigured}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <div className="flex items-center gap-2">
              {lines.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setLines([]);
                    test.reset();
                  }}
                >
                  <RotateCcw aria-hidden="true" />
                  {t('aiTest.reset')}
                </Button>
              )}
              <Button
                type="submit"
                size="sm"
                className="ml-auto"
                disabled={!providerConfigured || !text.trim() || test.isPending}
              >
                <Send aria-hidden="true" />
                {t('aiTest.send')}
              </Button>
            </div>
          </form>
          {!providerConfigured && (
            <p className="text-xs text-muted-foreground">{t('aiSettings.notConfigured')}</p>
          )}
          {test.error && <FieldError>{authErrorMessage(test.error, t)}</FieldError>}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
