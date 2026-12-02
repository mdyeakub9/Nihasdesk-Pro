import { Button, cn } from '@nihasdesk/ui';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApiHealth } from './useApiHealth';

/**
 * API liveness in the rail's foot (ADR 0033): a small dot, with its state as text for screen readers
 * and as a tooltip. When the API is down, `OfflineBanner` also says so over the page.
 */
export function ApiStatus() {
  const { t } = useTranslation();
  const { isPending, isError } = useApiHealth();
  const state = isPending ? 'checking' : isError ? 'offline' : 'online';

  return (
    <span
      role="status"
      aria-live="polite"
      title={t(`apiStatus.${state}`)}
      className="flex size-8 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-2 rounded-full',
          state === 'online' && 'bg-success-foreground',
          state === 'offline' && 'bg-destructive',
          state === 'checking' && 'bg-disabled-foreground',
        )}
      />
      <span className="sr-only">{t(`apiStatus.${state}`)}</span>
    </span>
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
