"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { HostOrb } from "@/components/orb";
import { Button } from "@/components/ui/button";

/** A tiny page with one confirm button (unsubscribe, can't make it). No login needed. */
export function OneActionPage({ title, body, action, done, failed, run }: { title: string; body: string; action: string; done: string; failed: string; run: () => Promise<boolean> }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const [pending, start] = useTransition();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <HostOrb size={48} halo={false} still />
      <h1 className="text-xl font-semibold tracking-tight">{state === "done" ? done : title}</h1>
      {state === "idle" && (
        <>
          <p className="text-muted-foreground">{body}</p>
          <Button size="lg" disabled={pending} onClick={() => start(async () => setState((await run()) ? "done" : "failed"))}>
            {action}
          </Button>
        </>
      )}
      {state === "done" && <CheckCircle2 className="size-6 text-private" aria-hidden />}
      {state === "failed" && <p role="alert" className="text-destructive-foreground">{failed}</p>}
      <Link href="/home" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
        Open Hostless
      </Link>
    </main>
  );
}
