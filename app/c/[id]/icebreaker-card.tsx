"use client";

import { ChevronDown, Heart, MessageCircleQuestion } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { answerIcebreaker, heartAnswer } from "@/app/actions/icebreakers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Answer = { user_id: string; body: string | null; option_index: number | null; hearts: string[] };

/** F7: today's question, pinned above the composer. Answer, see others, heart them, or skip. */
export function IcebreakerCard({
  q,
  viewerId,
  names,
}: {
  q: { id: string; prompt: string; kind: string; options: string[]; answers: Answer[] };
  viewerId: string;
  names: Record<string, string>;
}) {
  const mine = q.answers.find((a) => a.user_id === viewerId);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [text, setText] = useState(mine?.body ?? "");
  const [pending, start] = useTransition();
  if (hidden) return null;
  const send = (body: string | null, option: number | null) =>
    start(async () => {
      const r = await answerIcebreaker(q.id, body, option);
      if (r.error) toast.error(r.error);
      else setOpen(true);
    });
  const counts = q.options.map((_, i) => q.answers.filter((a) => a.option_index === i).length);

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
              <Button key={o} variant={mine?.option_index === i ? "default" : "outline"} size="sm" disabled={pending} aria-pressed={mine?.option_index === i} onClick={() => send(null, i)} className="justify-between">
                <span>{o}</span>
                {mine && <span className="tabular text-xs">{counts[i]}</span>}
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
            <Button type="submit" disabled={pending || !text.trim()}>
              {mine ? "Update" : "Answer"}
            </Button>
          </form>
        )}
        <div className="mt-2 flex items-center justify-between text-sm">
          <button type="button" className="flex min-h-11 items-center gap-1 text-muted-foreground hover:text-foreground" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {q.answers.length} {q.answers.length === 1 ? "answer" : "answers"}
            <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          {!mine && (
            <button type="button" className="min-h-11 text-muted-foreground hover:text-foreground" onClick={() => setHidden(true)}>
              Skip today
            </button>
          )}
        </div>
        {open && q.kind !== "poll" && (
          <ul className="mt-1 flex flex-col gap-2 border-t border-border pt-3">
            {q.answers.map((a) => {
              const hearted = a.hearts.includes(viewerId);
              return (
                <li key={a.user_id} className="flex items-start gap-2 text-sm">
                  <span className="font-semibold">{a.user_id === viewerId ? "You" : (names[a.user_id] ?? "Member")}</span>
                  <span className="flex-1">{a.body}</span>
                  <button
                    type="button"
                    aria-label={hearted ? "Remove heart" : "Heart this answer"}
                    aria-pressed={hearted}
                    className="flex min-h-8 items-center gap-1 text-muted-foreground"
                    onClick={() => start(async () => void (await heartAnswer(q.id, a.user_id)))}
                  >
                    <Heart className={cn("size-4", hearted && "fill-destructive text-destructive")} aria-hidden />
                    <span className="tabular text-xs">{a.hearts.length || ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
