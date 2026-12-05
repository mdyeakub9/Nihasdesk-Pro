import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { imageSrc, type InventoryPolicy } from './api';
import { formatMoney, parseMoney } from './money';

/** What the preview needs from one variant, as typed in the form (not saved yet). */
export type PreviewVariant = {
  option1: string;
  option2: string;
  option3: string;
  price: string;
  currency: string;
  trackInventory: boolean;
  stock: string;
  inventoryPolicy: InventoryPolicy;
};

/** The server's rule (ProductVariant.Available): not tracked, sold when out of stock, or stock left. */
const sellable = (v: PreviewVariant) =>
  !v.trackInventory || v.inventoryPolicy === 'continue' || Number(v.stock.trim() || '0') > 0;

/**
 * The product card as the AI sends it in a chat (design canvas "Product editor"), following the
 * server's card (RichRenderer): the main photo, the name, the price of the variants on sale ("from"
 * when they differ) or "Sold out", and the three buttons. Built from the form as the team types.
 */
export function ProductPreview({
  title,
  photoUrl,
  optionCount,
  variants,
}: {
  title: string;
  photoUrl: string | null;
  optionCount: number;
  variants: PreviewVariant[];
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const name = (v: PreviewVariant) =>
    [v.option1, v.option2, v.option3]
      .slice(0, optionCount)
      .map((o) => o.trim())
      .filter(Boolean)
      .join(' / ');

  const onSale = variants
    .filter(sellable)
    .map((v) => ({ v, price: parseMoney(v.price) }))
    .filter((p): p is typeof p & { price: number } => typeof p.price === 'number');
  const cheapest = onSale.reduce<(typeof onSale)[number] | undefined>(
    (low, p) => (!low || p.price < low.price ? p : low),
    undefined,
  );
  const money = (cents: number, currency: string) => {
    try {
      return formatMoney(cents, currency.trim().toUpperCase(), language);
    } catch {
      return formatMoney(cents, 'EUR', language);
    }
  };
  const subtitle = cheapest
    ? onSale.every((p) => p.price === cheapest.price)
      ? money(cheapest.price, cheapest.v.currency)
      : t('products.preview.from', { price: money(cheapest.price, cheapest.v.currency) })
    : t('products.preview.soldOut');
  const soldOut =
    optionCount > 0 && cheapest
      ? variants
          .filter((v) => !sellable(v))
          .map(name)
          .filter(Boolean)
      : [];

  return (
    <section aria-labelledby="product-preview" className="flex flex-col gap-3 rounded-lg border p-4.5">
      <div>
        <h2 id="product-preview" className="text-sm font-bold">
          {t('products.preview.title')}
        </h2>
        <p className="text-xs text-muted-foreground">{t('products.preview.subtitle')}</p>
      </div>
      <div className="rounded-lg bg-subtle/60 p-4">
        <div className="mx-auto w-full max-w-64 overflow-hidden rounded-xl border bg-surface shadow-sm">
          <div className="flex aspect-video items-center justify-center bg-subtle">
            {photoUrl ? (
              <img src={imageSrc(photoUrl)} alt="" className="size-full object-cover" />
            ) : (
              <Package className="size-8 text-muted-foreground" strokeWidth={1.25} aria-hidden="true" />
            )}
          </div>
          <div className="flex flex-col gap-0.5 px-3 py-2.5">
            <p className="truncate font-semibold">{title.trim() || t('products.new')}</p>
            <p className="text-xs text-secondary-foreground">{subtitle}</p>
          </div>
          <ul className="border-t text-center text-sm font-semibold text-primary">
            {(['wantIt', 'sizes', 'similar'] as const).map((button) => (
              <li key={button} className="border-b px-3 py-2 last:border-b-0">
                {t(`products.preview.${button}`)}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {soldOut.length > 0 && (
        <p className="text-xs text-secondary-foreground">
          {t('products.preview.soldOutVariants', { count: soldOut.length, names: soldOut.join(', ') })}
        </p>
      )}
    </section>
  );
}
