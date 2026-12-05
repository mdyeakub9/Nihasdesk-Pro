import { ShoppingBag, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import instagram from '../../assets/channels/instagram.svg';
import messenger from '../../assets/channels/messenger.svg';
import website from '../../assets/channels/website.svg';
import whatsapp from '../../assets/channels/whatsapp.svg';

/** Where messages come from, top to bottom (y is the row's centre in the 780 × 440 picture). */
const sources = [
  { y: 30, label: 'channels.messenger', icon: messenger },
  { y: 106, label: 'channels.instagram', icon: instagram },
  { y: 182, label: 'channels.whatsapp', icon: whatsapp },
  { y: 258, label: 'channels.website', icon: website },
  // Shop platforms: a plain icon, not their logos.
  { y: 334, label: 'auth.showcase.shopify', Icon: ShoppingBag },
  { y: 410, label: 'auth.showcase.woocommerce', Icon: Store },
] as const;

/** What comes out, with the colour of its dot. */
const outcomes = [
  { y: 88, label: 'auth.showcase.answered', dot: 'fill-showcase-accent' },
  { y: 176, label: 'auth.showcase.hotLeads', dot: 'fill-showcase-hot' },
  { y: 264, label: 'auth.showcase.orderRequests', dot: 'fill-showcase-order' },
  { y: 352, label: 'auth.showcase.happyCustomers', dot: 'fill-showcase-happy' },
] as const;

const points = ['answers', 'team', 'orders'] as const;

/**
 * Channels → NihasDesk → outcomes (design canvas "Sign in"), drawn as one SVG so it scales with the
 * panel. Decorative: the panel gives the same story as text for screen readers.
 */
function FlowPicture() {
  const { t } = useTranslation();

  return (
    <svg viewBox="0 0 780 440" aria-hidden="true" className="size-full max-h-110 max-w-195 overflow-visible">
      <defs>
        <linearGradient id="auth-flow-in" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0.15" />
          <stop offset="1" style={{ stopColor: 'var(--showcase-accent)' }} />
        </linearGradient>
        <linearGradient id="auth-flow-out" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--showcase-accent)' }} />
          <stop offset="1" stopColor="white" stopOpacity="0.15" />
        </linearGradient>
        <filter id="auth-chip-shadow" x="-20%" y="-50%" width="140%" height="220%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="black" floodOpacity="0.3" />
        </filter>
        <filter id="auth-blur" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="auth-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="30" />
        </filter>
      </defs>

      {sources.map(({ y }) => (
        <path
          key={y}
          d={`M168 ${y} C234 ${y} 234 220 300 220`}
          fill="none"
          stroke="url(#auth-flow-in)"
          strokeWidth="1.6"
        />
      ))}
      {outcomes.map(({ y }) => (
        <path
          key={y}
          d={`M480 220 C541 220 541 ${y} 602 ${y}`}
          fill="none"
          stroke="url(#auth-flow-out)"
          strokeWidth="1.6"
        />
      ))}

      {sources.map((source) => (
        <g key={source.y} transform={`translate(0 ${source.y - 21})`}>
          <rect width="168" height="42" rx="12" className="fill-white/95" filter="url(#auth-chip-shadow)" />
          <rect x="12" y="9" width="24" height="24" rx="7" className="fill-showcase/5" />
          {'icon' in source ? (
            <image href={source.icon} x="15" y="12" width="18" height="18" />
          ) : (
            <source.Icon x="16" y="13" width="16" height="16" strokeWidth={1.75} className="text-showcase" />
          )}
          <text x="46" y="26" fontSize="13" fontWeight="600" className="fill-showcase">
            {t(source.label)}
          </text>
          <circle cx="168" cy="21" r="3" className="fill-white/70" />
        </g>
      ))}

      {/* NihasDesk in the middle, on a soft glow. */}
      <circle cx="390" cy="220" r="110" className="fill-showcase-accent/35" filter="url(#auth-glow)" />
      <rect x="292" y="122" width="196" height="196" rx="32" className="fill-white/5" />
      <rect x="300" y="130" width="180" height="180" rx="26" className="fill-white" />
      <svg x="364" y="160" width="52" height="52" viewBox="0 0 32 32">
        <path
          d="M7 3h18a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H14l-6.2 4.6c-.7.5-1.8 0-1.8-.9V25a5 5 0 0 1-4-4.9V8a5 5 0 0 1 5-5z"
          className="fill-showcase-brand"
        />
        <path
          d="M11 19.5v-8l10 8v-8"
          fill="none"
          className="stroke-white"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="25" cy="8" r="2.2" className="fill-white" fillOpacity="0.75" />
      </svg>
      <text x="390" y="240" textAnchor="middle" fontSize="17" fontWeight="800" className="fill-showcase">
        Nihas<tspan className="fill-showcase-brand">Desk</tspan>
      </text>
      <rect x="333" y="251" width="114" height="20" rx="10" className="fill-showcase-brand-soft" />
      <text
        x="390"
        y="265"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        letterSpacing="0.03em"
        className="fill-showcase-brand"
      >
        {t('auth.showcase.badge').toLocaleUpperCase()}
      </text>

      {outcomes.map(({ y, label, dot }) => (
        <g key={y} transform={`translate(602 ${y - 21})`}>
          <rect width="178" height="42" rx="12" className="fill-white/8 stroke-white/20" strokeWidth="1" />
          <circle cx="0" cy="21" r="3" className="fill-white/70" />
          <circle cx="19" cy="21" r="5" className={dot} filter="url(#auth-blur)" />
          <circle cx="19" cy="21" r="4.5" className={dot} />
          <text x="33" y="26" fontSize="13" fontWeight="600" className="fill-white">
            {t(label)}
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * The dark panel beside the sign-in form (design canvas "Sign in"), on wide screens only. The
 * picture needs room, so it shows from 1280px; the headline and the three points show from 1024px.
 */
export function AuthShowcase() {
  const { t } = useTranslation();

  return (
    <aside aria-label={t('auth.showcase.label')} className="hidden min-w-0 flex-1 basis-140 p-4 lg:flex">
      <div className="flex flex-1 flex-col gap-11 overflow-hidden rounded-3xl px-10 pt-14 pb-12 text-white showcase-glow xl:px-15 xl:pt-16 xl:pb-13">
        <div className="flex max-w-140 flex-col gap-4">
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 py-1.25 pr-3 pl-1.5 text-xs font-semibold text-white/90">
            <span className="flex gap-0.5 rounded-full bg-white/95 px-1.25 py-0.75">
              {[messenger, instagram, whatsapp, website].map((icon) => (
                <img key={icon} src={icon} alt="" width={14} height={14} />
              ))}
            </span>
            {t('auth.showcase.pill')}
          </span>
          <h2 className="text-3xl leading-tight font-bold tracking-tight xl:text-4xl">
            {/* The space keeps the two lines apart for screen readers. */}
            {t('auth.showcase.headline')} <br />
            <span className="text-showcase-accent">{t('auth.showcase.headlineAccent')}</span>
          </h2>
          <p className="max-w-120 text-base text-white/75">{t('auth.showcase.intro')}</p>
        </div>

        {/* The picture takes the height that is left (none at all on a very short screen), so the panel
            always fits the screen. */}
        <div className="relative hidden min-h-0 flex-1 xl:block">
          <p className="sr-only">{t('auth.showcase.picture')}</p>
          <div className="absolute inset-0 flex items-center justify-center">
            <FlowPicture />
          </div>
        </div>

        <ul className="mt-auto grid grid-cols-3 gap-4.5 border-t border-white/12 pt-5.5">
          {points.map((point) => (
            <li key={point} className="flex flex-col gap-0.5">
              <span className="text-sm font-bold">{t(`auth.showcase.points.${point}.title`)}</span>
              <span className="text-xs text-white/70">{t(`auth.showcase.points.${point}.text`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
