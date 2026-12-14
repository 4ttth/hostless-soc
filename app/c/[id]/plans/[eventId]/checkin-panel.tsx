"use client";

import { Clock, MapPinCheck } from "lucide-react";
import { useCallback, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { checkInAction, checkinStateAction } from "@/app/actions/checkin";
import { FillMeter } from "@/components/shared/fill-meter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatters, minutesPhrase } from "@/lib/time";
import { useLiveEvents } from "../../live";

type State = Awaited<ReturnType<typeof checkinStateAction>>;

/** F9: on the day. Time bar, 4-digit code, I'm here / Running late / Can't come. */
export function CheckinPanel({ eventId, startsAt, endsAt, going }: { eventId: string; startsAt: string; endsAt: string | null; going: boolean }) {
  const [state, setState] = useState<State>(null);
  const [code, setCode] = useState("");
  const [pending, start] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const load = useCallback(() => void checkinStateAction(eventId).then(setState), [eventId]);
  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [load]);
  useLiveEvents((e) => {
    if ("type" in e && e.type === "refresh") load();
  });

  const startMs = Date.parse(startsAt);
  const end = endsAt ? Date.parse(endsAt) : startMs + 2 * 3600_000;
  if (!state || now < state.window.opens || now > end) return null;
  const progress = Math.min(100, Math.max(0, ((now - startMs) / (end - startMs)) * 100));
  const send = (status: "here" | "late" | "cant") =>
    start(async () => {
      const r = await checkInAction(eventId, status, status === "here" ? code : undefined);
      if (r.error) return void toast.error(r.error);
      toast.success(status === "here" ? "You're checked in. Have fun!" : status === "late" ? "We let the group know you're on your way." : "Thanks for telling us.");
      load();
    });

  return (
    <section aria-labelledby="checkin-title" className="flex flex-col gap-3 rounded-2xl border border-l-2 border-border border-l-primary bg-card p-4">
      <h3 id="checkin-title" className="flex items-center gap-2 font-semibold">
        <MapPinCheck className="size-4 text-primary-ink" aria-hidden /> Check in
      </h3>
      <div>
        <div className="h-1.5 rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{now < startMs ? `Starts ${formatters.time.format(startMs)}` : minutesPhrase(startMs, now)}</span>
          <span>Ends {formatters.time.format(end)}</span>
        </div>
      </div>
      {state.mine === "here" ? (
        <p className="text-sm">
          You&apos;re checked in. Code for others: <span className="tabular text-lg font-semibold tracking-[0.3em]">{state.code}</span>
        </p>
      ) : going ? (
        <>
          {state.needsCode && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="checkin-code" className="text-sm text-muted-foreground">
                Ask someone who&apos;s there for the 4-digit code
              </label>
              <Input
                id="checkin-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                className="tabular h-14 text-center text-2xl tracking-[0.6em]"
              />
            </div>
          )}
          <Button size="lg" disabled={pending || (state.needsCode && code.length !== 4)} onClick={() => send("here")}>
            I&apos;m here
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={pending} onClick={() => send("late")}>
              <Clock className="size-4" aria-hidden /> Running late
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => send("cant")}>
              Can&apos;t come
            </Button>
          </div>
        </>
      ) : null}
      <FillMeter value={state.here} target={Math.max(1, state.going)} label={`${state.here} of ${state.going} checked in`} tone="neutral" />
    </section>
  );
}
