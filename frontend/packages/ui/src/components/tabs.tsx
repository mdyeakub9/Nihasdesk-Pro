import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export const Tabs = TabsPrimitive.Root;
export const TabsContent = TabsPrimitive.Content;

export function TabsList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List className={cn('inline-flex flex-wrap items-center gap-1', className)} {...props} />
  );
}

const variants = {
  /** Figma Tab: the selected tab gets the indigo "selected" surface. */
  pill: 'h-8 rounded-md px-3 hover:bg-subtle data-[state=active]:bg-selected data-[state=active]:text-selected-foreground',
  /** Design canvas: tabs on a panel's edge; the selected one is underlined in the brand colour. */
  underline:
    '-mb-px h-11 border-b-2 border-transparent px-0.5 hover:text-foreground data-[state=active]:border-primary data-[state=active]:font-semibold data-[state=active]:text-foreground',
} as const;

export function TabsTrigger({
  className,
  variant = 'pill',
  ...props
}: ComponentProps<typeof TabsPrimitive.Trigger> & { variant?: keyof typeof variants }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex items-center gap-2 text-sm font-medium text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
