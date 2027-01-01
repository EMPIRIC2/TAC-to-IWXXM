import * as React from 'react';

import { cn } from './utils';

/**
 * Function `Card`.
 */
function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card"
      className={cn(
        'bg-card text-card-foreground flex flex-col gap-6 rounded-lg border shadow-none',
        className,
      )}
      {...props}
    />
  );
}

export { Card };
