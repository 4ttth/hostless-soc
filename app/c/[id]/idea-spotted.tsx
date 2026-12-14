"use client";

import { Check, Sparkles } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { respondToSuggestion } from "@/app/actions/plans";
import type { Person } from "@/components/shared/attendee-stack";
import { HostOrb } from "@/components/orb";
import { Button } from "@/components/ui/button";
import { ideaPrompt, PLAN_QUORUM } from "@/lib/plans/core";
import { cn } from "@/lib/utils";
import type { SuggestionData } from "./suggestion-card";

/**
 * F6 "Idea spotted": when a member floats an activity, the host asks the group in its own voice
 * whether to plan it. Yes counts toward the quorum; at quorum the host starts planning.
 */
export function IdeaSpotted({ s, viewer, time, fresh }: { s: SuggestionData; viewer: Person; time: string; fresh: boolean }) {
  const [state, setState] = useOptimistic({ mine: s.mine, people: s.inPeople }, (cur, next: "in" | "out") => ({
    mine: next,
    people: next === "in" ? [...cur.people.filter((p) => p.id !== viewer.id), viewer] : cur.people.filter((p) => p.id !== viewer.id),
  }));
  const [pending, start] = useTransition();
  const act = (r: "in" | "out") =>
    start(async () => {
      setState(r);
      const res = await respondToSuggestion(s.id, r);
      if (res.error) toast.error(res.error);
    });
  const open = s.status === "open";
  // The viewer reads as "you", always last: "Mika, Rafa and you".
  const viewerIn = state.people.some((p) => p.id === viewer.id);
  const names = [...state.people.filter((p) => p.id !== viewer.id).map((p) => p.name), ...(viewerIn ? ["you"] : [])];
  const left = Math.max(0, PLAN_QUORUM - state.people.length);

  return (
    <li className={cn("flex gap-3", fresh && "enter")}>
      <HostOrb size={32} halo={false} still state="posting" className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="font-semibold text-host-ink">AI host</span>
          <time className="tabular text-xs text-ink-3">{time}</time>
        </p>
        <article aria-label="Idea spotted" className="mt-1.5 max-w-md rounded-2xl border border-host/30 bg-card p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-host-ink">
            <Sparkles className="size-4" strokeWidth={1.75} aria-hidden /> Idea spotted
          </p>
          <p className="mt-2 break-words">{ideaPrompt(s.title, names)}</p>
          {open ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  disabled={pending}
                  aria-pressed={state.mine === "out"}
                  onClick={() => act("out")}
                  className={cn("h-11 rounded-full font-semibold", state.mine === "out" && "bg-accent")}
                >
                  Not now
                </Button>
                <Button disabled={pending} aria-pressed={state.mine === "in"} onClick={() => act("in")} className="h-11 rounded-full font-semibold">
                  {state.mine === "in" && <Check className="size-4" aria-hidden />}
                  {state.mine === "in" ? "You're in" : "Yes, plan it"}
                </Button>
              </div>
              {state.mine === "in" && left > 0 && (
                <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
                  {left === 1 ? "One more yes and I'll start planning." : `${left} more yeses and I'll start planning.`}
                </p>
              )}
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {s.status === "promoted" ? "On it! I'm planning this one. Follow along in Week ahead." : "Okay, maybe another time."}
            </p>
          )}
        </article>
      </div>
    </li>
  );
}
