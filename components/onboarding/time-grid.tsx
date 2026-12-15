"use client";

import { Check } from "lucide-react";
import { useRef } from "react";
import { pop } from "@/components/onboarding/kit";
import { AVAILABILITY, type AvailabilitySlot } from "@/lib/taxonomy";

// "When are you usually free?" as a fixed grid: weekdays and weekends across, mornings, afternoons
// and evenings down. Every tile keeps its size and place when tapped (the check has its own reserved
// spot), so nothing shifts under your finger; only the check mark animates.

const DAYS = [
  { key: "weekday", label: "Weekdays" },
  { key: "weekend", label: "Weekends" },
] as const;
const PARTS = [
  { key: "mornings", label: "Mornings" },
  { key: "afternoons", label: "Afternoons" },
  { key: "evenings", label: "Evenings" },
] as const;

export function TimeGrid({ selected, onToggle }: { selected: string[]; onToggle: (slot: AvailabilitySlot) => void }) {
  return (
    <div data-anim role="group" aria-label="Times you're usually free" className="grid grid-cols-2 gap-2">
      {DAYS.map((d) => (
        <p key={d.key} className="px-1 text-xs font-medium tracking-wide text-ink-3 uppercase">
          {d.label}
        </p>
      ))}
      {PARTS.flatMap((p) =>
        DAYS.map((d) => {
          const slot = `${d.key}_${p.key}` as AvailabilitySlot;
          return <Tile key={slot} slot={slot} label={p.label} on={selected.includes(slot)} onToggle={onToggle} />;
        }),
      )}
    </div>
  );
}

function Tile({ slot, label, on, onToggle }: { slot: AvailabilitySlot; label: string; on: boolean; onToggle: (slot: AvailabilitySlot) => void }) {
  const mark = useRef<HTMLSpanElement>(null);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={AVAILABILITY[slot]}
      onClick={() => {
        if (!on && mark.current) pop(mark.current);
        onToggle(slot);
      }}
      className={`flex h-14 items-center justify-between gap-2 rounded-2xl border px-4 text-left text-sm transition-colors duration-300 ease-(--ease-flow) ${
        on ? "border-host bg-host font-medium text-on-host" : "border-seam bg-raised/70 hover:border-seam-strong"
      }`}
    >
      {label}
      <span
        ref={mark}
        aria-hidden
        className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors duration-300 ${
          on ? "border-transparent bg-on-host/15" : "border-seam-strong"
        }`}
      >
        <Check className={`size-3.5 transition-opacity duration-200 ${on ? "opacity-100" : "opacity-0"}`} strokeWidth={2.75} />
      </span>
    </button>
  );
}
