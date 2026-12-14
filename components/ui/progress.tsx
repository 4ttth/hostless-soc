"use client";

import { Progress as ProgressPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A thin bar. `tone` picks the fill: the host colour, the guard colour, or a neutral one. */
export function Progress({
  className,
  value,
  tone = "primary",
  ...props
}: ComponentProps<typeof ProgressPrimitive.Root> & { tone?: "primary" | "destructive" | "neutral" | "attention" }) {
  const fill = {
    primary: "bg-primary",
    destructive: "bg-destructive",
    neutral: "bg-subtle-foreground",
    attention: "bg-attention-line",
  }[tone];
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn("relative h-1.5 w-full overflow-hidden rounded-full bg-border", className)}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn("h-full rounded-full transition-[width] duration-700 ease-(--ease-flow)", fill)}
        style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }}
      />
    </ProgressPrimitive.Root>
  );
}
