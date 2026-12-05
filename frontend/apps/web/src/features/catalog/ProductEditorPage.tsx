import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, FieldError, Input, Label, NativeSelect, Textarea } from '@nihasdesk/ui';
import { Plus, Trash2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useFieldArray, useForm, useWatch, type UseFormRegisterReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { z } from 'zod';
import { authErrorMessage } from '../auth/errors';
import { useSession } from '../session/useSession';
import {
  fieldErrors,
  productStatuses,
  useProduct,
  useSaveProduct,
  imageSrc,
  type Product,
  type ProductImage,
  type ProductInput,
} from './api';
import { moneyInput, parseMoney } from './money';
import { ProductImages } from './ProductImages';
import { ProductPreview } from './ProductPreview';
import { canManageCatalog, statusTone } from './roles';

const maxOptions = 3;
const maxVariants = 100;

type VariantForm = {
  id?: string | undefined;
  option1: string;
  option2: string;
  option3: string;
  sku: string;
  barcode: string;
  price: string;
  compareAtPrice: string;
  cost: string;
  trackInventory: boolean;
  stock: string;
  inventoryPolicy: 'deny' | 'continue';
  weightGrams: string;
  requiresShipping: boolean;
  currency: string;
  /** A photo ID, or empty for the main photo. */
  imageId: string;
};

type FormValues = {
  title: string;
  description: string;
  status: (typeof productStatuses)[number];
  productType: string;
  category: string;
  vendor: string;
  tags: string;
  optionNames: { name: string }[];
  variants: VariantForm[];
};

const emptyVariant = (): VariantForm => ({
  option1: '',
  option2: '',
  option3: '',
  sku: '',
  barcode: '',
  price: '',
  compareAtPrice: '',
  cost: '',
  trackInventory: false,
  stock: '',
  inventoryPolicy: 'deny',
  weightGrams: '',
  requiresShipping: true,
  currency: 'EUR',
  imageId: '',
});

function toForm(product: Product | undefined): FormValues {
  if (!product) {
    return {
      title: '',
      description: '',
      status: 'active',
      productType: '',
      category: '',
      vendor: '',
      tags: '',
      optionNames: [],
      variants: [emptyVariant()],
    };
  }

  return {
    title: product.title,
    description: product.description ?? '',
    status: product.status,
    productType: product.productType ?? '',
    category: product.category ?? '',
    vendor: product.vendor ?? '',
    tags: product.tags.join(', '),
    optionNames: product.optionNames.map((name) => ({ name })),
    variants: product.variants.map((v) => ({
      id: v.id,
      option1: v.option1 ?? '',
      option2: v.option2 ?? '',
      option3: v.option3 ?? '',
      sku: v.sku ?? '',
      barcode: v.barcode ?? '',
      price: moneyInput(v.price),
      compareAtPrice: moneyInput(v.compareAtPrice),
      cost: moneyInput(v.cost),
      trackInventory: v.trackInventory,
      stock: v.stock === null ? '' : String(v.stock),
      inventoryPolicy: v.inventoryPolicy,
      weightGrams: v.weightGrams === null ? '' : String(v.weightGrams),
      requiresShipping: v.requiresShipping,
      currency: v.currency,
      imageId: v.imageId ?? '',
    })),
  };
}

const text = (value: string) => value.trim() || null;
const integer = (value: string) => (value.trim() ? Number(value) : null);

/** `photos` are the saved photo IDs now: one deleted since the form opened goes back to the main photo. */
function toInput(values: FormValues, photos: ReadonlySet<string>): ProductInput {
  const optionNames = values.optionNames.map((o) => o.name.trim()).filter(Boolean);
  return {
    title: values.title.trim(),
    description: text(values.description),
    status: values.status,
    productType: text(values.productType),
    category: text(values.category),
    vendor: text(values.vendor),
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    optionNames,
    variants: values.variants.map((v) => ({
      ...(v.id ? { id: v.id } : {}),
      sku: text(v.sku),
      barcode: text(v.barcode),
      option1: optionNames.length > 0 ? text(v.option1) : null,
      option2: optionNames.length > 1 ? text(v.option2) : null,
      option3: optionNames.length > 2 ? text(v.option3) : null,
      price: parseMoney(v.price) ?? 0,
      compareAtPrice: parseMoney(v.compareAtPrice) ?? null,
      cost: parseMoney(v.cost) ?? null,
      currency: v.currency.trim().toUpperCase() || 'EUR',
      trackInventory: v.trackInventory,
      stock: v.trackInventory ? (integer(v.stock) ?? 0) : null,
      inventoryPolicy: v.inventoryPolicy,
      weightGrams: integer(v.weightGrams),
      requiresShipping: v.requiresShipping,
      imageId: v.imageId && photos.has(v.imageId) ? v.imageId : null,
    })),
  };
}

function Field({
  label,
  error,
  hint,
  children,
  id,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  id?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={fieldId}>{label}</Label>
      {children(fieldId, hintId)}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}

function TextField({
  label,
  error,
  registration,
  type = 'text',
  inputMode,
}: {
  label: string;
  error?: string | undefined;
  registration: UseFormRegisterReturn;
  type?: string;
  inputMode?: 'decimal' | 'numeric';
}) {
  return (
    <Field label={label} error={error}>
      {(id) => (
        <Input
          id={id}
          type={type}
          inputMode={inputMode}
          aria-invalid={error ? true : undefined}
          {...registration}
        />
      )}
    </Field>
  );
}

/** "now", "2 minutes ago", "yesterday", "37 days ago", in the UI language. */
function savedWhen(iso: string, language: string, now = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'auto' });
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['year', 365 * 86_400],
    ['month', 30 * 86_400],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(0, 'second');
}

