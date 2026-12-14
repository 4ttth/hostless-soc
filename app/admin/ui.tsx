"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { AdminResult } from "@/app/actions/admin";
import { btn, btnDanger } from "./styles";


/** Runs one server action, refreshes, and shows its result. Optionally asks first. */
export function ActionButton({
  action,
  children,
  className = btn,
  confirm,
}: {
  action: () => Promise<AdminResult>;
  children: ReactNode;
  className?: string;
  /** Text of a second, explicit click ("Delete 3 rows?"). */
  confirm?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(null);
  const run = () =>
    start(async () => {
      setAsking(false);
      const res = await action();
      setResult(res);
      router.refresh();
    });
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {asking ? (
        <>
          <span className="text-xs text-guard-ink">{confirm}</span>
          <button type="button" onClick={run} className={btnDanger}>
            Yes
          </button>
          <button type="button" onClick={() => setAsking(false)} className={btn}>
            No
          </button>
        </>
      ) : (
        <button type="button" disabled={pending} onClick={() => (confirm ? setAsking(true) : run())} className={className}>
          {pending && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
          {children}
        </button>
      )}
      {result?.error && <span role="alert" className="text-xs text-guard-ink">{result.error}</span>}
      {result?.ok && <span className="text-xs text-ok-ink">{result.ok}</span>}
    </span>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  const color = tone === "bad" ? "text-guard-ink" : tone === "warn" ? "text-[var(--ff-amber)]" : tone === "ok" ? "text-ok-ink" : "";
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-seam bg-raised p-4">
      <p className="text-xs text-ink-3">{label}</p>
      <p className={`tabular text-2xl font-semibold ${color}`}>{value}</p>
      {hint && <p className="text-xs text-ink-2">{hint}</p>}
    </div>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
      {sub && <p className="text-sm text-ink-2">{sub}</p>}
    </div>
  );
}

