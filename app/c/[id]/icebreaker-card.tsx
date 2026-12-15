"use client";

import { BellOff, Camera, MessageCircleQuestion } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { answerIcebreaker, answerWithPhoto, muteIcebreakers } from "@/app/actions/icebreakers";
import { PhotoDialog } from "./photo-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * F7: today's question, pinned above the composer. Answer it (text, photo or poll pick), skip it,
 * or mute it. Once answered the card goes away; the host rounds up everyone's answers in the chat
 * later that day, so nobody sees the others' answers before then.
 */
export function IcebreakerCard({
  q,
  viewerId,
  names,
  communityId,
}: {
  communityId: string;
  q: { id: string; prompt: string; kind: string; options: string[]; muted: boolean; answered: number };
  viewerId: string;
  names: Record<string, string>;
}) {
  const [hidden, setHidden] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [photoOpen, setPhotoOpen] = useState(false);
  const router = useRouter();
  const mute = (muted: boolean) =>
    start(async () => {
      const r = await muteIcebreakers(communityId, muted);
      if (r.error) toast.error(r.error);
      else router.refresh();
    });
  if (hidden) return null;
  if (q.muted) {
    return (
      <p className="mx-auto flex w-full max-w-[680px] items-center justify-center gap-2 px-4 pb-2 text-xs text-muted-foreground sm:px-8">
        <BellOff className="size-3.5" aria-hidden /> Daily question is muted.
        <button type="button" disabled={pending} onClick={() => mute(false)} className="min-h-8 underline underline-offset-4 hover:text-foreground">
          Turn on
        </button>
      </p>
    );
  }
  const done = (r: { error?: string }) => {
    if (r.error) {
      toast.error(r.error);
      return;
    }
    setHidden(true);
    toast.success("Answered. Your host will share a roundup later today.");
    router.refresh();
  };
  const send = (body: string | null, option: number | null) => start(async () => done(await answerIcebreaker(q.id, body, option)));

  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-3 sm:px-8">
      <section aria-labelledby="ice-title" className="rounded-2xl border border-border bg-card p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-primary-ink uppercase">
          <MessageCircleQuestion className="size-3.5" aria-hidden /> Today&apos;s question
        </p>
        <h2 id="ice-title" className="mt-1 font-semibold">{q.prompt}</h2>
        {q.kind === "poll" ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {q.options.map((o, i) => (
              <Button key={o} variant="outline" size="sm" disabled={pending} onClick={() => send(null, i)} className="justify-start">
                {o}
              </Button>
            ))}
          </div>
        ) : (
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              send(text, null);
            }}
          >
            <Input value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="Your answer…" aria-label="Your answer" />
            <Button type="button" variant="outline" size="icon" aria-label="Answer with a photo" onClick={() => setPhotoOpen(true)}>
              <Camera className="size-4" aria-hidden />
            </Button>
            <Button type="submit" disabled={pending || !text.trim()}>
              Answer
            </Button>
          </form>
        )}
        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {q.answered ? `${q.answered} answered so far` : "Be the first to answer"}
          </span>
          <span className="flex gap-4">
            <button type="button" disabled={pending} className="min-h-11 text-muted-foreground hover:text-foreground" onClick={() => mute(true)}>
              Mute
            </button>
            <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" onClick={() => setHidden(true)}>
              Skip today
            </button>
          </span>
        </div>
      </section>
      {photoOpen && (
        <PhotoDialog
          communityId={communityId}
          viewerId={viewerId}
          members={Object.entries(names).map(([id, name]) => ({ id, name }))}
          open
          onClose={() => setPhotoOpen(false)}
          onShared={(photoId) => start(async () => done(await answerWithPhoto(q.id, photoId)))}
        />
      )}
    </div>
  );
}
