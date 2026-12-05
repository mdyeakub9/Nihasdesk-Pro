import { cn } from '@nihasdesk/ui';
import type { ReactNode } from 'react';
import { ChannelIcon } from './ChannelIcon';
import type { Channel } from '../features/inbox/types';

const smile = 'M15 20.6c1.8 1.3 4.2 1.3 6 0';
const grin = 'M14.5 20c1 2 6 2 7 0';
const flat = 'M15.5 20.8h5';

/** The five faces from the design canvas; colours are the `avatar-N` tokens. */
const variants = [
  {
    colours: ['fill-avatar-1-bg', 'fill-avatar-1-shape', 'fill-avatar-1-ink', 'stroke-avatar-1-ink'],
    rx: 10,
    shape: 'translate(7 6) rotate(340 18 18) scale(1.1)',
    face: 'translate(1 2) rotate(-6 18 18)',
    mouth: smile,
  },
  {
    colours: ['fill-avatar-2-bg', 'fill-avatar-2-shape', 'fill-avatar-2-ink', 'stroke-avatar-2-ink'],
    rx: 36,
    shape: 'translate(-6 7) rotate(24 18 18) scale(1.2)',
    face: 'translate(-1 3) rotate(5 18 18)',
    mouth: grin,
  },
  {
    colours: ['fill-avatar-3-bg', 'fill-avatar-3-shape', 'fill-avatar-3-ink', 'stroke-avatar-3-ink'],
    rx: 12,
    shape: 'translate(8 -3) rotate(14 18 18) scale(1.1)',
    face: 'translate(2 1) rotate(8 18 18)',
    mouth: flat,
  },
  {
    colours: ['fill-avatar-4-bg', 'fill-avatar-4-shape', 'fill-avatar-4-ink', 'stroke-avatar-4-ink'],
    rx: 36,
    shape: 'translate(-3 9) rotate(300 18 18) scale(1.25)',
    face: 'translate(0 4) rotate(-4 18 18)',
    mouth: smile,
  },
  {
    colours: ['fill-avatar-5-bg', 'fill-avatar-5-shape', 'fill-avatar-5-ink', 'stroke-avatar-5-ink'],
    rx: 8,
    shape: 'translate(6 6) rotate(45 18 18)',
    face: 'translate(1 1)',
    mouth: grin,
  },
] as const;

/** The same name always gets the same face, so a customer is easy to spot again. */
function avatarVariant(name: string): number {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return hash % variants.length;
}

const sizes = { xs: 'size-7', sm: 'size-8.5', md: 'size-9.5', lg: 'size-10.5' } as const;

/**
 * A customer's illustrated avatar (ADR 0033, design canvas): an abstract face on a soft colour,
 * picked from the name. Decorative: the name is always written next to it. `channel` adds the
 * channel badge; `ring` marks an unread conversation.
 */
export function ContactAvatar({
  name,
  size = 'md',
  channel,
  ring = false,
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  channel?: Channel;
  ring?: boolean;
  className?: string;
}): ReactNode {
  const { colours, rx, shape, face, mouth } = variants[avatarVariant(name)] ?? variants[0];
  const [bg, fill, ink, stroke] = colours;
  return (
    <span aria-hidden="true" className={cn('relative inline-flex shrink-0', sizes[size], className)}>
      <span
        className={cn(
          'size-full overflow-hidden rounded-full',
          ring && 'ring-2 ring-primary ring-offset-2 ring-offset-surface',
        )}
      >
        <svg viewBox="0 0 36 36" className="block size-full">
          <rect width="36" height="36" className={bg} />
          <rect width="36" height="36" rx={rx} transform={shape} className={fill} />
          <g transform={face}>
            <path d={mouth} fill="none" strokeWidth="1.4" strokeLinecap="round" className={stroke} />
            <rect x="13" y="14" width="1.8" height="2.6" rx="0.9" className={ink} />
            <rect x="21" y="14" width="1.8" height="2.6" rx="0.9" className={ink} />
          </g>
        </svg>
      </span>
      {channel && (
        <span className="absolute -right-1 -bottom-1 flex size-4.5 items-center justify-center rounded-full bg-surface ring-1 ring-foreground/5">
          <ChannelIcon channel={channel} size={12} />
        </span>
      )}
    </span>
  );
}
