import type { ProductStatus } from './api';

/** Owner and Admin manage the catalog (docs/standards/permissions.md); the API checks it again. */
export const canManageCatalog = (role: string | undefined) => role === 'owner' || role === 'admin';

/** Design canvas "Products": only Active is coloured; Draft and Archived are told apart by their word. */
export const statusTone: Record<ProductStatus, 'success' | 'neutral'> = {
  active: 'success',
  draft: 'neutral',
  archived: 'neutral',
};

/** The dot before each status in the Status select (design canvas "Select: status"). */
export const statusDots: Record<ProductStatus, string> = {
  active: 'bg-success-foreground',
  draft: 'bg-muted-foreground',
  archived: 'bg-disabled-foreground',
};
