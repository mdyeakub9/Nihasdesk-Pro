import { Badge } from '@nihasdesk/ui';
import { ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ChannelIcon } from '../../components/ChannelIcon';
import { formatAge, formatDay } from '../../lib/format';
import { formatMoney } from '../catalog/money';
import type { ProductInterest } from '../inbox/types';
import { useContactOrders } from '../orders/api';
import { statusTone } from '../orders/status';
import { useLeadConversations } from './api';

/** The products the person tapped on, most wanted first (PRD 4.5). */
export function LeadInterests({ interests }: { interests: ProductInterest[] }) {
  const { t } = useTranslation();
  if (interests.length === 0)
    return <p className="text-sm text-muted-foreground">{t('customer.noInterests')}</p>;
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {interests.map((interest) => (
        <li key={interest.productId} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-subtle text-muted-foreground"
          >
            <ShoppingBag className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{interest.title}</span>
          {interest.wanted && <Badge tone="success">{t('customer.interestWanted')}</Badge>}
          <span className="shrink-0 text-xs text-muted-foreground">
            {t('customer.interestTaps', { count: interest.taps })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The person's chats on every channel, each opening in the inbox. */
export function LeadConversations({ contactId }: { contactId: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: conversations, isPending } = useLeadConversations(contactId);
  if (isPending) return <div aria-busy="true" className="h-10 rounded-lg bg-subtle" />;
  if (!conversations?.length)
    return <p className="text-sm text-muted-foreground">{t('leads.drawer.noChats')}</p>;
  return (
    <ul className="overflow-hidden rounded-lg border text-sm">
      {conversations.map((conversation) => (
        <li key={conversation.id} className="border-b last:border-b-0">
          <Link
            to={`/inbox/${conversation.id}`}
            className="flex items-center gap-2.5 px-3 py-2 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <ChannelIcon channel={conversation.channel} size={16} labelled />
            <span className="min-w-0 flex-1 truncate">{conversation.preview || '—'}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {t('leads.ago', { age: formatAge(conversation.lastMessageAt, language) })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The person's orders on every channel (PRD 4.9), each linking to its page. */
export function LeadOrders({ contactId }: { contactId: string }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: orders, isPending } = useContactOrders(contactId);
  if (isPending) return <div aria-busy="true" className="h-10 rounded-lg bg-subtle" />;
  if (!orders?.length) return <p className="text-sm text-muted-foreground">{t('leads.drawer.noOrders')}</p>;
  return (
    <ul className="overflow-hidden rounded-lg border text-sm">
      {orders.map((order) => (
        <li key={order.id} className="border-b last:border-b-0">
          <Link
            to={`/orders/${order.id}`}
            className="flex items-center gap-2.5 px-3 py-2 hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="font-semibold">#{order.number}</span>
            <Badge tone={statusTone[order.status]}>{t(`orders.statuses.${order.status}`)}</Badge>
            <span className="flex-1" />
            <span className="text-xs text-muted-foreground">{formatDay(order.createdAt, language)}</span>
            <span className="tabular-nums">{formatMoney(order.total, order.currency, language)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
