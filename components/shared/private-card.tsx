import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A private surface: teal edge and a "Only you see this" line (reports, feedback, check-in). */
export function PrivateCard({
  label = "Private, only you see this",
  icon: Icon = ShieldCheck,
  children,
  className,
}: {
  label?: string;
  icon?: typeof ShieldCheck;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-private/45 bg-private/[0.06] p-4", className)}>
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-private uppercase">
        <Icon className="size-3.5" strokeWidth={2} aria-hidden />
        {label}
      </p>
      {children}
    </section>
  );
}
