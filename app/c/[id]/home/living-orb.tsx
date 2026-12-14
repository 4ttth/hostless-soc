"use client";

import { useState, useTransition } from "react";
import { waveEveryone } from "@/app/actions/home";
import { HostOrb, type OrbMote, type OrbState } from "@/components/orb";
import { useLiveEvents } from "../live";

/** F10: tap the orb to wave; everyone with the group open sees it ripple. */
export function LivingOrb({
  communityId,
  state,
  motes,
  label,
  names,
  viewerId,
}: {
  communityId: string;
  state: OrbState;
  motes: OrbMote[];
  label: string;
  names: Record<string, string>;
  viewerId: string;
}) {
  const [pulse, setPulse] = useState(0);
  const [note, setNote] = useState("Tap the orb to wave at everyone.");
  const [pending, start] = useTransition();

  useLiveEvents((e) => {
    if (e.type !== "wave" || e.userId === viewerId) return;
    setPulse((n) => n + 1);
    setNote(`${names[e.userId] ?? "Someone"} waved.`);
  });

  const tap = () =>
    start(async () => {
      setPulse((n) => n + 1);
      const r = await waveEveryone(communityId);
      setNote(r.error ?? (r.sent ? "You waved at everyone." : "One wave a minute. Try again shortly."));
    });

  return (
    <div className="flex flex-col items-center gap-2">
      <button type="button" onClick={tap} disabled={pending} aria-label="Wave at everyone" className="rounded-full">
        <HostOrb size={220} state={state} motes={motes} pulse={pulse} label={label} />
      </button>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {note}
      </p>
    </div>
  );
}
