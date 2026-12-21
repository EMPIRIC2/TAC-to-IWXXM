'use client';

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from './utils';

/**
 * Function `Tabs`.
 */
function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn('flex flex-col gap-2', className)}
      {...props}
    />
  );
}

/**
 * Function `TabsList`.
 */
function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn('flex w-fit items-center justify-center', className)}
      {...props}
    />
  );
}

/**
 * Function `TabsTrigger`.
 */
function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "-ml-px inline-flex min-h-control flex-1 cursor-pointer items-center justify-center gap-1.5 border border-border bg-card px-4 text-nav font-medium whitespace-nowrap text-secondary-text transition-colors first:ml-0 focus-visible:z-10 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:z-[1] data-[state=active]:border-selected data-[state=active]:bg-selected data-[state=active]:font-semibold data-[state=active]:text-on-solid [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Function `TabsContent`.
 */
function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn('flex-1 outline-none', className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
