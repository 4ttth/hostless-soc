"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Toasts enter from the bottom (thumb zone) in the Hostless palette. */
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      offset={88}
      mobileOffset={84}
      gap={8}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-border-strong !bg-popover !text-popover-foreground !font-sans !text-sm !shadow-none !gap-3 !px-4 !py-3",
          title: "!font-semibold",
          description: "!text-muted-foreground",
          actionButton: "!rounded-full !bg-primary !text-primary-foreground !font-semibold !h-8 !px-3.5 !text-sm",
          cancelButton: "!rounded-full !bg-transparent !text-muted-foreground",
        },
      }}
      {...props}
    />
  );
}
