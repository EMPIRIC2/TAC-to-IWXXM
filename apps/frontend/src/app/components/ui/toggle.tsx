'use client';

/* eslint-disable react-refresh/only-export-components */
import * as React from 'react';
import * as TogglePrimitive from '@radix-ui/react-toggle';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from './utils';

const toggleVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 text-nav font-medium whitespace-nowrap text-secondary-text transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive data-[state=on]:border-selected data-[state=on]:bg-selected data-[state=on]:font-semibold data-[state=on]:text-on-solid [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border border-border bg-card',
      },
      size: {
        // Every size is at least 44px tall. [Corpus: tech-spec TR-U03]
        default: 'min-h-control min-w-control px-4',
        sm: 'min-h-control min-w-control px-3',
        lg: 'min-h-control min-w-control px-6',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

/**
 * Function `Toggle`.
 */
function Toggle({
  className,
  variant,
  size,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Toggle, toggleVariants };
