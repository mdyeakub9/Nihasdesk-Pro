import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatMoney } from '../catalog/money';
import type { Order } from './api';

/** The order's lines and totals (design canvas "Order detail"); every price comes from the server. */
export function OrderLines({ order }: { order: Order }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const money = (cents: number) => formatMoney(cents, order.currency, language);

  return (
    <section aria-labelledby="order-lines" className="flex min-w-0 flex-col gap-3 rounded-lg border p-4.5">
      <h2 id="order-lines" className="text-sm font-bold">
        {t('orders.form.lines')}
      </h2>
      <ul className="flex flex-col">
        {order.items.map((item) => (
          <li key={item.variantId} className="flex items-center gap-3 border-b py-2.5 last:border-b-0">
            {/* Order lines carry no photo yet; a neutral tile keeps the rows even. */}
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-subtle text-muted-foreground"
            >
              <Package className="size-4.5" strokeWidth={1.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{item.title}</span>
              {(item.variant || item.sku) && (
                <span className="block truncate text-xs text-muted-foreground">
                  {[item.variant, item.sku].filter(Boolean).join(' · ')}
                </span>
              )}
            </span>
            <span className="shrink-0 text-secondary-foreground">× {item.quantity}</span>
            <span className="w-24 shrink-0 text-right tabular-nums">
              <span className="block font-medium">{money(item.lineTotal)}</span>
              {item.quantity > 1 && (
                <span className="block text-xs text-muted-foreground">
                  {item.quantity} × {money(item.unitPrice)}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <dl className="ml-auto flex w-full max-w-80 flex-col gap-1.5">
        <div className="flex justify-between gap-3 text-secondary-foreground">
          <dt>{t('orders.subtotal')}</dt>
          <dd className="tabular-nums">{money(order.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-3 text-secondary-foreground">
          <dt>{t('orders.shipping', { zone: order.shippingZoneName })}</dt>
          <dd className="tabular-nums">{money(order.shippingCost)}</dd>
        </div>
        <div className="flex justify-between gap-3 border-t pt-1.5 font-bold">
          <dt>{t('orders.totalCod')}</dt>
          <dd className="tabular-nums">{money(order.total)}</dd>
        </div>
      </dl>
    </section>
  );
}
