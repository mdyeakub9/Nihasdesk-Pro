import {
  Badge,
  Button,
  cn,
  Input,
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  useScrolled,
} from '@nihasdesk/ui';
import { Package, Plus, Search, Upload } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useSession } from '../session/useSession';
import { productStatuses, useProducts, type ProductStatus, type ProductSummary } from './api';
import { formatMoney } from './money';
import { ProductThumb } from './ProductImages';
import { canManageCatalog, statusTone } from './roles';

type Filter = ProductStatus | 'all';
const filters: Filter[] = ['all', ...productStatuses];

function Price({ product }: { product: ProductSummary }) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? 'en';
  if (product.priceMin === null || !product.currency) return <span>—</span>;
  const min = formatMoney(product.priceMin, product.currency, language);
  return (
    <span>
      {product.priceMax !== null && product.priceMax !== product.priceMin
        ? `${min} – ${formatMoney(product.priceMax, product.currency, language)}`
        : min}
    </span>
  );
}

/** One tab's products for the search, 30 at a time (ADR 0018: the server searches). */
function ProductsTable({ filter, query }: { filter: Filter; query: string }) {
  const { t } = useTranslation();
  const products = useProducts(query, filter);
  const items = products.data?.pages.flatMap((page) => page.items) ?? [];

  if (products.isPending)
    return <div aria-busy="true" className="h-40 rounded-lg bg-subtle/50 motion-safe:animate-pulse" />;
  if (items.length === 0)
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border p-10 text-center">
        <Package className="size-8 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h2 className="text-base font-semibold">
          {query || filter !== 'all' ? t('products.noMatch') : t('products.empty.title')}
        </h2>
        {!query && filter === 'all' && (
          <p className="max-w-md text-sm text-secondary-foreground">{t('products.empty.text')}</p>
        )}
      </div>
    );

  return (
    <>
      <Table className="min-w-190">
        <caption className="sr-only">{t('nav.products')}</caption>
        <TableHeader sticky>
          <tr>
            <TableHead>{t('products.columns.product')}</TableHead>
            <TableHead>{t('products.columns.status')}</TableHead>
            <TableHead>{t('products.columns.stock')}</TableHead>
            <TableHead>{t('products.columns.variants')}</TableHead>
            <TableHead className="text-right">{t('products.columns.price')}</TableHead>
          </tr>
        </TableHeader>
        <tbody>
          {items.map((product) => (
            <TableRow key={product.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <ProductThumb url={product.thumbnailUrl} className="size-10 rounded-lg" />
                  <div className="min-w-0">
                    <Link to={`/products/${product.id}`} className="font-semibold hover:underline">
                      {product.title}
                    </Link>
                    <div className="truncate text-xs text-muted-foreground">
                      {[product.vendor, product.category ?? product.productType]
                        .filter(Boolean)
                        .join(' · ') || product.handle}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <Badge tone={statusTone[product.status]} className="rounded-full font-semibold">
                  {t(`products.statuses.${product.status}`)}
                </Badge>
              </TableCell>
              <TableCell
                className={cn(
                  'whitespace-nowrap',
                  product.stock === 0 ? 'font-medium text-destructive' : 'text-secondary-foreground',
                )}
              >
                {product.stock === null
                  ? t('products.notTracked')
                  : t('products.inStock', { count: product.stock })}
              </TableCell>
              <TableCell className="text-secondary-foreground">
                {t('products.variantCount', { count: product.variantCount })}
              </TableCell>
              <TableCell className="text-right whitespace-nowrap tabular-nums">
                <Price product={product} />
              </TableCell>
            </TableRow>
          ))}
        </tbody>
      </Table>
      {products.hasNextPage && (
        <div className="mt-2.5 flex justify-center">
          <Button
            variant="outline"
            size="sm"
            disabled={products.isFetchingNextPage}
            onClick={() => void products.fetchNextPage()}
          >
            {t('products.loadMore')}
          </Button>
        </div>
      )}
    </>
  );
}

/** Products (ADR 0018, design canvas "Products"): status tabs, search, and links to the editor and the CSV import. */
export function ProductsPage() {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const query = useDeferredValue(search.trim());
  const manage = canManageCatalog(session?.role);
  const { scrolled, onScroll, reset } = useScrolled();

  return (
    // The title, the tabs and the search stay put; only the rows scroll (redesign K).
    <div className="flex min-h-0 flex-1 flex-col">
      <Tabs
        className="flex min-h-0 flex-1 flex-col"
        value={filter}
        onValueChange={(value) => {
          setFilter(value as Filter);
          reset();
        }}
      >
        <header className="flex flex-col gap-3.5 px-4 pt-5 md:px-7">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-60 flex-1">
              <h1 className="text-xl font-bold tracking-tight">{t('nav.products')}</h1>
              <p className="mt-0.5 text-sm text-secondary-foreground">{t('products.intro')}</p>
            </div>
            {manage && (
              <>
                <Button asChild variant="outline">
                  <Link to="/products/import">
                    <Upload aria-hidden="true" />
                    {t('products.importCsv')}
                  </Link>
                </Button>
                <Button asChild>
                  <Link to="/products/new">
                    <Plus aria-hidden="true" />
                    {t('products.add')}
                  </Link>
                </Button>
              </>
            )}
          </div>
        </header>
        <div
          className={cn(
            'relative z-20 flex flex-col gap-3 bg-surface px-4 pt-3.5 pb-3 transition-shadow md:px-7',
            scrolled && 'shadow-float',
          )}
        >
          {/* The grey line is an inset shadow, so the chosen tab's line covers it (as on Orders). */}
          <TabsList
            aria-label={t('products.status')}
            className="flex flex-nowrap gap-4.5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]"
          >
            {filters.map((value) => (
              <TabsTrigger
                key={value}
                value={value}
                variant="underline"
                className="mb-0 h-9 font-semibold whitespace-nowrap"
              >
                {t(`products.statuses.${value}`)}
              </TabsTrigger>
            ))}
          </TabsList>
          <div className="relative max-w-90 min-w-0">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label={t('products.search')}
              placeholder={t('products.searchPlaceholder')}
              className="bg-subtle/50 pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {filters.map((value) => (
          <TabsContent
            key={value}
            value={value}
            className="min-h-0 flex-1 overflow-auto px-4 pb-7 md:px-7"
            onScroll={onScroll}
          >
            <ProductsTable filter={value} query={query} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
