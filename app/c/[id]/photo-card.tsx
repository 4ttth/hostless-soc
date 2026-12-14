"use client";

import { EyeOff } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchPhoto } from "@/app/actions/chat";
import { usePreloadedCards } from "./card-data";

/** Shows only the privacy-processed copy, served by a route that checks membership. */
export function PhotoCard({ photoId }: { photoId: string }) {
  const pre = usePreloadedCards().photos?.[photoId];
  const [src, setSrc] = useState<string | null>(pre?.src ?? null);
  const [meta, setMeta] = useState<{ blurred: number; width: number | null; height: number | null } | null>(pre ?? null);

  useEffect(() => {
    if (pre) return;
    let cancelled = false;
    fetchPhoto(photoId).then((photo) => {
      if (cancelled || !photo?.src) return;
      setMeta({ blurred: photo.blurred, width: photo.width, height: photo.height });
      setSrc(photo.src);
    });
    return () => {
      cancelled = true;
    };
  }, [photoId, pre]);

  return (
    <figure className="mt-2 max-w-md overflow-hidden rounded-2xl border border-seam">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- member-only route, not an optimizable asset
        <img
          src={src}
          alt="Shared photo with privacy blurring applied"
          width={meta?.width ?? undefined}
          height={meta?.height ?? undefined}
          className="h-auto w-full"
        />
      ) : (
        <div className="aspect-[3/2] w-full animate-pulse bg-raised" />
      )}
      {meta && meta.blurred > 0 && (
        <figcaption className="flex items-center gap-2 border-t border-seam px-3.5 py-2 text-xs text-ink-2">
          <EyeOff className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
          <span className="tabular">{meta.blurred}</span> face{meta.blurred === 1 ? "" : "s"} blurred for privacy
        </figcaption>
      )}
    </figure>
  );
}
