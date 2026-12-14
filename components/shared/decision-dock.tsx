"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { slideUp } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * The one open decision, anchored where the thumb rests (Fitts's law): a question, one line of
 * context, an optional visual, and exactly two equal-size answers. "No" is as easy as "yes".
 */
export function DecisionDock({
  title,
  context,
  aside,
  note,
  secondary,
  primary,
  className,
  labelledBy = "decision-dock-title",
}: {
  title: ReactNode;
  context?: ReactNode;
  aside?: ReactNode;
  note?: ReactNode;
  secondary: { label: string; onClick: () => void; disabled?: boolean };
  primary: { label: string; onClick: () => void; disabled?: boolean; pending?: boolean };
  className?: string;
  labelledBy?: string;
}) {
  return (
    <motion.section
      variants={slideUp}
      initial="hidden"
      animate="show"
      exit="exit"
      aria-labelledby={labelledBy}
      className={cn("rounded-t-[24px] border border-b-0 border-border bg-popover px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]", className)}
    >
      <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong" />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id={labelledBy} className="text-sm font-semibold">
            {title}
          </h2>
          {context && <p className="mt-0.5 text-xs text-muted-foreground">{context}</p>}
        </div>
        {aside}
      </div>
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Button variant="outline" size="lg" onClick={secondary.onClick} disabled={secondary.disabled}>
          {secondary.label}
        </Button>
        <Button size="lg" onClick={primary.onClick} disabled={primary.disabled}>
          {primary.label}
        </Button>
      </div>
    </motion.section>
  );
}
