import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Two actions pinned to the bottom of the screen, thumb-reachable. */
export function StickyActionBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 -mx-4 grid grid-cols-2 gap-2.5 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-0 sm:rounded-b-2xl",
        className,
      )}
    >
      {children}
    </div>
  );
}
