import { Button, FieldError } from '@nihasdesk/ui';
import { ChevronLeft, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ContactAvatar } from '../../components/ContactAvatar';
import { formatDay, formatTime } from '../../lib/format';
import { useApproveOrder, useOrder, useUpdateOrder, type Order } from './api';
import { orderErrorMessage } from './errors';
import { AiOrderBadge, StatusPill } from './OrderBadges';
import { OrderForm } from './OrderForm';
import { OrderHistory } from './OrderHistory';
import { OrderLines } from './OrderLines';
import { RejectOrderDialog } from './RejectOrderDialog';

function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-lg border p-4.5">
      <h2 id={id} className="text-sm font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** "Italy" for "IT", in the UI language; the code itself if the browser doesn't know it. */
function countryName(code: string, language: string) {
  try {
    return new Intl.DisplayNames(language, { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function Details({ order }: { order: Order }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <OrderLines order={order} />
      <div className="flex flex-col gap-4">
        <Card id="order-customer" title={t('orders.form.customer')}>
          <div className="flex items-center gap-2.5">
            <ContactAvatar name={order.customerName} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{order.customerName}</span>
              <span className="block text-xs text-secondary-foreground">{order.phone}</span>
            </span>
            {order.conversationId && (
              <Link
                to={`/inbox/${order.conversationId}`}
                className="shrink-0 text-xs font-semibold text-primary hover:underline"
              >
                {t('orders.detail.openChat')}
              </Link>
            )}
          </div>
        </Card>
        <Card id="order-address" title={t('orders.detail.address')}>
          <p className="leading-relaxed">
            {order.street}
            <br />
            {order.postalCode} {order.city}
            {order.province ? ` (${order.province})` : ''}
            <br />
            {countryName(order.country, language)}
          </p>
        </Card>
        {order.notes && (
          <Card id="order-notes" title={t('orders.form.notes')}>
            <p className="whitespace-pre-line">{order.notes}</p>
          </Card>
        )}
        <OrderHistory order={order} />
      </div>
    </div>
  );
}

/** One order or order request (PRD 4.9, design canvas "Order detail"). Prices come from the server. */
export function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const { data: order, isPending } = useOrder(orderId);
  const update = useUpdateOrder(orderId);
  const approve = useApproveOrder(orderId);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  if (isPending) return <div className="flex-1" aria-busy="true" />;
  if (!order)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <h1 className="text-base font-semibold">{t('orders.detail.notFound')}</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/orders">{t('orders.detail.back')}</Link>
        </Button>
      </div>
    );

  const deciding = order.status === 'pending' && !editing;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-4 md:px-7">
        <Button asChild variant="outline" size="icon">
          <Link to="/orders" aria-label={t('orders.detail.back')}>
            <ChevronLeft aria-hidden="true" />
          </Link>
        </Button>
        <div className="min-w-60 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold">{t('orders.detail.title', { number: order.number })}</h1>
            <StatusPill status={order.status} />
            {order.source === 'ai' && <AiOrderBadge />}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('orders.detail.created', {
              day: formatDay(order.createdAt, language),
              time: formatTime(order.createdAt, language),
            })}
          </p>
        </div>
        {deciding && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="text-destructive" onClick={() => setRejecting(true)}>
              {t('orders.detail.reject')}
            </Button>
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t('orders.detail.edit')}
            </Button>
            <Button disabled={approve.isPending} onClick={() => approve.mutate(undefined)}>
              {t('orders.detail.approve')}
            </Button>
          </div>
        )}
      </header>
      {rejecting && <RejectOrderDialog orderId={order.id} onClose={() => setRejecting(false)} />}

      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="flex max-w-295 flex-col gap-4.5 px-4 pt-6 pb-10 md:px-7">
          {approve.error && (
            <FieldError className="text-sm">{orderErrorMessage(approve.error, t)}</FieldError>
          )}
          {deciding && order.source === 'ai' && (
            <p className="flex items-center gap-2 rounded-lg border border-brand-soft-border bg-brand-softer px-3.5 py-3">
              <Sparkles className="size-4 shrink-0 text-primary" aria-hidden="true" />
              {t('orders.detail.decide')}
            </p>
          )}
          {order.status === 'rejected' && order.rejectReason && (
            <p role="note" className="rounded-lg bg-subtle px-3.5 py-3">
              {t('orders.detail.rejectedBecause', { reason: order.rejectReason })}
            </p>
          )}

          {editing ? (
            <div className="rounded-lg border p-5">
              <OrderForm
                initial={{
                  conversationId: order.conversationId,
                  customerName: order.customerName,
                  phone: order.phone,
                  street: order.street,
                  postalCode: order.postalCode,
                  city: order.city,
                  province: order.province,
                  country: order.country,
                  shippingZoneId: order.shippingZoneId,
                  notes: order.notes,
                }}
                initialLines={order.items.map((i) => ({
                  productId: i.productId,
                  variantId: i.variantId,
                  label: i.variant ? `${i.title} — ${i.variant}` : i.title,
                  quantity: i.quantity,
                }))}
                submitLabel={t('orders.detail.saveChanges')}
                pending={update.isPending}
                error={update.error}
                onSubmit={(input) => update.mutate(input, { onSuccess: () => setEditing(false) })}
                onCancel={() => setEditing(false)}
              />
            </div>
          ) : (
            <Details order={order} />
          )}
        </div>
      </div>
    </div>
  );
}
