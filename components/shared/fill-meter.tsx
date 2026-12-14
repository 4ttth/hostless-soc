import type { ReactNode } from "react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

/**
 * Goal-gradient meter: a bar plus a plain-language line ("1 more person and it's on").
 * The words always carry the state, so colour is never the only signal.
 */
export function FillMeter({
  value,
  target,
  label,
  tone = "primary",
  className,
  ariaLabel,
}: {
  value: number;
  target: number;
  label: ReactNode;
  tone?: "primary" | "neutral" | "attention" | "destructive";
  className?: string;
  ariaLabel?: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Progress value={pct} tone={tone} aria-label={ariaLabel ?? `${value} of ${target}`} />
      <p className="text-sm text-foreground">{label}</p>
    </div>
  );
}
