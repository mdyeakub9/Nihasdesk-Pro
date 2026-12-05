import { Button, cn, FieldError, Input, Label, Select, Switch } from '@nihasdesk/ui';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { Fragment, useId, useState } from 'react';
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegisterReturn,
  type UseFormReturn,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { ProductImage } from './api';
import { Field, Section, TextField } from './EditorParts';
import { displayMoney, parseMoney } from './money';
import { ProductThumb } from './ProductImages';
import {
  emptyVariant,
  maxOptions,
  maxVariants,
  optionKeys,
  setForAllVariants,
  sharedValue,
  type FormValues,
  type VariantForm,
} from './productForm';

type StockStatus = 'inStock' | 'outOfStock' | 'keepsSelling' | 'onSale';

/** What the AI can do with the variant, by the server's rule (ProductVariant.Available). */
function stockStatus(v: VariantForm): StockStatus {
  if (!v.trackInventory) return 'onSale';
  if (Number(v.stock.trim() || '0') > 0) return 'inStock';
  return v.inventoryPolicy === 'continue' ? 'keepsSelling' : 'outOfStock';
}

const statusClass: Record<StockStatus, string> = {
  inStock: 'text-success-foreground',
  onSale: 'text-success-foreground',
  keepsSelling: 'text-warning-foreground',
  outOfStock: 'text-destructive',
};

/** "Black / M"; "Standard" for the one version of a product without options; else "Variant 2". */
function variantName(v: VariantForm, optionCount: number, index: number, total: number, t: TFunction) {
  const name = optionKeys
    .slice(0, optionCount)
    .map((key) => v[key].trim())
    .filter(Boolean)
    .join(' / ');
  if (name) return name;
  return optionCount === 0 && total === 1
    ? t('products.variantTable.standard')
    : t('products.variantNumber', { number: index + 1 });
}

/** Price minus cost, and that as a share of the price: "€44.00 · 49%". Shown to the team only. */
function marginOf(v: VariantForm, language: string) {
  const price = parseMoney(v.price);
  const cost = parseMoney(v.cost);
  if (typeof price !== 'number' || typeof cost !== 'number' || price <= 0) return '—';
  const share = new Intl.NumberFormat(language, { style: 'percent' }).format((price - cost) / price);
  return `${displayMoney(price - cost, v.currency, language)} · ${share}`;
}

/** Errors on fields that live in the "More" row: that row opens so the team sees them. */
function detailsHaveErrors(e: FieldErrors<VariantForm> | undefined) {
  return Boolean(
    e && (e.option1 || e.option2 || e.option3 || e.cost || e.currency || e.barcode || e.weightGrams),
  );
}

/** An input inside the table: named by its column and the variant ("Price of Black"). */
function CellInput({
  label,
  error,
  registration,
  className,
  inputMode,
  placeholder,
}: {
  label: string;
  error?: string | undefined;
  registration: UseFormRegisterReturn;
  className: string;
  inputMode?: 'decimal' | 'numeric';
  placeholder?: string;
}) {
  const errorId = useId();
  return (
    <div className="flex flex-col gap-1">
      <Input
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        inputMode={inputMode}
        placeholder={placeholder}
        className={cn('h-8', className)}
        {...registration}
      />
      {error && (
        <FieldError id={errorId} className="max-w-36">
          {error}
        </FieldError>
      )}
    </div>
  );
}

/**
 * Options and variants (design canvas "Product editor"): each option with the values in use, then
 * one table row per variant with what changes most (SKU, stock, price). "More" opens the rest. The
 * Track stock switch sets every variant at once.
 */
