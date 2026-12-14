import { formatters } from "@/lib/time";
import { cn } from "@/lib/utils";

/** "DEC / 28" (or "SAT / 20") calendar tile. The lime variant marks the next meetup. */
export function DateTile({
  at,
  variant = "default",
  label = "month",
  size = "md",
  className,
}: {
  at: number;
  variant?: "default" | "next";
  label?: "month" | "weekday";
  size?: "sm" | "md";
  className?: string;
}) {
  const top = (label === "month" ? formatters.monthShort : formatters.weekdayShort).format(at).toUpperCase();
  return (
    <span
      className={cn(
        "flex shrink-0 flex-col items-center justify-center rounded-xl border leading-none",
        size === "sm" ? "w-11 py-1.5" : "w-14 py-2",
        variant === "next" ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground",
        className,
      )}
    >
      <span className={cn("text-[0.625rem] font-semibold tracking-wide", variant === "next" ? "" : "text-muted-foreground")}>{top}</span>
      <span className={cn("tabular font-semibold", size === "sm" ? "mt-0.5 text-lg" : "mt-1 text-[1.375rem]")}>{formatters.day.format(at)}</span>
    </span>
  );
}
