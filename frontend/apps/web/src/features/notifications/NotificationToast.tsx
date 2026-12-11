import { Button, cn } from '@nihasdesk/ui';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { doNotDisturbUntil, useMarkRead, useNotificationPages, usePreferences, useSnooze } from './api';
import { notificationTarget, typeLook, useNotificationText } from './notificationText';
import { useNotificationToastStore } from './toast';

const laterMinutes = 60;

/**
 * A customer needs a person right now (design canvas "Notifications bell"): a dark card at the bottom
 * right with the way in and "Later" (snooze for an hour). Not shown in do not disturb: the work still
 * collects on the Notifications page.
 */
export function NotificationToast() {
  const { t } = useTranslation();
  const latest = useNotificationToastStore((state) => state.latest);
  const dismiss = useNotificationToastStore((state) => state.dismiss);
  const { data: preferences } = usePreferences();
  // The bell's "All" list: the new notification is in its first page.
  const { data } = useNotificationPages({}, 20);
  const text = useNotificationText();
  const markRead = useMarkRead();
  const snooze = useSnooze();
  const quiet = doNotDisturbUntil(preferences) !== null;

  useEffect(() => {
    if (latest && quiet) dismiss();
  }, [latest, quiet, dismiss]);

  const notification = latest ? data?.pages[0]?.items.find((n) => n.id === latest.id) : undefined;
  const shown = latest && !quiet && notification && !notification.resolvedAt ? notification : undefined;
  const words = shown ? text(shown) : undefined;
  const Icon = shown ? typeLook[shown.type].icon : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 w-90 max-w-[calc(100vw-2rem)]"
    >
      {shown && words && Icon && (
        <div className="flex items-start gap-3 rounded-xl bg-foreground p-3.5 text-background shadow-popover">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              typeLook[shown.type].pill,
            )}
          >
            <Icon className="size-4" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="font-bold">{words.title}</span>
            <span className="truncate text-xs opacity-80">{words.detail}</span>
            <div className="mt-2 flex gap-2">
              <Button
                asChild
                size="sm"
                variant="outline"
                className="border-transparent bg-background text-foreground hover:bg-background/90"
              >
                <Link
                  to={notificationTarget(shown)}
                  onClick={() => {
                    markRead.mutate({ ids: [shown.id] });
                    dismiss();
                  }}
                >
                  {t(shown.type === 'orderRequest' ? 'notifications.reviewOrder' : 'notifications.openChat')}
                </Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="border border-background/25 text-background hover:bg-background/10 hover:text-background"
                onClick={() => {
                  snooze.mutate({
                    id: shown.id,
                    until: new Date(Date.now() + laterMinutes * 60_000).toISOString(),
                  });
                  dismiss();
                }}
              >
                {t('notifications.later')}
              </Button>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('notifications.close')}
            onClick={dismiss}
            className="flex size-7 shrink-0 items-center justify-center rounded-md opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
