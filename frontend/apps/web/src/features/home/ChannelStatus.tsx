import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { useChannelConnections } from '../channels/api';
import { CardLink, CardSkeleton, HomeCard } from './HomeCard';

/**
 * Which channels are connected (design canvas "Home"). Only owners and admins see it, because the
 * Channels API is theirs; Instagram and WhatsApp come later (ADR 0017). Messenger shows the names of
 * its connected Pages.
 */
export function ChannelStatus() {
  const { t } = useTranslation();
  const { data: connections = [], isPending } = useChannelConnections(true);
  const pages = connections.filter((c) => c.kind === 'messenger').map((c) => c.name);

  return (
    <HomeCard
      id="home-channels"
      title={t('home.channels.title')}
      action={
        <CardLink to="/settings/channels" label={t('home.channels.manageLabel')}>
          {t('home.channels.manage')}
        </CardLink>
      }
    >
      {isPending ? (
        <CardSkeleton rows={3} />
      ) : (
        <ul aria-labelledby="home-channels">
          <li className="flex items-center gap-3 border-b px-4 py-2.5">
            <ChannelIcon channel="messenger" size={20} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{t('channels.messenger')}</span>
              {pages.length > 0 && (
                <span className="block truncate text-2xs text-muted-foreground">{pages.join(', ')}</span>
              )}
            </span>
            {pages.length > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-success-foreground">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-success-foreground" />
                {t('home.channels.connected')}
              </span>
            ) : (
              <Link
                to="/settings/channels"
                className="shrink-0 text-xs font-semibold text-primary hover:underline"
              >
                {t('home.channels.connect')}
              </Link>
            )}
          </li>
          {(['instagram', 'whatsapp'] as const).map((channel) => (
            <li key={channel} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-b-0">
              <ChannelIcon channel={channel} size={20} />
              <span className="flex-1 text-sm font-medium">{t(`channels.${channel}`)}</span>
              <span className="shrink-0 rounded-full bg-subtle px-2 py-0.5 text-2xs font-semibold text-muted-foreground">
                {t('comingSoon.short')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}
