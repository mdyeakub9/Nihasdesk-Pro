import type { UseFormReturn } from 'react-hook-form';
import type { InventoryPolicy, ProductStatus } from './api';

export const maxOptions = 3;
export const maxVariants = 100;

/** One variant as the editor holds it: every number is the text the team typed. */
export type VariantForm = {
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
  inventoryPolicy: InventoryPolicy;
  weightGrams: string;
  requiresShipping: boolean;
  currency: string;
  /** A photo ID, or empty for the main photo. */
  imageId: string;
};

export type FormValues = {
  title: string;
  description: string;
  status: ProductStatus;
  productType: string;
  category: string;
  vendor: string;
  tags: string;
  optionNames: { name: string }[];
  variants: VariantForm[];
};

export const emptyVariant = (): VariantForm => ({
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

export const optionKeys = ['option1', 'option2', 'option3'] as const;

/** The settings the editor can set for every variant at once. */
export type SharedSetting = 'trackInventory' | 'inventoryPolicy' | 'requiresShipping';

/** The value every variant has, or undefined when they differ. */
export function sharedValue<K extends SharedSetting>(
  variants: VariantForm[],
  key: K,
): VariantForm[K] | undefined {
  const first = variants[0]?.[key];
  return variants.every((v) => v[key] === first) ? first : undefined;
}

export function setForAllVariants<K extends SharedSetting>(
  form: UseFormReturn<FormValues>,
  key: K,
  value: VariantForm[K],
) {
  form.getValues('variants').forEach((_, index) => {
    const path: `variants.${number}.${SharedSetting}` = `variants.${index}.${key}`;
    form.setValue(path, value, { shouldDirty: true });
  });
}
