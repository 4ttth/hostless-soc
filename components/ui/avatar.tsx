"use client";

import { Avatar as AvatarPrimitive } from "radix-ui";
import type { ComponentProps, CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Member avatar ringed in their firefly hue; their initial when there is no photo. */
export function Avatar({
  name,
  src,
  hue,
  size = 32,
  className,
  ...props
}: Omit<ComponentProps<typeof AvatarPrimitive.Root>, "children"> & { name: string; src?: string | null; hue: string; size?: number }) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      style={{ "--hue": hue, width: size, height: size } as CSSProperties}
      className={cn("relative flex shrink-0 overflow-hidden rounded-full border-2 border-(--hue)", className)}
      {...props}
    >
      {src && <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback
        delayMs={src ? 400 : 0}
        className="flex size-full items-center justify-center text-[0.7rem] font-semibold text-foreground [background:color-mix(in_oklab,var(--hue)_16%,var(--background))]"
      >
        {name.slice(0, 1).toUpperCase()}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
