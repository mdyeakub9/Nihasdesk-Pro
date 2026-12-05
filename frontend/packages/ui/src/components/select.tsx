import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../lib/cn';

export type SelectOption = {
  value: string;
  label: string;
  /** A short line under the label, e.g. "Customers and the AI see it". */
  description?: string;
  /** Classes for a small dot before the label, e.g. `bg-success-foreground` for Active. */
  dot?: string;
};

type SelectProps = {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  /** Shown while nothing is chosen (value ""), unless an option has the value "". */
  placeholder?: string | undefined;
  id?: string | undefined;
  name?: string | undefined;
  disabled?: boolean | undefined;
  /** Classes for the closed field, e.g. a width. */
  className?: string | undefined;
  'aria-label'?: string | undefined;
  'aria-describedby'?: string | undefined;
  'aria-invalid'?: boolean | undefined;
};

// Radix keeps "" for "nothing chosen", so an option with the value "" travels under this name.
const EMPTY = '__empty__';
const toItem = (value: string) => (value === '' ? EMPTY : value);
const fromItem = (value: string) => (value === EMPTY ? '' : value);

function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn('mx-1 size-2 shrink-0 rounded-full', className)} />;
}

/**
 * Select (Radix): a field that opens a list of options. Arrow keys move, typing jumps to an option,
 * Enter picks, Escape closes, and screen readers hear a combobox with its options.
 *
 * It opens as the same card as the menus (ADR 0033, design canvas "Dropdowns"): white, 12px corners,
 * a soft shadow and 34px rows, with a brand check on the chosen option. Options can have a dot and a
 * short line under the label (canvas "Select: status"). Use it instead of a native <select>, whose
 * list the operating system draws.
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  id,
  name,
  disabled,
  className,
  ...aria
}: SelectProps) {
  const hasEmptyOption = options.some((option) => option.value === '');
  const selected = options.find((option) => option.value === value);

  return (
    <SelectPrimitive.Root
      value={value === '' && !hasEmptyOption ? '' : toItem(value)}
      onValueChange={(next) => onValueChange(fromItem(next))}
      disabled={disabled}
      name={name}
    >
      <SelectPrimitive.Trigger
        id={id}
        className={cn(
          'flex h-8 w-full min-w-0 items-center gap-2 rounded-md border bg-surface px-3 text-left text-sm font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive data-[placeholder]:font-normal data-[placeholder]:text-muted-foreground',
          className,
        )}
        {...aria}
      >
        <SelectPrimitive.Value placeholder={placeholder}>
          {selected && (
            <span className="flex min-w-0 items-center gap-1.5">
              {selected.dot && <Dot className={cn(selected.dot, 'mx-0')} />}
              <span className="truncate">{selected.label}</span>
            </span>
          )}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="ml-auto shrink-0 text-muted-foreground">
          <ChevronDown className="size-4" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-(--radix-select-content-available-height) max-w-80 min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border bg-surface p-1.5 text-sm text-foreground shadow-popover"
        >
          <SelectPrimitive.Viewport className="flex flex-col gap-px">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={toItem(option.value)}
                className={cn(
                  'flex shrink-0 cursor-default items-center gap-2.5 rounded-lg px-2.5 outline-none select-none data-[disabled]:text-disabled-foreground data-[highlighted]:bg-subtle',
                  option.description ? 'min-h-11 py-1.5' : 'h-8.5',
                )}
              >
                {option.dot && <Dot className={option.dot} />}
                <span className="flex min-w-0 flex-1 flex-col">
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  {option.description && (
                    <span className="text-2xs text-muted-foreground">{option.description}</span>
                  )}
                </span>
                <SelectPrimitive.ItemIndicator className="shrink-0 text-primary">
                  <Check className="size-4" aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
