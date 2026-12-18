/* eslint-disable react-refresh/only-export-components */
import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from './utils';

const badgeVariants = cva(
  'inline-flex min-h-[1.714rem] w-fit min-w-[1.714rem] shrink-0 items-center justify-center gap-[0.429rem] overflow-hidden border px-[0.571rem] text-control font-semibold whitespace-nowrap aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-3',
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground [a&]:hover:bg-primary/90',
        secondary:
          'border-transparent bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/90',
        destructive:
          'border-transparent bg-destructive text-destructive-foreground [a&]:hover:bg-destructive/90',
        outline: 'text-foreground [a&]:hover:bg-accent',
        success: 'border-success-border bg-success-surface text-success-text',
        warning: 'border-warning-border bg-warning-surface text-warning-text',
        error: 'border-error-border bg-error-surface text-error-text',
        info: 'border-info-border bg-info-surface text-info-text',
        beta: 'min-h-0 min-w-0 border-warning-border bg-beta-fill px-[0.429rem] py-px text-tag text-beta-text',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

/**
 * Function `Badge`.
 */
function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : 'span';

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
