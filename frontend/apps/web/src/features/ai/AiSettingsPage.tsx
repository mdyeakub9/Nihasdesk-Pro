import { Badge, Button, FieldError, Input, Label, NativeSelect, Switch, Textarea } from '@nihasdesk/ui';
import { Download, MessageCircleQuestion, Sparkles, ThumbsDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../session/useSession';
import {
  useAiSettings,
  useDismissQuestion,
  useFeedbackExport,
  useSaveAiSettings,
  useTeach,
  useUnansweredQuestions,
  type AiSettings,
  type AiTone,
  type UnansweredQuestion,
} from './api';
import { TestChatDialog } from './TestChat';

const canManage = (role: string | undefined) => role === 'owner' || role === 'admin';
const linkClass = 'font-semibold text-primary hover:underline';

/**
 * How the AI works (design canvas "Settings → AI agent"): one card, the on/off switch as its first
 * row, then tone, guidance and the first message, with Save and "Test the AI".
 */
function SettingsForm({ settings, onTest }: { settings: AiSettings; onTest: () => void }) {
  const { t } = useTranslation();
  const save = useSaveAiSettings();
  const id = useId();
  const ids = {
    enabled: `${id}-enabled`,
    enabledHint: `${id}-enabled-hint`,
    tone: `${id}-tone`,
    instructions: `${id}-instructions`,
    instructionsHint: `${id}-instructions-hint`,
    disclosure: `${id}-disclosure`,
    disclosureHint: `${id}-disclosure-hint`,
  };
  const [enabled, setEnabled] = useState(settings.enabled);
  const [tone, setTone] = useState<AiTone>(settings.tone);
  const [instructions, setInstructions] = useState(settings.instructions ?? '');
  const [disclosure, setDisclosure] = useState(settings.disclosure ?? '');

  return (
    <form
      noValidate
      className="flex flex-col rounded-lg border bg-surface"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate({
          enabled,
          tone,
          instructions: instructions.trim() || null,
          disclosure: disclosure.trim() || null,
        });
      }}
    >
      {!settings.providerConfigured && (
        <p role="note" className="m-4 mb-0 rounded-md bg-warning px-3 py-2 text-sm text-warning-foreground">
          {t('aiSettings.notConfigured')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b p-4">
        <div className="flex min-w-60 flex-1 flex-col gap-0.5">
          <Label htmlFor={ids.enabled} className="font-semibold">
            {t('aiSettings.enabled')}
          </Label>
          <span id={ids.enabledHint} className="text-xs text-secondary-foreground">
            {t('aiSettings.enabledHint')}
          </span>
        </div>
        <Switch
          id={ids.enabled}
          aria-describedby={ids.enabledHint}
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      </div>
      <div className="flex flex-col gap-3.5 p-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.tone}>{t('aiSettings.tone')}</Label>
          <NativeSelect
            id={ids.tone}
            className="md:w-80"
            value={tone}
            onChange={(e) => setTone(e.target.value as AiTone)}
          >
            <option value="friendly">{t('aiSettings.tones.friendly')}</option>
            <option value="formal">{t('aiSettings.tones.formal')}</option>
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.instructions}>{t('aiSettings.instructions')}</Label>
          <Textarea
            id={ids.instructions}
            aria-describedby={ids.instructionsHint}
            rows={3}
            maxLength={2000}
            placeholder={t('aiSettings.instructionsPlaceholder')}
            className="resize-y"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
          <p id={ids.instructionsHint} className="text-xs text-secondary-foreground">
            {t('aiSettings.instructionsHint')}
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={ids.disclosure}>{t('aiSettings.disclosure')}</Label>
          <Input
            id={ids.disclosure}
            aria-describedby={ids.disclosureHint}
            maxLength={300}
            placeholder={settings.defaultDisclosure}
            value={disclosure}
            onChange={(e) => setDisclosure(e.target.value)}
          />
          <p id={ids.disclosureHint} className="text-xs text-secondary-foreground">
            {t('aiSettings.disclosureHint')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={save.isPending}>
            {t('aiSettings.save')}
          </Button>
          <Button type="button" variant="outline" onClick={onTest}>
            <Sparkles aria-hidden="true" />
            {t('aiTest.open')}
          </Button>
          {save.isSuccess && (
            <span role="status" className="text-sm text-success-foreground">
              {t('aiSettings.saved')}
            </span>
          )}
        </div>
        {save.error && <FieldError>{authErrorMessage(save.error, t)}</FieldError>}
      </div>
    </form>
  );
}

/** A bordered card with an icon, an h3 heading, an optional count and one line on what it is for. */
function SectionCard({
  id,
  icon,
  title,
  count,
  intro,
  children,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  count?: number;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col rounded-lg border bg-surface">
      <div className="flex flex-col gap-0.5 p-4">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="text-secondary-foreground [&_svg]:size-4">
            {icon}
          </span>
          <h3 id={id} className="text-sm font-semibold">
            {title}
          </h3>
          {count !== undefined && count > 0 && <Badge tone="warning">{count}</Badge>}
        </div>
        <p className="text-xs text-secondary-foreground">{intro}</p>
      </div>
      {children}
    </section>
  );
}

function QuestionItem({ question }: { question: UnansweredQuestion }) {
  const { t } = useTranslation();
  const teach = useTeach();
  const dismiss = useDismissQuestion();
  const answerId = useId();
  const [answer, setAnswer] = useState('');

  return (
    <li className="flex flex-col gap-2 border-t p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-semibold">“{question.question}”</p>
        <Link to={`/inbox/${question.conversationId}`} className={`text-xs ${linkClass}`}>
          {t('aiSettings.questions.open')}
        </Link>
      </div>
      <Label htmlFor={answerId} className="sr-only">
        {t('aiSettings.questions.answerLabel')}
      </Label>
      <Textarea
        id={answerId}
        rows={2}
        maxLength={4000}
        placeholder={t('aiSettings.questions.answerLabel')}
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={!answer.trim() || teach.isPending}
          onClick={() => teach.mutate({ id: question.id, answer: answer.trim() })}
        >
          {t('aiSettings.questions.teach')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={dismiss.isPending}
          onClick={() => dismiss.mutate(question.id)}
        >
          {t('aiSettings.questions.dismiss')}
        </Button>
      </div>
      {(teach.error ?? dismiss.error) && (
        <FieldError>{authErrorMessage(teach.error ?? dismiss.error, t)}</FieldError>
      )}
    </li>
  );
}

function Questions() {
  const { t } = useTranslation();
  const { data: questions = [], isPending } = useUnansweredQuestions();

  return (
    <SectionCard
      id="questions-heading"
      icon={<MessageCircleQuestion />}
      title={t('aiSettings.questions.title')}
      count={questions.length}
      intro={t('aiSettings.questions.intro')}
    >
      {!isPending && questions.length === 0 ? (
        <p className="border-t px-4 py-6 text-center text-sm text-secondary-foreground">
          {t('aiSettings.questions.empty')}
        </p>
      ) : (
        <ul aria-busy={isPending} aria-label={t('aiSettings.questions.title')}>
          {questions.map((question) => (
            <QuestionItem key={question.id} question={question} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

/** Saves the export as a file in the browser; nothing leaves the dashboard otherwise. */
function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** 👎 replies as eval cases (PRD 4.8): the owner removes personal data before using them. */
function FeedbackExport() {
  const { t } = useTranslation();
  const exporter = useFeedbackExport();

  return (
    <SectionCard
      id="feedback-heading"
      icon={<ThumbsDown />}
      title={t('aiSettings.feedback.title')}
      intro={t('aiSettings.feedback.intro')}
    >
      <div className="flex flex-wrap items-center gap-3 border-t p-4">
        <Button
          size="sm"
          variant="outline"
          disabled={exporter.isPending}
          onClick={() =>
            exporter.mutate(undefined, {
              onSuccess: (data) => {
                if (data.cases.length > 0) download('nihasdesk-ai-feedback.json', data);
              },
            })
          }
        >
          <Download aria-hidden="true" />
          {t('aiSettings.feedback.download')}
        </Button>
        {exporter.data && (
          <p role="status" className="text-sm text-secondary-foreground">
            {exporter.data.cases.length > 0
              ? t('aiSettings.feedback.downloaded', { count: exporter.data.cases.length })
              : t('aiSettings.feedback.none')}
          </p>
        )}
        {exporter.error && <FieldError>{authErrorMessage(exporter.error, t)}</FieldError>}
      </div>
    </SectionCard>
  );
}

/**
 * Settings → AI agent (PRD 4.8, ADR 0019; design canvas "Settings → AI agent"): how the AI works,
 * a test chat in a dialog, and what it couldn't answer. What it knows (policies, shipping, FAQ) is
 * under Settings → Shop knowledge (ADR 0020). The page's title and intro are in the settings header.
 */
export function AiSettingsPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const { data: settings } = useAiSettings();
  const [testing, setTesting] = useState(false);

  if (!canManage(session?.role)) {
    return (
      <p role="note" className="text-sm text-secondary-foreground">
        {t('aiSettings.ownersOnly')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {settings && (
        <SettingsForm
          key={String(settings.enabled) + settings.tone}
          settings={settings}
          onTest={() => setTesting(true)}
        />
      )}
      <TestChatDialog
        open={testing}
        onOpenChange={setTesting}
        providerConfigured={settings?.providerConfigured ?? false}
      />
      <Questions />
      <FeedbackExport />
      <p className="text-sm text-secondary-foreground">
        {t('aiSettings.knowledgeHint')}{' '}
        <Link to="/settings/knowledge" className={linkClass}>
          {t('aiSettings.knowledgeLink')}
        </Link>
      </p>
    </div>
  );
}
