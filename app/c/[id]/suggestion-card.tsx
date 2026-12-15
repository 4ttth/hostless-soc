"use client";

import { Check, Lightbulb, Sparkles, X } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { respondToSuggestion, undoSuggestionResponse } from "@/app/actions/plans";
import { AttendeeStack, type Person } from "@/components/shared/attendee-stack";
import { Button } from "@/components/ui/button";
import { undoToast } from "@/components/shared/undo-toast";
import { PLAN_QUORUM, TRACKER_STEPS, trackerStep } from "@/lib/plans/core";
import { cn } from "@/lib/utils";

export type SuggestionData = {
  id: string;
  title: string;
  day_label: string | null;
  source: "planner" | "chat" | "member";
  status: string;
  inPeople: Person[];
  mine: "in" | "out" | null;
  event: { status: string; venue_name: string | null } | null;
};

/** F6 decision tracker: Idea → Interest → Time → Place → Confirmed. */
export function DecisionTracker({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-1" aria-label={`Progress: ${TRACKER_STEPS[step].label}`}>
      {TRACKER_STEPS.map((s, i) => (
        <li key={s.key} className="flex flex-1 flex-col gap-1">
          <span className={cn("h-1 rounded-full", i <= step ? "bg-primary" : "bg-muted")} aria-hidden />
          <span className={cn("text-[10px]", i === step ? "font-semibold text-foreground" : "text-subtle-foreground")} aria-current={i === step ? "step" : undefined}>
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** A plan idea (weekly planner or spotted in chat) collecting "I'm in"s. */
export function SuggestionCard({ s, viewer, compact = false }: { s: SuggestionData; viewer: Person; compact?: boolean }) {
  const [state, setState] = useOptimistic({ mine: s.mine, people: s.inPeople }, (cur, next: "in" | "out") => ({
    mine: next,
    people: next === "in" ? [...cur.people.filter((p) => p.id !== viewer.id), viewer] : cur.people.filter((p) => p.id !== viewer.id),
  }));
  const [pending, start] = useTransition();
  const step = trackerStep({ inCount: state.people.length, eventStatus: s.event?.status ?? null, hasVenue: !!s.event?.venue_name });
  const act = (r: "in" | "out") =>
    start(async () => {
      setState(r);
      const res = await respondToSuggestion(s.id, r);
      if (res.error) return void toast.error(res.error);
      if (r === "in" && (res.inCount ?? 0) < PLAN_QUORUM) {
        undoToast("You're in.", () => start(async () => {
          const undone = await undoSuggestionResponse(s.id);
          if (undone.error) toast.error(undone.error);
        }));
      }
    });
  const chatIdea = s.source === "chat";
  const open = s.status === "open";

  return (
    // A chat idea wears the same card as "Idea spotted" in chat: a light green border on every side.
    <article className={cn("rounded-2xl border bg-card p-4", chatIdea ? "border-host/30" : "border-border", compact && "mt-2")}>
      {chatIdea ? (
        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-host-ink">
          <Sparkles className="size-4" strokeWidth={1.75} aria-hidden /> Idea spotted
        </p>
      ) : s.source === "member" ? (
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-primary-ink uppercase">
          <Lightbulb className="size-3.5" aria-hidden /> Suggested privately
        </p>
      ) : null}
      <h3 className="font-semibold">{s.title}</h3>
      {s.day_label && <p className="text-sm text-muted-foreground">{s.day_label}</p>}
      <div className="mt-3 flex items-center justify-between gap-2">
        <AttendeeStack people={state.people} size={22} suffix={open ? `${state.people.length} of ${PLAN_QUORUM} to plan it` : s.status === "promoted" ? "Host is planning it" : ""} />
      </div>
      <DecisionTracker step={step} />
      {s.status === "dismissed" && <p className="mt-3 text-sm text-muted-foreground">Not this time.</p>}
      {open && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" disabled={pending} aria-pressed={state.mine === "out"} onClick={() => act("out")} className={cn(chatIdea && "rounded-full")}>
            <X className="size-4" aria-hidden /> {chatIdea ? "Not now" : "Not for me"}
          </Button>
          <Button size="sm" disabled={pending} aria-pressed={state.mine === "in"} onClick={() => act("in")} className={cn(chatIdea && "rounded-full")}>
            <Check className="size-4" aria-hidden /> {chatIdea ? "Yes, plan it" : "I'm in"}
          </Button>
        </div>
      )}
    </article>
  );
}
