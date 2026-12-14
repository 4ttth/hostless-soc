import Image from "next/image";
import type { CSSProperties } from "react";

/** Member face, ringed in their firefly hue. Without a photo: their initial inside that ring. */
export function Avatar({ name, url, hue, size = 32 }: { name: string; url: string | null; hue: string; size?: number }) {
  const ring = { "--hue": hue, width: size, height: size } as CSSProperties;
  return url ? (
    <span style={ring} className="relative block shrink-0 rounded-full p-[2px] [background:var(--hue)]">
      <Image src={url} alt="" width={size} height={size} unoptimized className="size-full rounded-full object-cover" />
    </span>
  ) : (
    <span
      style={ring}
      className="flex shrink-0 items-center justify-center rounded-full border-2 border-(--hue) text-xs font-semibold text-ink [background:color-mix(in_oklab,var(--hue)_14%,transparent)]"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
