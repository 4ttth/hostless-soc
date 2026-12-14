// Class names shared by admin server and client components (a "use client" module can't export
// plain values to server components).

export const btn =
  "inline-flex items-center justify-center gap-1.5 rounded-full border border-seam px-3 py-1.5 text-xs font-medium transition-colors hover:border-seam-strong disabled:opacity-50";
export const btnPrimary =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-host px-3.5 py-1.5 text-xs font-semibold text-on-host disabled:opacity-50";
export const btnDanger =
  "inline-flex items-center justify-center gap-1.5 rounded-full bg-guard px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50";
export const table =
  "w-full min-w-max border-collapse text-left text-sm [&_td]:border-t [&_td]:border-seam [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:px-3 [&_th]:py-2 [&_th]:text-xs [&_th]:font-medium [&_th]:text-ink-3";
export const field = "rounded-xl border border-seam bg-ground px-3 py-1.5 text-sm focus:border-host-ink focus:outline-none";

export const ago = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return "never";
  const s = Math.round((now - Date.parse(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

export const num = (n: number) => n.toLocaleString("en-US");

/** "in 4m" for a future time, "due" once it has passed. */
export const until = (iso: string | null | undefined, now = Date.now()) => {
  if (!iso) return "due";
  const s = Math.round((Date.parse(iso) - now) / 1000);
  if (s <= 0) return "due";
  if (s < 60) return `in ${s}s`;
  if (s < 3600) return `in ${Math.round(s / 60)}m`;
  return `in ${Math.round(s / 3600)}h`;
};
