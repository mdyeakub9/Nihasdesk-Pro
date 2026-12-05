import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { useChannelConnections } from '../channels/api';

/**
 * Which channels are connected (design canvas "Home"). Only owners and admins see it, because the
 * Channels API is theirs; Instagram and WhatsApp come later (ADR 0017).
 */
export function ChannelStatus() {
  const { t } = useTranslation();
  const { data: connections = [], isPending } = useChannelConnections(true);
  const messenger = connections.some((c) => c.kind === 'messenger');

  return (
    <section aria-labelledby="home-channels" className="flex min-w-0 flex-col gap-2.5">
      <h2 id="home-channels" className="text-base font-bold">
        {t('home.channels.title')}
      </h2>
      <ul aria-labelledby="home-channels" aria-busy={isPending} className="rounded-lg border">
        <li className="flex items-center gap-2.5 border-b px-3.5 py-2.5">
          <ChannelIcon channel="messenger" size={20} />
          <span className="flex-1 text-sm font-medium">{t('channels.messenger')}</span>
          {isPending ? null : messenger ? (
            <span className="text-xs font-semibold text-success-foreground">
              {t('home.channels.connected')}
            </span>
          ) : (
            <Link to="/settings/channels" className="text-xs font-semibold text-primary hover:underline">
              {t('home.channels.connect')}
            </Link>
          )}
        </li>
        {(['instagram', 'whatsapp'] as const).map((channel) => (
          <li key={channel} className="flex items-center gap-2.5 border-b px-3.5 py-2.5 last:border-b-0">
            <ChannelIcon channel={channel} size={20} />
            <span className="flex-1 text-sm font-medium">{t(`channels.${channel}`)}</span>
            <span className="text-xs text-muted-foreground">{t('comingSoon.short')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
