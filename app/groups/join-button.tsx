"use client";

import { Clock, LoaderCircle, LogIn, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { joinGroupAction } from "@/app/actions/groups";
import { play } from "@/lib/sound/engine";

const btn = "flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-60";

export function JoinButton({
  communityId,
  visibility,
  requested,
  full,
}: {
  communityId: string;
  visibility: "public" | "private";
  requested: boolean;
  full: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(requested);
  const [error, setError] = useState<string | null>(null);

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await joinGroupAction(communityId, note);
      if (res.error) return setError(res.error);
      if (res.status === "joined") {
        play("join");
        router.push(`/c/${communityId}`);
      }
      else setSent(true);
    });

  if (full) return <p className="text-center text-sm text-ink-3">This group is full</p>;
  if (sent)
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-ink-2">
        <Clock className="size-4 motion-safe:animate-pulse" strokeWidth={1.75} aria-hidden /> Your host is reviewing your request
      </p>
    );

  if (visibility === "public")
    return (
      <>
        <button type="button" onClick={submit} disabled={pending} className={`${btn} bg-host text-on-host`}>
          {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <LogIn className="size-4" aria-hidden />} Join
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-guard-ink">{error}</p>}
      </>
    );

  return (
    <div className="flex flex-col gap-2">
      {asking ? (
        <>
          <label htmlFor={`note-${communityId}`} className="text-sm font-medium">
            Say why you&apos;d like to join <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <textarea
            id={`note-${communityId}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={280}
            rows={3}
            className="rounded-xl border border-seam bg-ground px-3 py-2 text-sm focus:border-host-ink focus:outline-none"
          />
          <button type="button" onClick={submit} disabled={pending} className={`${btn} bg-host text-on-host`}>
            {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} Send request
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={`${btn} border border-seam hover:border-seam-strong`}>
          Ask to join
        </button>
      )}
      {error && <p role="alert" className="text-sm text-guard-ink">{error}</p>}
    </div>
  );
}
