"use client";

import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { respondToPlan, respondToSuggestion } from "@/app/actions/plans";
import { Button } from "@/components/ui/button";
import type { WrapData } from "@/lib/energy/data";
import { slideUp } from "@/lib/motion";
import { PhotoCard } from "../photo-card";

/** F10 weekly wrap: three slides (the week, the best answer, what's next), tap through. */
export function WrapStory({ data, groupName, names }: { data: WrapData; groupName: string; names: Record<string, string> }) {
  const [i, setI] = useState(0);
  const [joined, setJoined] = useState(false);
  const [pending, start] = useTransition();
  const join = () =>
    start(async () => {
      const r = data.nextEventId ? await respondToPlan(data.nextEventId, "going") : await respondToSuggestion(data.nextIdeaId!, "in");
      if (r.error) return void toast.error(r.error);
      setJoined(true);
    });

  const stats = [
    `${data.messages} messages from ${data.people} ${data.people === 1 ? "person" : "people"}`,
    data.going ? `${data.came} of ${data.going} showed up` : data.meetups.length ? data.meetups.join(" · ") : "No meetup this week, and that's okay",
    data.streak ? `${data.streak}-week streak` : null,
  ].filter((s): s is string => !!s);

  const slides = [
    {
      title: "Your week",
      line: data.lines?.week,
      body: (
        <ul className="flex flex-col gap-1">
          {stats.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      ),
    },
    {
      title: data.quote ? "Most-loved answer" : "Your meetups",
      line: data.quote ? data.lines?.best : undefined,
      body: data.quote ? (
        <figure>
          <blockquote className="text-lg font-semibold text-foreground">“{data.quote.body}”</blockquote>
          <figcaption className="mt-1 text-sm">
            {names[data.quote.userId] ?? "A member"}
            {data.quote.hearts ? ` · ${data.quote.hearts} ${data.quote.hearts === 1 ? "heart" : "hearts"}` : ""}
          </figcaption>
        </figure>
      ) : (
        <p>{data.meetups.length ? data.meetups.join(" · ") : "Next week's ideas are waiting."}</p>
      ),
    },
    {
      title: "Next up",
      line: data.lines?.next,
      body: (
        <div className="flex flex-col gap-3">
          {data.photoIds?.length ? (
            <div className="grid grid-cols-2 gap-2" aria-label="Photos from this week">
              {data.photoIds.map((id) => (
                <PhotoCard key={id} photoId={id} />
              ))}
            </div>
          ) : null}
          <p>{data.next.length ? data.next.join(" · ") : "New ideas land Monday morning."}</p>
          {(data.nextEventId || data.nextIdeaId) && (
            <Button className="min-h-11 rounded-full" disabled={pending || joined} onClick={join}>
              {joined ? "You're in" : "I'm in"}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section aria-label={`${groupName} weekly wrap`} className="rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-primary-ink uppercase">
        <Sparkles className="size-3.5" aria-hidden /> Weekly wrap
      </p>
      <div className="mt-2 flex gap-1" aria-hidden>
        {slides.map((_, n) => (
          <span key={n} className={`h-1 flex-1 rounded-full ${n <= i ? "bg-primary" : "bg-muted"}`} />
        ))}
      </div>
      <div className="min-h-24 pt-3" aria-live="polite">
        <AnimatePresence mode="wait">
          <motion.div key={i} variants={slideUp} initial="hidden" animate="show" exit="exit">
            <h3 className="text-lg font-semibold tracking-tight">{slides[i].title}</h3>
            {slides[i].line && <p className="text-sm italic text-muted-foreground">{slides[i].line}</p>}
            <div className="mt-1 text-muted-foreground">{slides[i].body}</div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex justify-between">
        <Button variant="ghost" size="sm" disabled={i === 0} onClick={() => setI(i - 1)} aria-label="Previous slide">
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <span className="tabular self-center text-xs text-muted-foreground">
          {i + 1} / {slides.length}
        </span>
        <Button variant="ghost" size="sm" disabled={i === slides.length - 1} onClick={() => setI(i + 1)} aria-label="Next slide">
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </section>
  );
}
