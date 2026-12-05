import { Badge, Button, FieldError, Label, Switch, Textarea } from '@nihasdesk/ui';
import { MessagesSquare } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authErrorMessage } from '../auth/errors';
import { SectionCard } from '../settings/SectionCard';
import { useAddAnswer, useTaughtAnswers, useUpdateAnswer, type TaughtAnswer } from './api';

function AnswerItem({ item, canEdit }: { item: TaughtAnswer; canEdit: boolean }) {
  const { t } = useTranslation();
  const update = useUpdateAnswer();
  const [editing, setEditing] = useState(false);
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer);
  const ids = { question: useId(), answer: useId(), active: useId() };

  return (
    <li className="flex flex-col gap-2 border-b px-4 py-3 last:border-b-0">
      {editing ? (
        <>
          <Label htmlFor={ids.question}>{t('aiSettings.answers.question')}</Label>
          <Textarea
            id={ids.question}
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Label htmlFor={ids.answer}>{t('aiSettings.answers.answer')}</Label>
          <Textarea id={ids.answer} rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!question.trim() || !answer.trim() || update.isPending}
              onClick={() =>
                update.mutate(
                  { id: item.id, question: question.trim(), answer: answer.trim(), active: item.active },
                  { onSuccess: () => setEditing(false) },
                )
              }
            >
              {t('aiSettings.save')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {t('team.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex items-start gap-2">
            <p className="flex-1 text-sm font-medium">{item.question}</p>
            <Badge tone={item.source === 'taught' ? 'info' : 'neutral'}>
              {t(`aiSettings.answers.sources.${item.source}`)}
            </Badge>
          </div>
          <p className="text-sm whitespace-pre-line text-secondary-foreground">{item.answer}</p>
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-3">
              <Switch
                id={ids.active}
                checked={item.active}
                disabled={update.isPending}
                onCheckedChange={(active) =>
                  update.mutate({ id: item.id, question: item.question, answer: item.answer, active })
                }
              />
              <Label htmlFor={ids.active}>{t('aiSettings.answers.active')}</Label>
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                {t('aiSettings.answers.edit')}
              </Button>
            </div>
          ) : (
            !item.active && <p className="text-xs text-muted-foreground">{t('aiSettings.answers.off')}</p>
          )}
        </>
      )}
      {update.error && <FieldError>{authErrorMessage(update.error, t)}</FieldError>}
    </li>
  );
}

/**
 * The shop's FAQ (ADR 0020): answers taught from questions the AI couldn't answer and answers
 * written by hand, in one list. Owner and Admin edit; the API checks it again.
 */
export function Answers({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation();
  const { data: answers = [] } = useTaughtAnswers();
  const add = useAddAnswer();
  const ids = { heading: useId(), question: useId(), answer: useId() };
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  return (
    <SectionCard
      id={ids.heading}
      icon={<MessagesSquare />}
      title={t('aiSettings.answers.title', { count: answers.length })}
      intro={t('aiSettings.answers.intro')}
    >
      {answers.length > 0 && (
        <ul aria-label={t('aiSettings.answers.list')} className="border-t">
          {answers.map((item) => (
            <AnswerItem key={item.id} item={item} canEdit={canEdit} />
          ))}
        </ul>
      )}
      {canEdit && (
        <div className="flex flex-col gap-2 border-t p-4">
          <h4 className="text-sm font-semibold">{t('aiSettings.answers.add')}</h4>
          <Label htmlFor={ids.question}>{t('aiSettings.answers.question')}</Label>
          <Textarea
            id={ids.question}
            rows={2}
            maxLength={1000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <Label htmlFor={ids.answer}>{t('aiSettings.answers.answer')}</Label>
          <Textarea
            id={ids.answer}
            rows={3}
            maxLength={4000}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <div>
            <Button
              size="sm"
              disabled={!question.trim() || !answer.trim() || add.isPending}
              onClick={() =>
                add.mutate(
                  { question: question.trim(), answer: answer.trim() },
                  {
                    onSuccess: () => {
                      setQuestion('');
                      setAnswer('');
                    },
                  },
                )
              }
            >
              {t('aiSettings.answers.save')}
            </Button>
          </div>
          {add.error && <FieldError>{authErrorMessage(add.error, t)}</FieldError>}
        </div>
      )}
    </SectionCard>
  );
}
