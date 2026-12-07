import { cn, Table, TableCell, TableHead, TableHeader, TableRow } from '@nihasdesk/ui';
import { useTranslation } from 'react-i18next';
import { ChannelIcon } from '../../components/ChannelIcon';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatAge, formatDay } from '../../lib/format';
import { leadPill } from '../leads/status';
import type { CustomerSummary } from './api';
import { spentText } from './money';

function CustomerRow({ customer, onOpen }: { customer: CustomerSummary; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const name = customer.name || t('inbox.unknownCustomer');
  const channel = customer.channels[0];
  const none = customer.ordersCount === 0;

  return (
    <TableRow>
      <TableCell>
        <span className="flex items-center gap-2.5">
          <ContactAvatar name={name} size="sm" {...(channel ? { channel } : {})} />
          <span className="min-w-0">
            <button
              type="button"
              onClick={onOpen}
              className="block max-w-56 truncate rounded-sm text-left font-semibold hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {name}
            </button>
            {(customer.phone || customer.email) && (
              <span className="block max-w-56 truncate text-xs text-muted-foreground">
                {customer.phone ?? customer.email}
              </span>
            )}
          </span>
        </span>
      </TableCell>
      <TableCell className={cn('text-right tabular-nums', none && 'text-muted-foreground')}>
        {customer.ordersCount}
      </TableCell>
      <TableCell
        className={cn(
          'text-right tabular-nums whitespace-nowrap',
          none ? 'text-muted-foreground' : 'font-semibold',
        )}
      >
        {spentText(customer, language)}
      </TableCell>
      <TableCell className="whitespace-nowrap text-secondary-foreground">
        {customer.lastOrderAt ? (
          <time dateTime={customer.lastOrderAt}>{formatDay(customer.lastOrderAt, language)}</time>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <span
          className={cn(
            'inline-flex h-5.5 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap',
            leadPill[customer.leadStatus],
          )}
        >
          {t(`leads.statuses.${customer.leadStatus}`)}
        </span>
      </TableCell>
      <TableCell>
        {customer.tags.length > 0 ? (
          <span className="flex max-w-56 flex-wrap gap-1">
            {customer.tags.map((tag) => (
              <span key={tag.id} className="rounded-md border bg-subtle px-2 py-px text-xs font-medium">
                {tag.name}
              </span>
            ))}
          </span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-secondary-foreground">
        <span className="flex items-center gap-1.5">
          <time dateTime={customer.lastActivityAt}>
            {t('leads.ago', { age: formatAge(customer.lastActivityAt, language) })}
          </time>
          {customer.channels.map((c) => (
            <ChannelIcon key={c} channel={c} size={14} labelled />
          ))}
        </span>
      </TableCell>
    </TableRow>
  );
}

/** The customers table (design canvas "Customers"). */
export function CustomersTable({
  customers,
  onOpen,
  caption,
}: {
  customers: CustomerSummary[];
  /** Opens the profile drawer. */
  onOpen: (id: string) => void;
  caption: string;
}) {
  const { t } = useTranslation();
  return (
    <Table className="min-w-250">
      <caption className="sr-only">{caption}</caption>
      <TableHeader sticky>
        <tr>
          <TableHead>{t('customers.columns.customer')}</TableHead>
          <TableHead className="text-right">{t('customers.columns.orders')}</TableHead>
          <TableHead className="text-right">{t('customers.columns.spent')}</TableHead>
          <TableHead>{t('customers.columns.lastOrder')}</TableHead>
          <TableHead>{t('customers.columns.status')}</TableHead>
          <TableHead>{t('customers.columns.tags')}</TableHead>
          <TableHead>{t('customers.columns.lastMessage')}</TableHead>
        </tr>
      </TableHeader>
      <tbody>
        {customers.map((customer) => (
          <CustomerRow key={customer.id} customer={customer} onOpen={() => onOpen(customer.id)} />
        ))}
      </tbody>
    </Table>
  );
}
