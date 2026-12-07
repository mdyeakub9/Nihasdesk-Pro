import { Button, cn, Dialog, DialogContent, DialogTitle } from '@nihasdesk/ui';
import { MessageCircle, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay } from '../../lib/format';
import { authErrorMessage } from '../auth/errors';
import { formatMoney } from '../catalog/money';
import { latestConversationId, useLead, type LeadDetail } from '../leads/api';
import { ContactFacts } from '../leads/ContactFacts';
import { LeadConversations, LeadOrders } from '../leads/LeadActivity';
import { LeadTags } from '../leads/LeadTags';
import { LeadTimeline } from '../leads/LeadTimeline';
import { leadPill } from '../leads/status';
import { useMembers } from '../team/api';
import { useCustomer, type CustomerSummary } from './api';
import { spentText } from './money';

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2.5 border-b py-4 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <h3 id={id} className="text-sm font-bold">
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-subtle/50 p-2.5">
      <dt className="text-2xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-base font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function DrawerBody({
  customer,
  detail,
  onClose,
}: {
  customer: CustomerSummary;
  detail: LeadDetail;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const { data: members = [] } = useMembers();
  const [error, setError] = useState<string | null>(null);
  const onError = (failure: unknown) => setError(authErrorMessage(failure, t));
  const { lead } = detail;
  const name = lead.name || t('inbox.unknownCustomer');
  const channel = customer.channels[0];
  const average =
    customer.currency && customer.ordersCount > 0
      ? formatMoney(Math.round(customer.totalSpent / customer.ordersCount), customer.currency, language)
      : '—';

  const openChat = async () => {
    try {
      const id = await latestConversationId(lead.id);
      void navigate(id ? `/inbox/${id}` : '/inbox');
    } catch (failure) {
      onError(failure);
    }
  };

  return (
    <>
      <header className="flex flex-col gap-3 border-b px-5 pt-4.5 pb-3.5">
        <div className="flex items-start gap-3">
          <ContactAvatar name={name} size="lg" {...(channel ? { channel } : {})} />
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-lg font-bold tracking-tight">{name}</DialogTitle>
            {(lead.phone || lead.email) && (
              <p className="truncate text-sm text-secondary-foreground">{lead.phone ?? lead.email}</p>
            )}
            <p className="mt-1 text-xs text-muted-foreground">
              {t('customers.drawer.contactSince', { date: formatDay(customer.createdAt, language) })}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label={t('actions.close')} onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex h-6.5 items-center rounded-full px-3 text-xs font-semibold',
              leadPill[lead.status],
            )}
          >
            {t(`leads.statuses.${lead.status}`)}
          </span>
          <Link
            to={`/leads?lead=${encodeURIComponent(lead.id)}`}
            className="rounded-sm text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t('customers.drawer.openLead')}
          </Link>
          <span className="flex-1" />
          <Button size="sm" onClick={() => void openChat()}>
            <MessageCircle aria-hidden="true" />
            {t('leads.drawer.openChat')}
          </Button>
        </div>
        {error && (
          <p
            role="alert"
            className="flex items-center gap-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <span className="flex-1">{error}</span>
            <button type="button" className="font-semibold underline" onClick={() => setError(null)}>
              {t('actions.close')}
            </button>
          </p>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        <section aria-label={t('customers.drawer.totals')} className="border-b py-4">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label={t('customers.columns.orders')} value={String(customer.ordersCount)} />
            <Stat label={t('customers.columns.spent')} value={spentText(customer, language)} />
            <Stat label={t('customers.drawer.average')} value={average} />
            <Stat
              label={t('customers.columns.lastOrder')}
              value={customer.lastOrderAt ? formatDay(customer.lastOrderAt, language) : '—'}
            />
          </dl>
        </section>
        <Section title={t('leads.drawer.contact')}>
          <ContactFacts
            facts={{
              id: lead.id,
              name: lead.name,
              phone: lead.phone,
              email: lead.email,
              language: detail.language,
              notes: detail.notes,
            }}
            onError={onError}
          />
        </Section>
        <Section title={t('leads.drawer.chats')}>
          <LeadConversations contactId={lead.id} />
        </Section>
        <Section
          title={t('customer.orders')}
          action={
            <Link
              to="/orders"
              className="rounded-sm text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('customers.drawer.allOrders')}
            </Link>
          }
        >
          <LeadOrders contactId={lead.id} />
          <p className="text-xs text-muted-foreground">{t('customers.drawer.confirmedOnly')}</p>
        </Section>
        <Section title={t('leads.tagsHeading')}>
          <LeadTags lead={lead} onError={onError} />
        </Section>
        <Section title={t('leads.drawer.timeline')}>
          <LeadTimeline events={detail.timeline} members={members} />
        </Section>
      </div>
    </>
  );
}

/**
 * The customer profile (Issue #168 PR 4, design canvas "Customers · profile drawer"): one person's
 * totals, contact, chats, orders, tags and history on the right. Escape, the × and a click outside
 * close it; focus returns where it was.
 */
export function CustomerDrawer({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const customer = useCustomer(customerId);
  const lead = useLead(customerId);
  const pending = customer.isPending || lead.isPending;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        bare
        aria-describedby={undefined}
        overlayClassName="p-0"
        className="my-0 mr-0 ml-auto h-dvh w-full max-w-120 border-l bg-surface shadow-dialog"
      >
        {pending ? (
          <div aria-busy="true" className="flex-1">
            <DialogTitle className="sr-only">{t('leads.drawer.loading')}</DialogTitle>
          </div>
        ) : customer.data && lead.data ? (
          <DrawerBody customer={customer.data} detail={lead.data} onClose={onClose} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <DialogTitle className="text-base font-semibold">{t('customers.drawer.notFound')}</DialogTitle>
            <Button variant="outline" onClick={onClose}>
              {t('actions.close')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
