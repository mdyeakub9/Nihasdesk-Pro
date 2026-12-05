import { Badge, Button, cn } from '@nihasdesk/ui';
import { ArrowLeft, ArrowRight, ImagePlus, Package, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../lib/api';
import { imageSrc, imageTypes, maxImageBytes, maxImages, useProductImages, type ProductImage } from './api';

/** Server codes with their own message; anything else gets the general one. */
const knownErrors = [
  'catalog.image_too_large',
  'catalog.image_type_not_allowed',
  'catalog.too_many_images',
  'catalog.image_not_found',
] as const;

type Problem = { key: string; name?: string };

function problemOf(error: unknown): string {
  const code = error instanceof ApiError ? error.code : undefined;
  const known = knownErrors.find((k) => k === code);
  return known ? `products.images.errors.${known.slice('catalog.'.length)}` : 'products.images.errors.failed';
}

/**
 * The product's photos (PRD 4.6, ADR 0031 §12): up to 8, the first is the main photo. Uploading,
 * moving and deleting are saved at once. Order changes by dragging, or with the arrow buttons
 * (keyboard and touch). Owner and Admin only; members see the photos.
 */
export function ProductImages({
  productId,
  images,
  manage,
}: {
  productId: string;
  images: ProductImage[];
  manage: boolean;
}) {
  const { t } = useTranslation();
  const { upload, reorder, remove } = useProductImages(productId);
  const input = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [uploading, setUploading] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const free = maxImages - images.length;
  const busy = uploading > 0 || reorder.isPending || remove.isPending;

  /** One at a time, as many as there is room for; the server checks each file again (SEC-04). */
  const add = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const found: Problem[] = [];
    let room = free;
    const accepted: File[] = [];
    for (const file of files) {
      if (room <= 0) {
        found.push({ key: 'products.images.errors.too_many_images', name: file.name });
      } else if (!(imageTypes as readonly string[]).includes(file.type)) {
        found.push({ key: 'products.images.errors.image_type_not_allowed', name: file.name });
      } else if (file.size > maxImageBytes) {
        found.push({ key: 'products.images.errors.image_too_large', name: file.name });
      } else {
        accepted.push(file);
        room--;
      }
    }

    setProblems(found);
    setUploading(accepted.length);
    for (const file of accepted) {
      try {
        await upload.mutateAsync(file);
      } catch (error) {
        found.push({ key: problemOf(error), name: file.name });
        setProblems([...found]);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const ids = images.map((i) => i.id);
    const [id] = ids.splice(from, 1);
    if (id === undefined) return;
    ids.splice(to, 0, id);
    setProblems([]);
    reorder.mutate(ids, { onError: (error) => setProblems([{ key: problemOf(error) }]) });
  };

  const drop = (event: DragEvent, target: number) => {
    event.preventDefault();
    const from = images.findIndex((i) => i.id === dragged);
    setDragged(null);
    if (from >= 0) move(from, target);
  };

  return (
    <section
      aria-labelledby="product-photos"
      className="flex flex-col gap-3 rounded-lg border bg-surface p-4.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="product-photos" className="text-sm font-bold">
          {t('products.images.title', { count: images.length, max: maxImages })}
        </h2>
        <p className="min-w-60 flex-1 text-xs text-muted-foreground">{t('products.images.hint')}</p>
      </div>
      {manage && (
        <input
          ref={input}
          type="file"
          multiple
          accept={imageTypes.join(',')}
          className="sr-only"
          aria-label={t('products.images.choose')}
          onChange={(event) => void add(event)}
        />
      )}

      {uploading > 0 && (
        <p role="status" className="text-sm text-secondary-foreground">
          {t('products.images.uploading', { count: uploading })}
        </p>
      )}
      {problems.length > 0 && (
        <ul
          role="alert"
          className="flex list-disc flex-col gap-1 rounded-lg border bg-warning px-4 py-3 pl-8 text-sm text-warning-foreground"
        >
          {problems.map((p, i) => (
            <li key={i}>{p.name ? `${p.name}: ${t(p.key)}` : t(p.key)}</li>
          ))}
        </ul>
      )}
      {images.length === 0 && (
        <p className="text-sm text-secondary-foreground">{t('products.images.none')}</p>
      )}

      {/* Design canvas: the main photo is a big tile, the others follow; Add is the last tile. */}
      {(images.length > 0 || (manage && free > 0)) && (
        <ol className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {images.map((image, index) => {
            const label = t('products.images.photoNumber', { number: index + 1 });
            return (
              <li
                key={image.id}
                aria-label={label}
                draggable={manage && !busy}
                onDragStart={() => setDragged(image.id)}
                onDragEnd={() => setDragged(null)}
                onDragOver={(event) => manage && dragged && event.preventDefault()}
                onDrop={(event) => drop(event, index)}
                className={cn(
                  'flex min-w-0 flex-col gap-1.5',
                  index === 0 && 'col-span-2 row-span-2',
                  dragged === image.id && 'opacity-50',
                )}
              >
                <div className="relative aspect-square overflow-hidden rounded-lg border bg-subtle">
                  {image.thumbnailUrl ? (
                    <img
                      src={imageSrc(image.thumbnailUrl)}
                      alt={label}
                      draggable={false}
                      className="size-full object-cover"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center p-2 text-center text-xs text-secondary-foreground">
                      {t(`products.images.status.${image.status}`)}
                    </span>
                  )}
                  {index === 0 && (
                    <Badge className="absolute bottom-2 left-2 rounded-full bg-surface/90 font-semibold text-foreground">
                      {t('products.images.main')}
                    </Badge>
                  )}
                </div>
                {manage && (
                  <div className="flex flex-wrap items-center gap-0.5">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      disabled={busy || index === 0}
                      aria-label={t('products.images.moveLeft', { number: index + 1 })}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowLeft aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      disabled={busy || index === images.length - 1}
                      aria-label={t('products.images.moveRight', { number: index + 1 })}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowRight aria-hidden="true" />
                    </Button>
                    <span className="flex-1" />
                    {confirmDelete === image.id ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={busy}
                          onClick={() =>
                            remove.mutate(image.id, {
                              onSettled: () => setConfirmDelete(null),
                              onError: (error) => setProblems([{ key: problemOf(error) }]),
                            })
                          }
                        >
                          {t('products.images.confirmDelete')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setConfirmDelete(null)}
                        >
                          {t('team.cancel')}
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        disabled={busy}
                        aria-label={t('products.images.delete', { number: index + 1 })}
                        onClick={() => setConfirmDelete(image.id)}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {manage && free > 0 && (
            <li>
              <button
                type="button"
                disabled={busy}
                onClick={() => input.current?.click()}
                className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs font-semibold text-secondary-foreground hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <ImagePlus className="size-5" aria-hidden="true" />
                {t('products.images.add')}
              </button>
            </li>
          )}
        </ol>
      )}
    </section>
  );
}

/** The main photo's thumbnail in lists, or a placeholder of the same size. */
export function ProductThumb({ url, className = 'size-10' }: { url: string | null; className?: string }) {
  return url ? (
    <img
      src={imageSrc(url)}
      alt=""
      loading="lazy"
      className={cn('shrink-0 rounded-md border object-cover', className)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center rounded-md border bg-subtle', className)}
    >
      <Package className="size-4 text-muted-foreground" strokeWidth={1.5} />
    </span>
  );
}
