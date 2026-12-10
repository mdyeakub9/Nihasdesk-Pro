import { Navigate, type RouteObject } from 'react-router';
import { AuthLayout } from './features/auth/AuthLayout';
import { CheckEmailPage } from './features/auth/CheckEmailPage';
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage';
import { LoginPage } from './features/auth/LoginPage';
import { ResetPasswordPage } from './features/auth/ResetPasswordPage';
import { SignupPage } from './features/auth/SignupPage';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage';
import { InboxPage } from './features/inbox/InboxPage';
import { LeadsPage } from './features/leads/LeadsPage';
import { CustomersPage } from './features/customers/CustomersPage';
import { NotificationsPage } from './features/notifications/NotificationsPage';
import { SecurityPage } from './features/account/SecurityPage';
import { RedirectIfSignedIn, RequireSession } from './features/session/guards';
import { PreferencesPage } from './features/settings/PreferencesPage';
import { SettingsLayout } from './features/settings/SettingsLayout';
import { ImportPage } from './features/catalog/ImportPage';
import { ProductEditorPage } from './features/catalog/ProductEditorPage';
import { ProductsPage } from './features/catalog/ProductsPage';
import { ChannelsPage } from './features/channels/ChannelsPage';
import { AiSettingsPage } from './features/ai/AiSettingsPage';
import { OrderDetailPage } from './features/orders/OrderDetailPage';
import { OrdersPage } from './features/orders/OrdersPage';
import { PoliciesPage } from './features/policies/PoliciesPage';
import { SourceReviewPage } from './features/policies/SourceReviewPage';
import { SavedRepliesPage } from './features/saved-replies/SavedRepliesPage';
import { TagsPage } from './features/tags/TagsPage';
import { StatusesPage } from './features/custom-statuses/StatusesPage';
import { AcceptInvitationPage } from './features/team/AcceptInvitationPage';
import { TeamPage } from './features/team/TeamPage';
import { AppShell } from './layouts/AppShell';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { HomePage } from './features/home/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';

/** Phase 1 sections that only have a placeholder so far. */
const comingSoon = ['analytics'] as const;

export const routes: RouteObject[] = [
  {
    // Public pages. Links from emails (verify, reset) work whether or not someone is signed in.
    element: <AuthLayout />,
    children: [
      {
        path: 'login',
        element: (
          <RedirectIfSignedIn>
            <LoginPage />
          </RedirectIfSignedIn>
        ),
      },
      {
        path: 'signup',
        element: (
          <RedirectIfSignedIn>
            <SignupPage />
          </RedirectIfSignedIn>
        ),
      },
      { path: 'check-email', element: <CheckEmailPage /> },
      { path: 'verify-email', element: <VerifyEmailPage /> },
      { path: 'forgot-password', element: <ForgotPasswordPage /> },
      { path: 'reset-password', element: <ResetPasswordPage /> },
      { path: 'accept-invitation', element: <AcceptInvitationPage /> },
    ],
  },
  {
    path: '/',
    element: (
      <RequireSession>
        <AppShell />
      </RequireSession>
    ),
    children: [
      { index: true, element: <HomePage /> },
      // The inbox lays out its own panels on the canvas (ADR 0033).
      { path: 'inbox', element: <InboxPage />, handle: { panels: true } },
      { path: 'inbox/:conversationId', element: <InboxPage />, handle: { panels: true } },
      // Like the inbox, the leads page puts its menu on the canvas (ADR 0033).
      { path: 'leads', element: <LeadsPage />, handle: { panels: true } },
      { path: 'customers', element: <CustomersPage />, handle: { panels: true } },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'orders', element: <OrdersPage /> },
      { path: 'orders/:orderId', element: <OrderDetailPage /> },
      { path: 'products', element: <ProductsPage /> },
      { path: 'products/new', element: <ProductEditorPage /> },
      { path: 'products/import', element: <ImportPage /> },
      { path: 'products/:productId', element: <ProductEditorPage /> },
      {
        path: 'settings',
        element: <SettingsLayout />,
        children: [
          { index: true, element: <Navigate to="team" replace /> },
          { path: 'team', element: <TeamPage /> },
          { path: 'channels', element: <ChannelsPage /> },
          { path: 'ai', element: <AiSettingsPage /> },
          { path: 'knowledge', element: <PoliciesPage /> },
          { path: 'knowledge/sources/:sourceId', element: <SourceReviewPage /> },
          { path: 'saved-replies', element: <SavedRepliesPage /> },
          { path: 'tags', element: <TagsPage /> },
          { path: 'statuses', element: <StatusesPage /> },
          { path: 'security', element: <SecurityPage /> },
          { path: 'preferences', element: <PreferencesPage /> },
        ],
      },
      ...comingSoon.map((section) => ({ path: section, element: <ComingSoonPage section={section} /> })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
