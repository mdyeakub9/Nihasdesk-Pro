import type { ProductStatus } from './api';

/** Owner and Admin manage the catalog (docs/standards/permissions.md); the API checks it again. */
export const canManageCatalog = (role: string | undefined) => role === 'owner' || role === 'admin';

/** Design canvas "Products": only Active is coloured; Draft and Archived are told apart by their word. */
export const statusTone: Record<ProductStatus, 'success' | 'neutral'> = {
  active: 'success',
  draft: 'neutral',
  archived: 'neutral',
};
