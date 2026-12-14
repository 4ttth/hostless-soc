"use client";

import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { slideUp } from "@/lib/motion";

type WrapData = { messages: number; people: number; meetups: string[]; next: string[]; streak: number };

/** F10 weekly wrap: three slides, tap through. */
export function WrapStory({ data, groupName }: { data: WrapData; groupName: string }) {
  const slides = [
    { title: "Your week", body: `${data.people} ${data.people === 1 ? "person" : "people"} chatted · ${data.messages} messages${data.streak ? ` · ${data.streak}-week streak` : ""}` },
    { title: data.meetups.length ? "You met up" : "No meetup this week", body: data.meetups.length ? data.meetups.join(" · ") : "That's okay. Next week's ideas are waiting." },
    { title: "Next up", body: data.next.length ? data.next.join(" · ") : "New ideas land Monday morning." },
  ];
  const [i, setI] = useState(0);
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
            <p className="mt-1 text-muted-foreground">{slides[i].body}</p>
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
