"use client";

import { Radio } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { setSimulation } from "@/app/actions/community";

export function SimulationToggle({ communityId, enabled, className }: { communityId: string; enabled: boolean; className: string }) {
  const [on, setOn] = useOptimistic(enabled);
  const [pending, start] = useTransition();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOn(!on);
          await setSimulation(communityId, !on);
        })
      }
      className={className}
    >
      <span className={`relative flex size-4 items-center justify-center ${on ? "text-host-ink" : "text-ink-3"}`}>
        <Radio className="size-4" strokeWidth={1.75} aria-hidden />
      </span>
      <span className="sm:hidden">Demo {on ? "on" : "off"}</span>
      <span className="hidden sm:inline">Demo mode {on ? "on" : "off"}</span>
    </button>
  );
}
