"use client";

import { Copy, Mail, MessageCircle, Share2, UserPlus, UsersRound } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { getInviteLink, joinWaitlistAction, widenSearchAction } from "@/app/actions/forming";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { FillMeter } from "@/components/shared/fill-meter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** F1: a group that's still forming. Progress, invite a friend, widen the search. */
export function FormingCard({ communityId, here, threshold, widened, groupName }: { communityId: string; here: number; threshold: number; widened: boolean; groupName: string }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [wide, setWide] = useState(widened);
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
  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    toast.success("Link copied");
  };
  const text = `Join me in ${groupName} on Hostless: ${url ?? ""}`;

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
            disabled={pending || wide}
            onClick={() =>
              start(async () => {
                const r = await widenSearchAction(communityId);
                if (r.ok) {
                  setWide(true);
                  toast.success("Search widened. People with nearby interests can now join.");
                } else toast.error(r.error ?? "Couldn't widen.");
              })
            }
          >
            {wide ? "Search widened" : "Widen search"}
          </Button>
        </div>
      </section>
      <BottomSheet open={open} onOpenChange={setOpen} title="Invite a friend" description="Anyone with this link can join for 14 days.">
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex gap-2">
            <Input readOnly value={url ?? ""} aria-label="Invite link" className="tabular" onFocus={(e) => e.currentTarget.select()} />
            <Button variant="outline" onClick={copy}>
              <Copy className="size-4" aria-hidden /> Copy
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-2 text-xs">
            <Button asChild variant="secondary" className="h-auto flex-col py-3">
              <a href={`fb-messenger://share?link=${encodeURIComponent(url ?? "")}`}>
                <MessageCircle className="size-5" aria-hidden /> Messenger
              </a>
            </Button>
            <Button asChild variant="secondary" className="h-auto flex-col py-3">
              <a href={`mailto:?subject=${encodeURIComponent(`Join ${groupName}`)}&body=${encodeURIComponent(text)}`}>
                <Mail className="size-5" aria-hidden /> Email
              </a>
            </Button>
            <Button variant="secondary" className="h-auto flex-col py-3" onClick={copy}>
              <Copy className="size-5" aria-hidden /> Copy
            </Button>
            <Button
              variant="secondary"
              className="h-auto flex-col py-3"
              onClick={() => (navigator.share ? navigator.share({ text, url: url ?? undefined }).catch(() => {}) : copy())}
            >
              <Share2 className="size-5" aria-hidden /> More
            </Button>
          </div>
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
        </div>
      </BottomSheet>
    </div>
  );
}
