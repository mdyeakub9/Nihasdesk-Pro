import { Button, cn, FieldError } from '@nihasdesk/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../session/useSession';
import {
  isFacebookLoginUrl,
  useChannelConnections,
  useDisconnectChannel,
  useStartMetaConnect,
  type ChannelConnection,
} from './api';
import { leaveTo } from './navigate';

/** Owner and Admin manage channels (docs/standards/permissions.md); the API checks it again. */
const canManage = (role: string | undefined) => role === 'owner' || role === 'admin';

const callbackErrors = ['invalid_state', 'cancelled', 'meta_failed'] as const;

function formatDate(iso: string, language: string) {
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso),
  );
}

/** What Facebook Login came back with (`?connected=…&elsewhere=…` or `?error=…`). */
function ConnectResult() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const error = params.get('error');
  const connected = Number(params.get('connected') ?? Number.NaN);
  const elsewhere = Number(params.get('elsewhere') ?? 0);

  let message: string | null = null;
  let failed = false;
  if (error) {
    failed = true;
    const known = callbackErrors.find((code) => code === error);
    message = t(`channelSettings.result.${known ?? 'meta_failed'}`);
  } else if (Number.isInteger(connected)) {
    failed = connected === 0;
    message = [
      connected > 0 ? t('channelSettings.result.connected', { count: connected }) : null,
      elsewhere > 0 ? t('channelSettings.result.elsewhere', { count: elsewhere }) : null,
      connected === 0 && elsewhere === 0 ? t('channelSettings.result.none') : null,
    ]
      .filter(Boolean)
      .join(' ');
  }

  if (!message) return null;

  return (
    <div
      role="status"
      aria-label={t('channelSettings.resultLabel')}
      className={cn(
        'flex items-start gap-3 rounded-lg border px-4 py-3 text-sm',
        failed ? 'bg-warning text-warning-foreground' : 'bg-success text-success-foreground',
      )}
    >
      <p className="flex-1">{message}</p>
      <Button size="sm" variant="ghost" onClick={() => setParams({}, { replace: true })}>
        {t('channelSettings.dismiss')}
      </Button>
    </div>
  );
}

/**
 * One channel (design canvas "Settings"): a bordered card with the logo, the name and one line,
 * and its state or action on the right. `children` goes under the row.
 */
function ChannelCard({
  channel,
  detail,
  aside,
  children,
}: {
  channel: 'messenger' | 'instagram' | 'whatsapp';
  detail: string;
  aside: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const headingId = `channel-${channel}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3.5 rounded-lg border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3.5">
        <ChannelIcon channel={channel} size={32} />
        <div className="flex min-w-48 flex-1 flex-col">
          <h3 id={headingId} className="text-sm font-bold">
            {t(`channelSettings.names.${channel}`)}
          </h3>
          <p className="text-xs text-secondary-foreground">{detail}</p>
        </div>
        <div className="flex items-center gap-2">{aside}</div>
      </div>
      {children}
    </section>
  );
}

function ConnectionRow({ connection }: { connection: ChannelConnection }) {
  const { t, i18n } = useTranslation();
  const disconnect = useDisconnectChannel();
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex flex-wrap items-center gap-3 border-b px-3.5 py-2.5 last:border-b-0">
      <div className="flex min-w-40 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{connection.name}</span>
        <span className="text-xs text-muted-foreground">
          {t('channelSettings.connectedOn', {
            date: formatDate(connection.connectedAt, i18n.resolvedLanguage ?? 'en'),
          })}
        </span>
      </div>
      {confirming ? (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="destructive"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate(connection.id)}
          >
            {t('channelSettings.disconnectConfirm')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            {t('team.cancel')}
          </Button>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          aria-label={t('channelSettings.disconnectPage', { name: connection.name })}
          onClick={() => setConfirming(true)}
        >
          {t('channelSettings.disconnect')}
        </Button>
      )}
      {confirming && (
        <p className="w-full text-xs text-muted-foreground">{t('channelSettings.disconnectHint')}</p>
      )}
      {disconnect.error && (
        <FieldError className="w-full">{authErrorMessage(disconnect.error, t)}</FieldError>
      )}
    </li>
  );
}

function MessengerCard() {
  const { t } = useTranslation();
  const { data: connections = [], isPending } = useChannelConnections(true);
  const start = useStartMetaConnect();
  const [badUrl, setBadUrl] = useState(false);
  const connected = connections.length > 0;

  const connect = () => {
    setBadUrl(false);
    start.mutate(undefined, {
      onSuccess: ({ url }) => (isFacebookLoginUrl(url) ? leaveTo(url) : setBadUrl(true)),
    });
  };

  return (
    <ChannelCard
      channel="messenger"
      detail={t('channelSettings.messenger.intro')}
      aside={
        connected ? (
          <span className="rounded-full bg-success px-2 py-0.5 text-xs font-semibold text-success-foreground">
            {t('channelSettings.connected')}
          </span>
        ) : (
          <Button disabled={isPending || start.isPending} onClick={connect}>
            {t('channelSettings.messenger.connect')}
          </Button>
        )
      }
    >
      {connected && (
        <ul aria-label={t('channelSettings.connectedPages')} className="rounded-lg border">
          {connections.map((connection) => (
            <ConnectionRow key={connection.id} connection={connection} />
          ))}
        </ul>
      )}
      <div className="flex flex-col items-start gap-2">
        {connected && (
          <Button size="sm" variant="outline" disabled={start.isPending} onClick={connect}>
            {t('channelSettings.messenger.connectAnother')}
          </Button>
        )}
        <p className="text-xs text-muted-foreground">{t('channelSettings.messenger.hint')}</p>
        {start.error && <FieldError>{authErrorMessage(start.error, t)}</FieldError>}
        {badUrl && <FieldError>{t('authErrors.generic')}</FieldError>}
      </div>
    </ChannelCard>
  );
}

function ComingSoonCard({ channel }: { channel: 'instagram' | 'whatsapp' }) {
  const { t } = useTranslation();
  return (
    <ChannelCard
      channel={channel}
      detail={t(`channelSettings.soon.${channel}`)}
      aside={
        <span className="rounded-full bg-subtle px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
          {t('channelSettings.comingSoon')}
        </span>
      }
    />
  );
}

/** Settings → Channels (ADR 0017): connect Facebook Pages; Instagram and WhatsApp follow. */
export function ChannelsPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();

  if (!canManage(session?.role)) {
    return (
      <p role="note" className="text-sm text-secondary-foreground">
        {t('channelSettings.ownersOnly')}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ConnectResult />
      <MessengerCard />
      <ComingSoonCard channel="instagram" />
      <ComingSoonCard channel="whatsapp" />
    </div>
  );
}
