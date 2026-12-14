import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Loading placeholders shaped like the real content. Pulse stops under reduced motion. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" aria-hidden className={cn("rounded-xl bg-border/70 motion-safe:animate-pulse", className)} {...props} />;
}
