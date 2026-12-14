"use client";

import { Bike, Bus, Car, Footprints, Minus, Plus, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveTripAction } from "@/app/actions/plans";
import { BottomSheet } from "@/components/shared/bottom-sheet";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatters } from "@/lib/time";

const MODES = [
  { value: "walk", label: "Walk", icon: Footprints, minutes: 20 },
  { value: "jeepney", label: "Jeepney", icon: Bus, minutes: 35 },
  { value: "ride", label: "Ride", icon: Car, minutes: 25 },
  { value: "with_friend", label: "With a friend", icon: UsersRound, minutes: 30 },
] as const;

type Mode = (typeof MODES)[number]["value"];

/** F5 "Plan your trip": private to you; Hostless emails you when it's time to leave. */
export function TripSheet({
  eventId,
  startsAt,
  friend,
  saved,
}: {
  eventId: string;
  startsAt: string;
  friend: { id: string; name: string } | null;
  saved: { mode: Mode; leave_at: string } | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(saved?.mode ?? "jeepney");
  const start0 = Date.parse(startsAt);
  const defaultLeave = (m: Mode) => start0 - (MODES.find((x) => x.value === m)?.minutes ?? 30) * 60_000;
  const [leave, setLeave] = useState(saved ? Date.parse(saved.leave_at) : defaultLeave(mode));
  const [pending, start] = useTransition();
  const label = MODES.find((m) => m.value === mode)?.label ?? "";

  return (
    <>
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        <Bike className="size-4" aria-hidden /> {saved ? `Trip: leave ${formatters.time.format(Date.parse(saved.leave_at))}` : "Plan your trip"}
      </Button>
      <BottomSheet open={open} onOpenChange={setOpen} title="Plan your trip" description="Only you see this. We'll email you when it's time to leave.">
        <div className="flex flex-col gap-5 pb-2">
          <ToggleGroup
            type="single"
            value={mode}
            onValueChange={(v) => {
              if (!v) return;
              setMode(v as Mode);
              setLeave(defaultLeave(v as Mode));
            }}
            className="grid grid-cols-2 gap-2"
            aria-label="How you'll get there"
          >
            {MODES.filter((m) => m.value !== "with_friend" || friend).map((m) => (
              <ToggleGroupItem key={m.value} value={m.value} className="flex-col gap-1">
                <m.icon className="size-5" aria-hidden />
                {m.value === "with_friend" && friend ? `With ${friend.name}` : m.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex items-center justify-between rounded-2xl border border-border p-3">
            <span className="text-sm text-muted-foreground">Leave at</span>
            <div className="flex items-center gap-3">
              <Button size="icon-sm" variant="outline" aria-label="5 minutes earlier" onClick={() => setLeave((l) => l - 5 * 60_000)}>
                <Minus className="size-4" aria-hidden />
              </Button>
              <span className="tabular w-20 text-center font-semibold" aria-live="polite">
                {formatters.time.format(leave)}
              </span>
              <Button size="icon-sm" variant="outline" aria-label="5 minutes later" disabled={leave + 5 * 60_000 > start0} onClick={() => setLeave((l) => Math.min(start0, l + 5 * 60_000))}>
                <Plus className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
          <p className="text-sm">
            {label} · leave {formatters.time.format(leave)} · arrive by {formatters.time.format(start0)}
          </p>
          <Button
            size="lg"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await saveTripAction({ eventId, mode, leaveAt: new Date(leave).toISOString(), withUserId: mode === "with_friend" ? (friend?.id ?? null) : null });
                if (r.error) return void toast.error(r.error);
                toast.success("Trip saved. We'll nudge you when it's time to go.");
                setOpen(false);
                router.refresh();
              })
            }
          >
            Save
          </Button>
        </div>
      </BottomSheet>
    </>
  );
}
