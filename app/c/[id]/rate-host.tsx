"use client";

import { ThumbsDown, ThumbsUp } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { rateHost } from "@/app/actions/host-feedback";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { Button } from "@/components/ui/button";
import { RadioCard, RadioGroup } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const REASONS = [
  { value: "wrong", label: "It got something wrong" },
  { value: "not_helpful", label: "It didn't answer my question" },
  { value: "too_long", label: "Too long" },
  { value: "off_topic", label: "Off topic" },
  { value: "tone", label: "The tone felt off" },
  { value: "unsafe", label: "It felt unsafe" },
];

/** F8: Helpful / Not helpful / Why? under the host's replies. */
export function RateHost({ messageId, initial }: { messageId: number; initial: boolean | null }) {
  const [rated, setRated] = useState<boolean | null>(initial);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const send = (helpful: boolean, r: string | null = null, n: string | null = null) =>
    start(async () => {
      const prev = rated;
      setRated(helpful);
      const res = await rateHost(messageId, helpful, r, n);
      if (res.error) {
        setRated(prev);
        toast.error(res.error);
      } else if (!helpful && r) toast.success("Thanks. This helps the host get better.");
    });
  const chip = "flex min-h-8 items-center gap-1 rounded-full px-2.5 text-xs transition-colors";
  return (
    <div className="mt-1.5 flex items-center gap-1 text-muted-foreground">
      <button type="button" disabled={pending} aria-pressed={rated === true} onClick={() => send(true)} className={cn(chip, rated === true ? "bg-primary/15 text-primary-ink" : "hover:bg-accent")}>
        <ThumbsUp className="size-3.5" aria-hidden /> Helpful
      </button>
      <button type="button" disabled={pending} aria-pressed={rated === false} onClick={() => send(false)} className={cn(chip, rated === false ? "bg-destructive-wash text-destructive-foreground" : "hover:bg-accent")}>
        <ThumbsDown className="size-3.5" aria-hidden /> Not helpful
      </button>
      {rated === false && (
        <button type="button" onClick={() => setOpen(true)} className={cn(chip, "underline-offset-4 hover:underline")}>
          Why?
        </button>
      )}
      <BottomSheet open={open} onOpenChange={setOpen} title="What was off?" description="Only the Hostless team sees this." onSkip={() => setOpen(false)}>
        <div className="flex flex-col gap-3 pb-2">
          <RadioGroup value={reason} onValueChange={setReason} aria-label="What was off" className="flex flex-col gap-2">
            {REASONS.map((r) => (
              <RadioCard key={r.value} value={r.value}>
                {r.label}
              </RadioCard>
            ))}
          </RadioGroup>
          <Textarea rows={2} maxLength={500} placeholder="Anything else? (optional)" aria-label="Anything else" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button
            size="lg"
            disabled={!reason || pending}
            onClick={() => {
              send(false, reason, note || null);
              setOpen(false);
            }}
          >
            Send feedback
          </Button>
        </div>
      </BottomSheet>
    </div>
  );
}