/** A bordered section with a heading (design canvas "Product editor"), and an optional action. */
function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-lg border p-4.5">
      <div className="flex items-center gap-3">
        <h2 id={id} className="flex-1 text-sm font-bold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Product editor (ADR 0018, design canvas "Product editor"): photos, details and variants, with the card preview, organisation and status beside them. */
export function ProductEditorPage() {
  const { t } = useTranslation();
  const { productId } = useParams();
  const { data: product, isPending, isError } = useProduct(productId);

  if (productId && isPending) return <div aria-busy="true" className="flex-1" />;
  if (productId && (isError || !product)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <h1 className="text-base font-semibold">{t('products.notFound')}</h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/products">{t('products.back')}</Link>
        </Button>
      </div>
    );
  }

  // Keyed so a saved product reloads the form with what the server stored.
  return <ProductForm key={product?.updatedAt ?? 'new'} product={product} />;
}

function ProductForm({ product }: { product: Product | undefined }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const { data: session } = useSession();
  const manage = canManageCatalog(session?.role);
  const save = useSaveProduct(product?.id);

  const money = (required: boolean) =>
    z.string().refine((value) => {
      const cents = parseMoney(value);
      return cents !== undefined && (!required || cents !== null);
    }, t('products.errors.money'));
  const whole = z
    .string()
    .refine((value) => !value.trim() || /^-?\d{1,9}$/.test(value.trim()), t('products.errors.whole'));
  const schema = z.object({
    title: z.string().trim().min(1, t('products.errors.title')).max(255),
    description: z.string().max(10_000),
    status: z.enum(productStatuses),
    productType: z.string().max(100),
    category: z.string().max(255),
    vendor: z.string().max(100),
    tags: z.string().max(2600),
    optionNames: z
      .array(z.object({ name: z.string().trim().min(1, t('products.errors.optionName')).max(50) }))
      .max(maxOptions),
    variants: z
      .array(
        z.object({
          id: z.string().optional(),
          option1: z.string().max(100),
          option2: z.string().max(100),
          option3: z.string().max(100),
          sku: z.string().max(64),
          barcode: z.string().max(64),
          price: money(true),
          compareAtPrice: money(false),
          cost: money(false),
          trackInventory: z.boolean(),
          stock: whole,
          inventoryPolicy: z.enum(['deny', 'continue']),
          weightGrams: whole,
          requiresShipping: z.boolean(),
          currency: z.string().regex(/^[A-Za-z]{3}$/, t('products.errors.currency')),
          imageId: z.string(),
        }),
      )
      .min(1)
      .max(maxVariants),
  });

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm(product) });
  const options = useFieldArray({ control: form.control, name: 'optionNames' });
  const variants = useFieldArray({ control: form.control, name: 'variants' });
  const optionNames = useWatch({ control: form.control, name: 'optionNames' });
  const watchedVariants = useWatch({ control: form.control, name: 'variants' });
  const title = useWatch({ control: form.control, name: 'title' });
  const errors = form.formState.errors;
  const photos = (product?.images ?? []).filter((i) => i.status === 'saved');
  const savedPhotos = new Set(photos.map((i) => i.id));

  const submit = form.handleSubmit((values) =>
    save.mutate(toInput(values, savedPhotos), {
      onSuccess: (saved) => {
        if (!product) void navigate(`/products/${saved.id}`, { replace: true });
      },
    }),
  );
  const serverErrors = fieldErrors(save.error);

  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 md:px-7">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <nav aria-label={t('products.breadcrumb')} className="shrink-0">
            <Link
              to="/products"
              className="text-sm font-medium text-secondary-foreground hover:text-foreground"
            >
              {t('nav.products')}
            </Link>
          </nav>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <h1 className="truncate text-base font-bold">{product?.title ?? t('products.new')}</h1>
          {product && (
            <Badge tone={statusTone[product.status]} className="shrink-0 rounded-full font-semibold">
              {t(`products.statuses.${product.status}`)}
            </Badge>
          )}
        </div>
        {product && (
          <span className="text-xs text-muted-foreground">
            {t('products.savedWhen', { when: savedWhen(product.updatedAt, language) })}
          </span>
        )}
        {manage && (
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!form.formState.isDirty || save.isPending}
              onClick={() => form.reset(toForm(product))}
            >
              {t('products.discard')}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {t('products.save')}
            </Button>
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex max-w-310 flex-col gap-4 px-4 pt-5 pb-10 md:px-7">
          {!manage && (
            <p role="note" className="text-sm text-secondary-foreground">
              {t('products.readOnly')}
            </p>
          )}
          {save.isSuccess && product && (
            <p role="status" className="text-sm text-success-foreground">
              {t('products.saved')}
            </p>
          )}
          {save.error && (
            <div
              role="alert"
              className="flex flex-col gap-1 rounded-lg border bg-warning px-4 py-3 text-sm text-warning-foreground"
            >
              <p>{serverErrors.length > 0 ? t('products.errors.server') : authErrorMessage(save.error, t)}</p>
              {serverErrors.length > 0 && (
                <ul className="list-disc pl-5">
                  {serverErrors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <fieldset disabled={!manage} className="min-w-0">
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
              <div className="flex min-w-0 flex-col gap-4">
                {product ? (
                  <ProductImages productId={product.id} images={product.images} manage={manage} />
                ) : (
                  <Section id="product-photos" title={t('products.images.titleNew')}>
                    <p className="text-sm text-secondary-foreground">{t('products.images.saveFirst')}</p>
                  </Section>
                )}

                <Section id="product-details" title={t('products.sections.details')}>
                  <TextField
                    label={t('products.fields.title')}
                    error={errors.title?.message}
                    registration={form.register('title')}
                  />
                  <Field
                    label={t('products.fields.description')}
                    error={errors.description?.message}
                    hint={t('products.descriptionHint')}
                  >
                    {(id, describedBy) => (
                      <Textarea
                        id={id}
                        rows={4}
                        aria-describedby={describedBy}
                        {...form.register('description')}
                      />
                    )}
                  </Field>
                  <TextField label={t('products.fields.category')} registration={form.register('category')} />
                </Section>

                <Section
                  id="product-options"
                  title={t('products.sections.options')}
                  action={
                    manage &&
                    options.fields.length < maxOptions && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => options.append({ name: '' })}
                      >
                        <Plus aria-hidden="true" />
                        {t('products.addOption')}
                      </Button>
                    )
                  }
                >
                  {options.fields.length === 0 && (
                    <p className="text-sm text-secondary-foreground">{t('products.noOptions')}</p>
                  )}
                  {options.fields.map((option, index) => (
                    <div key={option.id} className="flex items-end gap-2">
                      <div className="flex-1">
                        <TextField
                          label={t('products.fields.optionName', { number: index + 1 })}
                          error={errors.optionNames?.[index]?.name?.message}
                          registration={form.register(`optionNames.${index}.name`)}
                        />
                      </div>
                      {manage && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label={t('products.removeOption', { number: index + 1 })}
                          onClick={() => options.remove(index)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  ))}
                </Section>

                <Section
                  id="product-variants"
                  title={t('products.sections.variants', { count: variants.fields.length })}
                  action={
                    manage &&
                    variants.fields.length < maxVariants && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => variants.append(emptyVariant())}
                      >
                        <Plus aria-hidden="true" />
                        {t('products.addVariant')}
                      </Button>
                    )
                  }
                >
                  <ol className="flex flex-col gap-4">
                    {variants.fields.map((variant, index) => {
                      const e = errors.variants?.[index];
                      const tracked = watchedVariants[index]?.trackInventory ?? false;
                      return (
                        <li
                          key={variant.id}
                          aria-label={t('products.variantNumber', { number: index + 1 })}
                          className="flex flex-col gap-3 rounded-lg border p-4"
                        >
                          <div className="flex items-center gap-2">
                            <h3 className="flex-1 text-sm font-medium">
                              {t('products.variantNumber', { number: index + 1 })}
                            </h3>
                            {manage && variants.fields.length > 1 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                aria-label={t('products.removeVariant', { number: index + 1 })}
                                onClick={() => variants.remove(index)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                          {photos.length > 0 && (
                            <VariantPhoto
                              photos={photos}
                              selected={watchedVariants[index]?.imageId ?? ''}
                              registration={form.register(`variants.${index}.imageId`)}
                            />
                          )}
                          {optionNames.length > 0 && (
                            <div className="grid gap-3 md:grid-cols-3">
                              {optionNames.map((option, o) => (
                                <TextField
                                  key={o}
                                  label={option.name || t('products.fields.optionName', { number: o + 1 })}
                                  registration={form.register(
                                    `variants.${index}.option${(o + 1) as 1 | 2 | 3}`,
                                  )}
                                />
                              ))}
                            </div>
                          )}
                          <div className="grid gap-3 md:grid-cols-4">
                            <TextField
                              label={t('products.fields.price')}
                              error={e?.price?.message}
                              inputMode="decimal"
                              registration={form.register(`variants.${index}.price`)}
                            />
                            <TextField
                              label={t('products.fields.compareAtPrice')}
                              error={e?.compareAtPrice?.message}
                              inputMode="decimal"
                              registration={form.register(`variants.${index}.compareAtPrice`)}
                            />
                            <TextField
                              label={t('products.fields.cost')}
                              error={e?.cost?.message}
                              inputMode="decimal"
                              registration={form.register(`variants.${index}.cost`)}
                            />
                            <TextField
                              label={t('products.fields.currency')}
                              error={e?.currency?.message}
                              registration={form.register(`variants.${index}.currency`)}
                            />
                            <TextField
                              label={t('products.fields.sku')}
                              error={e?.sku?.message}
                              registration={form.register(`variants.${index}.sku`)}
                            />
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
                            <Field label={t('products.fields.inventoryPolicy')}>
                              {(id) => (
                                <NativeSelect
                                  id={id}
                                  className="h-9"
                                  {...form.register(`variants.${index}.inventoryPolicy`)}
                                >
                                  <option value="deny">{t('products.policy.deny')}</option>
                                  <option value="continue">{t('products.policy.continue')}</option>
                                </NativeSelect>
                              )}
                            </Field>
                          </div>
                          <div className="flex flex-wrap items-end gap-4">
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <input
                                type="checkbox"
                                className="size-4"
                                {...form.register(`variants.${index}.trackInventory`)}
                              />
                              {t('products.fields.trackInventory')}
                            </label>
                            {tracked && (
                              <div className="w-32">
                                <TextField
                                  label={t('products.fields.stock')}
                                  error={e?.stock?.message}
                                  inputMode="numeric"
                                  registration={form.register(`variants.${index}.stock`)}
                                />
                              </div>
                            )}
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <input
                                type="checkbox"
                                className="size-4"
                                {...form.register(`variants.${index}.requiresShipping`)}
                              />
                              {t('products.fields.requiresShipping')}
                            </label>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </Section>
              </div>

              <aside className="flex min-w-0 flex-col gap-4">
                <ProductPreview
                  title={title}
                  photoUrl={photos[0]?.thumbnailUrl ?? null}
                  optionCount={optionNames.length}
                  variants={watchedVariants}
                />
                <Section id="product-organize" title={t('products.sections.organize')}>
                  <TextField
                    label={t('products.fields.productType')}
                    registration={form.register('productType')}
                  />
                  <TextField label={t('products.fields.vendor')} registration={form.register('vendor')} />
                  <TextField label={t('products.fields.tags')} registration={form.register('tags')} />
                </Section>
                <Section id="product-status" title={t('products.fields.status')}>
                  <Field label={t('products.fields.status')} hint={t('products.statusHint')}>
                    {(id, describedBy) => (
                      <NativeSelect
                        id={id}
                        className="h-9"
                        aria-describedby={describedBy}
                        {...form.register('status')}
                      >
                        {productStatuses.map((status) => (
                          <option key={status} value={status}>
                            {t(`products.statuses.${status}`)}
                          </option>
                        ))}
                      </NativeSelect>
                    )}
                  </Field>
                  {product && (
                    <p className="text-xs text-muted-foreground">
                      {t('products.handle', { handle: product.handle })}
                    </p>
                  )}
                </Section>
              </aside>
            </div>
          </fieldset>
        </div>
      </div>
    </form>
  );
}

/** Which photo a card shows for this variant: its own, or the product's main photo (ADR 0032 §2). */
function VariantPhoto({
  photos,
  selected,
  registration,
}: {
  photos: ProductImage[];
  selected: string;
  registration: UseFormRegisterReturn;
}) {
  const { t } = useTranslation();
  const shown = photos.find((p) => p.id === selected) ?? photos[0];
  return (
    <div className="flex items-end gap-3">
      {shown?.thumbnailUrl && (
        <img
          src={imageSrc(shown.thumbnailUrl)}
          alt=""
          className="size-9 shrink-0 rounded-md border object-cover"
        />
      )}
      <div className="flex-1 md:max-w-xs">
        <Field label={t('products.fields.photo')}>
          {(id) => (
            <NativeSelect id={id} className="h-9" {...registration}>
              <option value="">{t('products.images.useMain')}</option>
              {photos.map((photo, index) => (
                <option key={photo.id} value={photo.id}>
                  {t('products.images.photoNumber', { number: index + 1 })}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
    </div>
  );
}
