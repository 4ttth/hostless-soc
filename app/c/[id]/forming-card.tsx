"use client";

import { UserPlus, UsersRound, ZoomIn } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { getInviteLink, joinWaitlistAction, widenSearchAction } from "@/app/actions/forming";
import { InviteShareSheet } from "@/components/shared/invite-share-sheet";
import { FillMeter } from "@/components/shared/fill-meter";
import { Button } from "@/components/ui/button";
import { INVITE_DAYS } from "@/constants/invites";

// Short labels: each button gets half the card, about 160px on a phone. The full ask is the
// accessible name and the tooltip.
const WIDEN = [
  { ask: "Nearby cities", full: "Let people from nearby cities join", done: "People in nearby cities can now join." },
  { ask: "Related interests", full: "Let people with related interests join", done: "People with related interests can now join." },
];

/** F1: a group that's still forming. Progress, invite a friend, widen the search. */
export function FormingCard({ communityId, here, threshold, widenStep, groupName }: { communityId: string; here: number; threshold: number; widenStep: number; groupName: string }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [step, setStep] = useState(widenStep);
  const [pending, start] = useTransition();
  const missing = Math.max(0, threshold - here);

  const openInvite = () =>
    start(async () => {
      const res = await getInviteLink(communityId);
      if (res.url) {
        setUrl(res.url);
        setOpen(true);
      } else toast.error(res.error ?? "Couldn't make a link.");
    });

  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-3 sm:px-8">
      <section aria-labelledby="forming-title" className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-2">
          <UsersRound className="size-4 text-primary-ink" strokeWidth={1.75} aria-hidden />
          <h2 id="forming-title" className="font-semibold">Your group is still forming</h2>
        </div>
        <FillMeter className="mt-3" value={here} target={threshold} label={`${here} of ${threshold} people here`} />
        <p className="mt-2 text-sm text-muted-foreground">
          {missing === 1 ? "One more person and the host plans your first meetup." : `${missing} more people and the host plans your first meetup.`} Chat works now.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={openInvite} disabled={pending}>
            <UserPlus className="size-4" aria-hidden /> Invite a friend
          </Button>
          <Button
            variant="outline"
            aria-label={WIDEN[step]?.full ?? "Search widened"}
            title={WIDEN[step]?.full}
            className="h-auto min-h-9 whitespace-normal py-2 leading-tight"
            disabled={pending || step >= WIDEN.length}
            onClick={() =>
              start(async () => {
                const r = await widenSearchAction(communityId);
                if (r.ok && r.step) {
                  setStep(r.step);
                  toast.success(WIDEN[r.step - 1].done);
                } else toast.error(r.error ?? "Couldn't widen.");
              })
            }
          >
            <ZoomIn className="size-4 shrink-0" aria-hidden />
            {WIDEN[step]?.ask ?? "Search widened"}
          </Button>
        </div>
      </section>
      <InviteShareSheet open={open} onOpenChange={setOpen} url={url} groupName={groupName} days={INVITE_DAYS}>
        <div className="border-t border-border pt-4">
          <p className="font-semibold">Or wait smarter</p>
          <p className="text-sm text-muted-foreground">We&apos;ll email you when a fuller group near you fits your interests. You can stay here meanwhile.</p>
          <Button
            variant="link"
            className="h-auto px-0"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await joinWaitlistAction(communityId);
                if (r.ok) toast.success("You're on the list. We'll email you.");
                else toast.error(r.error ?? "Couldn't add you.");
              })
            }
          >
            Tell me when a group fits
          </Button>
        </div>
      </InviteShareSheet>
    </div>
  );
}
