"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { respondToPlan, respondToSuggestion, undoPlanResponse, undoSuggestionResponse, type PlanResult } from "@/app/actions/plans";
import { DecisionDock } from "@/components/shared/decision-dock";
import { undoToast } from "@/components/shared/undo-toast";
import { PLAN_QUORUM, type OpenDecision } from "@/lib/plans/core";

/** F5: the one open decision, where the thumb rests, with exactly two answers and Undo. */
export function WeekDecision({ decision, context }: { decision: OpenDecision; context: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const finish = (r: PlanResult) => {
    if (r.error) toast.error(r.error);
    router.refresh();
  };
  const undo = () => start(async () => finish(decision.kind === "event" ? await undoPlanResponse(decision.id) : await undoSuggestionResponse(decision.id)));
  const answer = (yes: boolean) =>
    start(async () => {
      const r = decision.kind === "event" ? await respondToPlan(decision.id, yes ? "going" : "not_going") : await respondToSuggestion(decision.id, yes ? "in" : "out");
      finish(r);
      if (r.error) return;
      // At quorum the host is already planning it, so there is nothing to take back.
      if (yes && (r.inCount ?? 0) >= PLAN_QUORUM) return void toast.success("That makes enough. Your host is planning it.");
      undoToast(yes ? (r.status === "waitlist" ? "You're on the waitlist." : "You're in.") : "Okay, not this time.", undo);
    });

  return (
    <DecisionDock
      className="sticky bottom-0 -mx-4 sm:mx-0"
      title={decision.kind === "event" ? `Join ${decision.title}?` : `${decision.title}?`}
      context={context}
      secondary={{ label: "Not this time", onClick: () => answer(false), disabled: pending }}
      primary={{ label: "I'm in", onClick: () => answer(true), disabled: pending }}
    />
  );
}
