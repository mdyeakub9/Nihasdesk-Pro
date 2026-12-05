import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { Logo } from '../../components/Logo';
import { useDocumentSettings } from '../../components/useDocumentSettings';
import { AuthShowcase } from './AuthShowcase';

/**
 * Public pages (sign in, sign up, …) as a split screen (design canvas "Sign in"): the form on the
 * left, on white, and the dark showcase panel on the right on wide screens. No dashboard chrome.
 * The saved theme still applies; there is no theme switch here, as on the canvas.
 *
 * From 1024px the two halves grow equally (canvas: form 1 1 520px, panel 1 1 560px) and the page is
 * exactly as tall as the screen, so it never scrolls: a form taller than the screen (sign-up on a
 * short laptop) scrolls inside its own column. Phones scroll the page as usual.
 */
export function AuthLayout() {
  const { t } = useTranslation();
  useDocumentSettings();

  return (
    <div className="flex min-h-dvh bg-surface lg:h-dvh">
      <div className="flex min-w-0 flex-1 flex-col px-6 py-6 sm:px-12 sm:py-8 lg:basis-130 lg:overflow-y-auto">
        <header className="flex items-center justify-between gap-3">
          <Logo />
          <LanguageSwitcher />
        </header>
        {/* Auth forms use 36px fields: a little taller than the dashboard's 32px, so the form reads easily. */}
        <main className="flex flex-1 items-center justify-center py-12 [&_input:not([type=checkbox])]:h-9">
          <div className="flex w-full max-w-95 flex-col">
            <Outlet />
          </div>
        </main>
        <footer className="text-xs text-secondary-foreground">{t('auth.layout.euData')}</footer>
      </div>
      <AuthShowcase />
    </div>
  );
}

/** Links on auth pages: brand colour, as on the canvas (AA on white and on the dark surface). */
export const authLinkClass = 'font-semibold text-primary hover:underline';

/** The line under a form, e.g. "New to Nihasdesk? Create an account", behind a thin rule. */
export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="border-t pt-4.5 text-sm text-secondary-foreground">{children}</p>;
}

/** The page's heading, an optional intro and its content, shared by all auth pages. */
export function AuthCard({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5.5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {intro && <p className="text-sm text-secondary-foreground">{intro}</p>}
      </div>
      {children}
    </div>
  );
}
