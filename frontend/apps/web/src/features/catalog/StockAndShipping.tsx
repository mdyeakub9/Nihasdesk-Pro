import { cn, Label, Switch } from '@nihasdesk/ui';
import { useId } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { setForAllVariants, sharedValue, type FormValues } from './productForm';

const policies = ['deny', 'continue'] as const;

/** IDs for aria-describedby, skipping the parts not shown. */
const ids = (...parts: (string | false)[]) => parts.filter(Boolean).join(' ');

/**
 * Stock and shipping for the whole product (design canvas "Product editor"): each choice sets every
 * variant. When variants differ the section says so; a single variant changes under "More".
 */
export function StockAndShipping({ form }: { form: UseFormReturn<FormValues> }) {
  const { t } = useTranslation();
  const variants = useWatch({ control: form.control, name: 'variants' });
  const policy = sharedValue(variants, 'inventoryPolicy');
  const shipping = sharedValue(variants, 'requiresShipping');
  const policyHintId = useId();
  const policyDiffersId = useId();
  const shippingId = useId();
  const shippingHintId = useId();
  const shippingDiffersId = useId();

  return (
    <section aria-labelledby="product-stock" className="flex flex-col rounded-lg border bg-surface">
      <h2 id="product-stock" className="px-4.5 pt-4.5 pb-1.5 text-sm font-bold">
        {t('products.stockShipping.title')}
      </h2>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4.5 py-3">
        <div className="min-w-56 flex-1">
          <p className="text-sm font-semibold">{t('products.stockShipping.outOfStock')}</p>
          <p id={policyHintId} className="text-xs text-secondary-foreground">
            {t('products.stockShipping.outOfStockHint')}
          </p>
        </div>
        {policy === undefined && (
          <span id={policyDiffersId} className="text-xs text-muted-foreground">
            {t('products.differs')}
          </span>
        )}
        <div
          role="group"
          aria-label={t('products.fields.inventoryPolicy')}
          aria-describedby={ids(policyHintId, policy === undefined && policyDiffersId)}
          className="flex gap-0.5 rounded-lg bg-subtle p-0.5"
        >
          {policies.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={policy === value}
              onClick={() => setForAllVariants(form, 'inventoryPolicy', value)}
              className={cn(
                'h-7 rounded-md px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50',
                policy === value
                  ? 'bg-surface text-foreground shadow-sm'
                  : 'text-secondary-foreground hover:text-foreground',
              )}
            >
              {t(`products.policy.${value}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4.5 pt-3 pb-4">
        <div className="min-w-56 flex-1">
          <Label htmlFor={shippingId} className="font-semibold">
            {t('products.fields.requiresShipping')}
          </Label>
          <p id={shippingHintId} className="text-xs text-secondary-foreground">
            {t('products.stockShipping.shippingHint')}
          </p>
        </div>
        {shipping === undefined && (
          <span id={shippingDiffersId} className="text-xs text-muted-foreground">
            {t('products.differs')}
          </span>
        )}
        <Switch
          id={shippingId}
          checked={shipping === true}
          aria-describedby={ids(shippingHintId, shipping === undefined && shippingDiffersId)}
          onCheckedChange={(on) => setForAllVariants(form, 'requiresShipping', on)}
        />
      </div>
    </section>
  );
}
