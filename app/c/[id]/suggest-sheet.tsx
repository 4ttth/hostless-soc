"use client";

import { Lightbulb, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { suggestPlan } from "@/app/actions/plans";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SUGGESTION_LIMITS } from "@/constants/suggestions";
import { cn } from "@/lib/utils";

/** "Suggest a plan" without posting it yourself: the host words it and asks the group. */
export function SuggestPlanButton({ communityId, compact = false, className }: { communityId: string; compact?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await suggestPlan(communityId, idea);
      if (r.error) return setError(r.error);
      setIdea("");
      setOpen(false);
      toast.success("Sent to your host. It'll post the idea a little later, without your name.");
    });
  };

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Suggest a plan privately"
          title="Suggest a plan privately"
          className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-ground hover:text-ink", className)}
        >
          <Lightbulb className="size-[1.125rem]" strokeWidth={1.75} aria-hidden />
        </button>
      ) : (
        <Button variant="outline" onClick={() => setOpen(true)} className={cn("min-h-11 rounded-full", className)}>
          <Lightbulb className="size-4" aria-hidden /> Suggest a plan
        </Button>
      )}
      <BottomSheet open={open} onOpenChange={setOpen} title="Suggest a plan" description="Too shy to ask the group? Tell your host and it will ask for you.">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Input
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            maxLength={SUGGESTION_LIMITS.maxLength}
            placeholder="A morning hike, a board game night…"
            aria-label="Your idea"
            autoFocus
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-private" aria-hidden />
            Your group and the AI host never see your name. Hostless staff can, if there&apos;s a safety problem. In a small group people might still guess.
          </p>
          <Button type="submit" className="min-h-11 rounded-full" disabled={pending || idea.trim().length < SUGGESTION_LIMITS.minLength}>
            {pending ? "Sending…" : "Send to the host"}
          </Button>
        </form>
      </BottomSheet>
    </>
  );
}
