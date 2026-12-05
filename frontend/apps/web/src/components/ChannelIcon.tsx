import { useTranslation } from 'react-i18next';
import instagram from '../assets/channels/instagram.svg';
import messenger from '../assets/channels/messenger.svg';
import website from '../assets/channels/website.svg';
import whatsapp from '../assets/channels/whatsapp.svg';
import type { Channel } from '../features/inbox/types';

/** Channel logos from Figma. On an avatar, `ContactAvatar` puts them in a white circle. */
const icons: Record<Channel, string> = { messenger, instagram, whatsapp, website };

type ChannelIconProps = {
  channel: Channel;
  size?: 12 | 14 | 16 | 20 | 24 | 32;
  /** Decorative icons sit next to the channel name; labelled ones stand alone. */
  labelled?: boolean;
};

export function ChannelIcon({ channel, size = 16, labelled = false }: ChannelIconProps) {
  const { t } = useTranslation();
  return (
    <img
      src={icons[channel]}
      width={size}
      height={size}
      alt={labelled ? t(`channels.${channel}`) : ''}
      className="shrink-0"
    />
  );
}
