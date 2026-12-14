"use client";

import type { ReactNode } from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

/**
 * A bottom sheet with a title, optional description, and an optional visible Skip link
 * (optional steps always show Skip: IMPLEMENTATION-PLAN ethics guardrails).
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  onSkip,
  skipLabel = "Skip",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  onSkip?: () => void;
  skipLabel?: string;
  children: ReactNode;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={description ? undefined : undefined}>
        <DrawerHeader>
          <div className="flex items-baseline justify-between gap-3">
            <DrawerTitle>{title}</DrawerTitle>
            {onSkip && (
              <button
                type="button"
                onClick={onSkip}
                className="shrink-0 rounded-md text-sm font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {skipLabel}
              </button>
            )}
          </div>
          {description ? <DrawerDescription>{description}</DrawerDescription> : <DrawerDescription className="sr-only">{title}</DrawerDescription>}
        </DrawerHeader>
        {children}
      </DrawerContent>
    </Drawer>
  );
}
