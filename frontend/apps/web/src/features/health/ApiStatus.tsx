import { Button, cn } from '@nihasdesk/ui';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApiHealth } from './useApiHealth';

type ApiState = 'checking' | 'online' | 'offline';

function useApiState(): ApiState {
  const { isPending, isError } = useApiHealth();
  return isPending ? 'checking' : isError ? 'offline' : 'online';
}

/** API liveness for screen readers (ADR 0033); sighted people see `ApiStatusDot` on the avatar. */
export function ApiStatus() {
  const { t } = useTranslation();
  const state = useApiState();
  return (
    <span role="status" aria-live="polite" className="sr-only">
      {t(`apiStatus.${state}`)}
    </span>
  );
}

/** The small dot on the account avatar: green online, red offline, grey while checking. */
export function ApiStatusDot() {
  const { t } = useTranslation();
  const state = useApiState();
  return (
    <span
      aria-hidden="true"
      title={t(`apiStatus.${state}`)}
      className={cn(
        'size-2.5 rounded-full ring-2 ring-background',
        state === 'online' && 'bg-success-foreground',
        state === 'offline' && 'bg-destructive',
        state === 'checking' && 'bg-disabled-foreground',
      )}
    />
  );
}

/** Shown only while the API can't be reached; the check repeats every 30 seconds, Retry runs it now. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const { isError, refetch } = useApiHealth();
  if (!isError) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-warning px-4 py-2 text-sm text-warning-foreground">
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      <p className="flex-1">{t('apiStatus.offlineBanner')}</p>
      <Button size="sm" variant="outline" onClick={() => void refetch()}>
        {t('apiStatus.retry')}
      </Button>
    </div>
  );
}
