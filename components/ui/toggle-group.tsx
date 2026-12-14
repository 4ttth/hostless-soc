"use client";

import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function ToggleGroup({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return <ToggleGroupPrimitive.Root data-slot="toggle-group" className={cn("grid gap-2", className)} {...props} />;
}

/** Large selectable tiles (≥ 44pt). Selected = lime edge + lime text, never colour alone (aria-checked). */
export function ToggleGroupItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "flex min-h-14 items-center gap-2.5 rounded-2xl border border-border px-4 text-left text-sm font-semibold transition-colors duration-200 ease-(--ease-flow) hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary-ink [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}