export function ProductVariants({
  form,
  photos,
  manage,
}: {
  form: UseFormReturn<FormValues>;
  photos: ProductImage[];
  manage: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const options = useFieldArray({ control: form.control, name: 'optionNames' });
  const variants = useFieldArray({ control: form.control, name: 'variants' });
  const optionNames = useWatch({ control: form.control, name: 'optionNames' });
  const watched = useWatch({ control: form.control, name: 'variants' });
  const errors = form.formState.errors;
  const trackId = useId();
  const trackHintId = useId();
  // Rows whose "More" is open, by position. Members see every row open (they cannot change anything).
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const tracked = sharedValue(watched, 'trackInventory');

  const toggle = (index: number) =>
    setOpen((rows) => {
      const next = new Set(rows);
      if (!next.delete(index)) next.add(index);
      return next;
    });

  const addVariant = () => {
    const index = variants.fields.length;
    variants.append(emptyVariant(), { shouldFocus: false });
    // A new variant needs its option values, which live under "More".
    setOpen((rows) => new Set(rows).add(index));
  };

  const removeVariant = (index: number) => {
    variants.remove(index);
    setOpen((rows) => new Set([...rows].filter((r) => r !== index).map((r) => (r > index ? r - 1 : r))));
  };

  /** The variants' values move up with the names, so "M" stays under "Size". */
  const removeOption = (index: number) => {
    form.getValues('variants').forEach((v, row) => {
      const values = optionKeys.map((key) => v[key]);
      values.splice(index, 1);
      values.push('');
      optionKeys.forEach((key, o) =>
        form.setValue(`variants.${row}.${key}`, values[o] ?? '', { shouldDirty: true }),
      );
    });
    options.remove(index);
  };

  return (
    <Section
      id="product-variants"
      title={t('products.sections.variants', { count: variants.fields.length })}
      action={
        <div className="flex items-center gap-2.5">
          {tracked === undefined && (
            <span id={trackHintId} className="text-xs text-muted-foreground">
              {t('products.differs')}
            </span>
          )}
          <Label htmlFor={trackId} className="font-semibold">
            {t('products.fields.trackInventory')}
          </Label>
          <Switch
            id={trackId}
            checked={tracked === true}
            aria-describedby={tracked === undefined ? trackHintId : undefined}
            onCheckedChange={(on) => setForAllVariants(form, 'trackInventory', on)}
          />
        </div>
      }
    >
      <div className="flex flex-col gap-2.5">
        {options.fields.length === 0 && (
          <p className="text-sm text-secondary-foreground">{t('products.noOptions')}</p>
        )}
        {options.fields.map((option, index) => {
          const key = optionKeys[index] ?? 'option1';
          const values = [...new Set(watched.map((v) => v[key].trim()).filter(Boolean))];
          const error = errors.optionNames?.[index]?.name?.message;
          const errorId = `option-${option.id}-error`;
          return (
            <div key={option.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label={t('products.fields.optionName', { number: index + 1 })}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  placeholder={t('products.variantTable.optionPlaceholder')}
                  className="h-8 w-40 font-semibold"
                  {...form.register(`optionNames.${index}.name`)}
                />
                {values.length > 0 ? (
                  <ul
                    aria-label={t('products.variantTable.values', { number: index + 1 })}
                    className="flex min-w-40 flex-1 flex-wrap gap-1.5"
                  >
                    {values.map((value) => (
                      <li
                        key={value}
                        className="rounded-full border bg-subtle/60 px-2.5 py-0.5 text-xs font-medium"
                      >
                        {value}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="min-w-40 flex-1 text-xs text-muted-foreground">
                    {t('products.variantTable.noValues')}
                  </span>
                )}
                {manage && (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label={t('products.removeOption', { number: index + 1 })}
                    onClick={() => removeOption(index)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
              {error && <FieldError id={errorId}>{error}</FieldError>}
            </div>
          );
        })}
        {manage && options.fields.length < maxOptions && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() => options.append({ name: '' })}
          >
            <Plus aria-hidden="true" />
            {t('products.addOption')}
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-160 text-left text-sm">
          <caption className="sr-only">{t('products.variantTable.caption')}</caption>
          <thead className="border-b bg-subtle/50 text-xs text-secondary-foreground">
            <tr>
              <th scope="col" className="py-2 pr-2 pl-3 font-semibold">
                {t('products.variantTable.columns.variant')}
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                {t('products.fields.sku')}
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                {t('products.variantTable.columns.stock')}
              </th>
              <th scope="col" className="px-2 py-2 font-semibold">
                {t('products.variantTable.columns.status')}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {t('products.fields.price')}
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                {t('products.variantTable.columns.compareAt')}
              </th>
              <th scope="col" className="py-2 pr-2">
                <span className="sr-only">{t('products.variantTable.columns.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {variants.fields.map((field, index) => {
              const v = watched[index] ?? emptyVariant();
              const e = errors.variants?.[index];
              const name = variantName(v, optionNames.length, index, variants.fields.length, t);
              const status = stockStatus(v);
              const expanded = !manage || open.has(index) || detailsHaveErrors(e);
              const detailsId = `variant-${field.id}-details`;
              const shown = photos.find((p) => p.id === v.imageId) ?? photos[0];
              return (
                <Fragment key={field.id}>
                  <tr className="border-t first:border-t-0">
                    <td className="py-2.5 pr-2 pl-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ProductThumb url={shown?.thumbnailUrl ?? null} className="size-9 rounded-lg" />
                        <span className="truncate font-semibold">{name}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <CellInput
                        label={t('products.variantTable.skuOf', { name })}
                        error={e?.sku?.message}
                        className="w-28"
                        registration={form.register(`variants.${index}.sku`)}
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      {v.trackInventory ? (
                        <CellInput
                          label={t('products.variantTable.stockOf', { name })}
                          error={e?.stock?.message}
                          inputMode="numeric"
                          className="w-16"
                          registration={form.register(`variants.${index}.stock`)}
                        />
                      ) : (
                        <span className="text-xs whitespace-nowrap text-muted-foreground">
                          {t('products.notTracked')}
                        </span>
                      )}
                    </td>
                    <td
                      className={cn(
                        'px-2 py-2.5 text-xs font-semibold whitespace-nowrap',
                        statusClass[status],
                      )}
                    >
                      {t(`products.variantTable.status.${status}`)}
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex justify-end">
                        <CellInput
                          label={t('products.variantTable.priceOf', { name })}
                          error={e?.price?.message}
                          inputMode="decimal"
                          className="w-20 text-right"
                          registration={form.register(`variants.${index}.price`)}
                        />
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="flex justify-end">
                        <CellInput
                          label={t('products.variantTable.compareAtOf', { name })}
                          error={e?.compareAtPrice?.message}
                          inputMode="decimal"
                          placeholder="—"
                          className="w-20 text-right"
                          registration={form.register(`variants.${index}.compareAtPrice`)}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 pr-2">
                      {manage && (
                        <div className="flex justify-end gap-0.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            aria-expanded={expanded}
                            aria-controls={expanded ? detailsId : undefined}
                            aria-label={t('products.variantTable.more', { name })}
                            onClick={() => toggle(index)}
                          >
                            <ChevronDown
                              aria-hidden="true"
                              className={cn('transition-transform', expanded && 'rotate-180')}
                            />
                          </Button>
                          {variants.fields.length > 1 && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              aria-label={t('products.variantTable.remove', { name })}
                              onClick={() => removeVariant(index)}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                  {expanded && (
                    <tr>
                      <td colSpan={7} className="px-3 pb-3">
                        <div
                          id={detailsId}
                          role="group"
                          aria-label={t('products.variantTable.details', { name })}
                          className="grid gap-3 rounded-lg border bg-subtle/50 p-3 sm:grid-cols-2 lg:grid-cols-4"
                        >
                          {optionNames.map((option, o) => (
                            <TextField
                              key={o}
                              label={option.name.trim() || t('products.fields.optionName', { number: o + 1 })}
                              error={e?.[optionKeys[o] ?? 'option1']?.message}
                              registration={form.register(`variants.${index}.${optionKeys[o] ?? 'option1'}`)}
                            />
                          ))}
                          <TextField
                            label={t('products.variantTable.cost')}
                            hint={t('products.variantTable.costHint')}
                            error={e?.cost?.message}
                            inputMode="decimal"
                            registration={form.register(`variants.${index}.cost`)}
                          />
                          <Field label={t('products.variantTable.margin')}>
                            {(id) => (
                              <Input
                                id={id}
                                readOnly
                                value={marginOf(v, language)}
                                className="bg-subtle text-secondary-foreground"
                              />
                            )}
                          </Field>
                          <TextField
                            label={t('products.fields.barcode')}
                            error={e?.barcode?.message}
                            registration={form.register(`variants.${index}.barcode`)}
                          />
                          <TextField
                            label={t('products.fields.weight')}
                            error={e?.weightGrams?.message}
                            inputMode="numeric"
                            registration={form.register(`variants.${index}.weightGrams`)}
                          />
                          <TextField
                            label={t('products.fields.currency')}
                            error={e?.currency?.message}
                            registration={form.register(`variants.${index}.currency`)}
                          />
                          <Field label={t('products.fields.inventoryPolicy')}>
                            {(id) => (
                              <Controller
                                control={form.control}
                                name={`variants.${index}.inventoryPolicy`}
                                render={({ field }) => (
                                  <Select
                                    id={id}
                                    value={field.value}
                                    onValueChange={field.onChange}
                                    options={[
                                      { value: 'deny', label: t('products.policy.deny') },
                                      { value: 'continue', label: t('products.policy.continue') },
                                    ]}
                                  />
                                )}
                              />
                            )}
                          </Field>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:col-span-2">
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <input
                                type="checkbox"
                                className="size-4"
                                {...form.register(`variants.${index}.trackInventory`)}
                              />
                              {t('products.fields.trackInventory')}
                            </label>
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <input
                                type="checkbox"
                                className="size-4"
                                {...form.register(`variants.${index}.requiresShipping`)}
                              />
                              {t('products.fields.requiresShipping')}
                            </label>
                          </div>
                          {photos.length > 0 && (
                            <div className="sm:col-span-2">
                              <VariantPhoto
                                photos={photos}
                                control={form.control}
                                name={`variants.${index}.imageId`}
                              />
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      {manage && variants.fields.length < maxVariants && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={addVariant}>
          <Plus aria-hidden="true" />
          {t('products.addVariant')}
        </Button>
      )}
    </Section>
  );
}

/** Which photo a card shows for this variant: its own, or the product's main photo (ADR 0032 §2). */
function VariantPhoto({
  photos,
  control,
  name,
}: {
  photos: ProductImage[];
  control: Control<FormValues>;
  name: `variants.${number}.imageId`;
}) {
  const { t } = useTranslation();
  return (
    <Field label={t('products.fields.photo')}>
      {(id) => (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Select
              id={id}
              value={field.value}
              onValueChange={field.onChange}
              options={[
                { value: '', label: t('products.images.useMain') },
                ...photos.map((photo, index) => ({
                  value: photo.id,
                  label: t('products.images.photoNumber', { number: index + 1 }),
                })),
              ]}
            />
          )}
        />
      )}
    </Field>
  );
}
