"use client";

import { RotateCw, type LucideIcon } from "lucide-react";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { HostOrb } from "@/components/orb";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Empty state: icon (or the still host orb) + title + one helpful line + one action. */
export function EmptyState({
  icon: Icon,
  orb = false,
  title,
  body,
  action,
  className,
}: {
  /** A Lucide icon (client callers) or an already-rendered icon element (server pages can't pass functions). */
  icon?: LucideIcon | ReactElement;
  orb?: boolean;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      {orb ? (
        <HostOrb size={56} halo={false} still />
      ) : Icon ? (
        <span className="flex size-12 items-center justify-center rounded-2xl border border-border text-primary-ink">
          {isValidElement(Icon) ? Icon : <Icon className="size-5" strokeWidth={1.75} aria-hidden />}
        </span>
      ) : null}
      <h2 className="text-[1.0625rem] font-semibold tracking-tight">{title}</h2>
      {body && <p className="max-w-sm text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Error state: a friendly sentence and a Retry. Never a raw error. */
export function ErrorState({
  title = "Something went wrong",
  body = "Check your connection and try again.",
  onRetry,
  className,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <h2 className="text-[1.0625rem] font-semibold tracking-tight">{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RotateCw aria-hidden /> Retry
        </Button>
      )}
    </div>
  );
}

/** 11px uppercase muted section label (IMPLEMENTATION-PLAN §1.2). */
export function SectionLabel({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <h2 id={id} className={cn("text-[0.6875rem] font-semibold tracking-[0.08em] text-muted-foreground uppercase", className)}>
      {children}
    </h2>
  );
}
