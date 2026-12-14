"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { feedbackAction } from "@/app/actions/checkin";
import { PrivateCard } from "@/components/shared/private-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const SCALE = [1, 2, 3, 4, 5];

/** F9: the next-morning private card. "Did it go OK?" */
export function FeedbackCard({ eventId, title }: { eventId: string; title: string }) {
  const [rating, setRating] = useState<number | null>(null);
  const [uneasy, setUneasy] = useState<boolean | null>(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  if (done) return null;
  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-3 sm:px-8">
      <PrivateCard>
        <p className="font-semibold">How was {title}?</p>
        <div className="mt-3 flex gap-1.5" role="radiogroup" aria-label="How it went, 1 to 5">
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} of 5`}
              onClick={() => setRating(n)}
              className={cn("h-11 flex-1 rounded-full border text-sm font-semibold transition-colors", rating === n ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-border-strong")}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>Not great</span>
          <span>Okay</span>
          <span>Great</span>
        </div>
        <p className="mt-4 text-sm">Did anything make you uncomfortable?</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button size="sm" variant={uneasy === false ? "default" : "outline"} aria-pressed={uneasy === false} onClick={() => setUneasy(false)}>
            No
          </Button>
          <Button size="sm" variant={uneasy ? "destructive" : "outline"} aria-pressed={uneasy === true} onClick={() => setUneasy(true)}>
            Yes, tell us
          </Button>
        </div>
        {uneasy && <Textarea className="mt-2" rows={2} maxLength={500} placeholder="What happened? Only the Hostless team sees this." aria-label="What happened" value={note} onChange={(e) => setNote(e.target.value)} />}
        <Button
          className="mt-3 w-full"
          disabled={pending || rating === null || uneasy === null}
          onClick={() =>
            start(async () => {
              const r = await feedbackAction(eventId, rating!, !!uneasy, note || null);
              if (r.error) return void toast.error(r.error);
              toast.success(uneasy ? "Thank you. The team will follow up privately." : "Thanks! The host will use this for the next plan.");
              setDone(true);
            })
          }
        >
          Done
        </Button>
      </PrivateCard>
    </div>
  );
}
