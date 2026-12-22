'use client';

import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';

import { cn } from './utils';

/**
 * Function `Switch`.
 */
function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        // 52 by 28px as drawn; the ::after area makes the target 44px tall.
        'peer relative inline-flex h-[28px] w-[52px] shrink-0 cursor-pointer items-center rounded-lg border border-input transition-colors after:absolute after:inset-x-0 after:-inset-y-[9px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-success-solid data-[state=unchecked]:bg-switch-background',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'pointer-events-none block size-[20px] rounded-[1px] border border-input bg-card transition-transform data-[state=checked]:translate-x-[27px] data-[state=unchecked]:translate-x-[3px]',
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
