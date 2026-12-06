import { Button, cn, Input, Label, Textarea } from '@nihasdesk/ui';
import { Clock } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetFollowUp, type LeadSummary } from './api';
import { fromLocalInput, quickTimes, toLocalInput, followUpState, followUpText } from './when';

const noteMax = 500;

/**
 * The lead's one follow-up (ADR 0034 §4b): quick times or a date and time, with a note. Clearing
 * removes both. Keyed by the saved value, so a save shows fresh fields.
 */
export function FollowUpEditor({
  lead,
  onError,
}: {
  lead: Pick<LeadSummary, 'id' | 'followUpAt' | 'followUpNote'>;
  onError: (error: unknown) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const timeId = useId();
  const noteId = useId();
  const [time, setTime] = useState(lead.followUpAt ? toLocalInput(new Date(lead.followUpAt)) : '');
  const [note, setNote] = useState(lead.followUpNote ?? '');
  const save = useSetFollowUp();
  const at = fromLocalInput(time);
  const due = lead.followUpAt ? followUpState(lead.followUpAt) !== 'later' : false;

  const submit = () => save.mutate({ id: lead.id, at, note: note.trim() || null }, { onError });
  const clear = () => save.mutate({ id: lead.id, at: null, note: null }, { onError });

  return (
    <div className="flex flex-col gap-2.5">
      <p
        className={cn(
          'flex items-center gap-2 text-sm font-semibold',
          !lead.followUpAt && 'font-normal text-muted-foreground',
          due && 'text-destructive',
        )}
      >
        <Clock className="size-4" strokeWidth={1.75} aria-hidden="true" />
        {lead.followUpAt ? followUpText(lead.followUpAt, language, t) : t('leads.drawer.noFollowUp')}
      </p>
      <div role="group" aria-label={t('leads.drawer.quickTimes')} className="flex flex-wrap gap-1.5">
        {quickTimes().map((quick) => {
          const value = toLocalInput(quick.at);
          return (
            <button
              key={quick.key}
              type="button"
              aria-pressed={time === value}
              onClick={() => setTime(value)}
              className={cn(
                'h-7 rounded-full border px-2.5 text-xs font-medium hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                time === value && 'border-primary/30 bg-selected text-primary hover:bg-selected',
              )}
            >
              {t(`leads.drawer.quick.${quick.key}`)}
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={timeId} className="text-xs font-normal text-secondary-foreground">
          {t('leads.drawer.dateTime')}
        </Label>
        <Input
          id={timeId}
          type="datetime-local"
          value={time}
          onChange={(event) => setTime(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={noteId} className="text-xs font-normal text-secondary-foreground">
          {t('leads.drawer.note')}
        </Label>
        <Textarea
          id={noteId}
          rows={2}
          maxLength={noteMax}
          placeholder={t('leads.drawer.notePlaceholder')}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        {lead.followUpAt && (
          <Button variant="ghost" size="sm" disabled={save.isPending} onClick={clear}>
            {t('leads.drawer.clear')}
          </Button>
        )}
        <Button size="sm" disabled={save.isPending || at === null} onClick={submit}>
          {t('leads.drawer.saveFollowUp')}
        </Button>
      </div>
    </div>
  );
}
