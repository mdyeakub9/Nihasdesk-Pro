import { zodResolver } from '@hookform/resolvers/zod';
import { Badge, Button, Select, Textarea } from '@nihasdesk/ui';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
  type Product,
  type ProductInput,
} from './api';
import { Field, Section, TextField } from './EditorParts';
import { moneyInput, parseMoney } from './money';
import { ProductImages } from './ProductImages';
import { ProductPreview } from './ProductPreview';
import { emptyVariant, maxOptions, maxVariants, type FormValues } from './productForm';
import { ProductVariants } from './ProductVariants';
import { canManageCatalog, statusDots, statusTone } from './roles';
import { StockAndShipping } from './StockAndShipping';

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

  // Design canvas: a light page with a white header bar and white section cards.
  return (
    <form noValidate onSubmit={submit} className="flex min-h-0 flex-1 flex-col bg-subtle/60">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-surface px-4 py-3 md:px-7">
        {/* At least 14rem, so on phones Saved and the buttons wrap to their own line instead of overlapping. */}
        <div className="flex min-w-56 flex-1 items-center gap-2">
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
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
        </div>
      </header>

      {/* relative: hidden inputs (Radix switches in a form, sr-only text) stay inside this scroll area
          instead of stretching the page. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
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

                <ProductVariants form={form} photos={photos} manage={manage} />
                <StockAndShipping form={form} />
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
                      <Controller
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                          <Select
                            id={id}
                            aria-describedby={describedBy}
                            value={field.value}
                            onValueChange={field.onChange}
                            options={productStatuses.map((status) => ({
                              value: status,
                              label: t(`products.statuses.${status}`),
                              description: t(`products.statusLines.${status}`),
                              dot: statusDots[status],
                            }))}
                          />
                        )}
                      />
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
