"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { OrbState } from "@/components/orb";
import { actionMeta, type HostMood } from "@/lib/ui/host-actions";
import { assignHues, hueFor } from "@/lib/ui/hue";
import { fetchActions } from "@/app/actions/chat";
import { useLiveEvents, useLiveStatus } from "./live";

export type HostAction = {
  id: string;
  tool: string;
  reason: string;
  status: string;
  result: unknown;
  created_at: string;
};

type Pulse = {
  state: OrbState;
  /** One short line under the state: what triggered it. */
  detail: string | null;
  /** Increments on every host action, for one ripple. */
  pulse: number;
  /** The member whose firefly is flaring right now. */
  flareId: string | null;
  actions: HostAction[];
  /** Actions that arrived while the page was open (their rows light up once). */
  fresh: Set<string>;
  memberSpoke: (memberId: string) => void;
  photoShared: () => void;
  /** Realtime connection is up. */
  live: boolean;
  /** Each member's firefly hue (distinct across the roster). */
  hueOf: (memberId: string) => string;
};

const Ctx = createContext<Pulse | null>(null);

export function useHostPulse(): Pulse {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHostPulse outside HostPulseProvider");
  return v;
}

const MOOD_STATE: Record<HostMood, OrbState> = {
  planning: "planning",
  guarding: "guarding",
  posting: "posting",
  welcoming: "welcoming",
  quiet: "idle",
};

const PLANNING_TOOLS = new Set(["create_poll", "propose_event", "confirm_event", "send_reminder"]);
const PLANNING_WINDOW_MS = 6 * 60 * 60 * 1000;

/** The resting state: "planning" while a recent meetup flow is in progress, otherwise idle. */
function restingState(actions: HostAction[]): { state: OrbState; detail: string | null } {
  const now = Date.now();
  const latest = actions.find(
    (a) => a.status === "executed" && (PLANNING_TOOLS.has(a.tool) || a.tool === "cancel_event" || a.tool === "follow_up"),
  );
  if (latest && PLANNING_TOOLS.has(latest.tool) && now - new Date(latest.created_at).getTime() < PLANNING_WINDOW_MS) {
    return { state: "planning", detail: actionMeta(latest.tool, latest.status).label };
  }
  return { state: "idle", detail: null };
}

export function HostPulseProvider({
  communityId,
  initialActions,
  memberIds,
  children,
}: {
  communityId: string;
  initialActions: HostAction[];
  memberIds: string[];
  children: ReactNode;
}) {
  const [actions, setActions] = useState(initialActions);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [transient, setTransient] = useState<{ state: OrbState; detail: string | null } | null>(null);
  const [pulse, setPulse] = useState(0);
  const [flareId, setFlareId] = useState<string | null>(null);
  const live = useLiveStatus();
  const hues = useMemo(() => assignHues(memberIds), [memberIds]);
  const hueOf = useCallback((id: string) => hues.get(id) ?? hueFor(id), [hues]);
  const transientTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flareTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const transientState = useRef<OrbState | null>(null);

  const hold = useCallback((state: OrbState, detail: string | null, ms: number) => {
    clearTimeout(transientTimer.current);
    transientState.current = state;
    setTransient({ state, detail });
    transientTimer.current = setTimeout(() => {
      transientState.current = null;
      setTransient(null);
    }, ms);
  }, []);

  useLiveEvents((event) => {
    if (event.type === "resync") {
      // Missed events while offline: reload the feed.
      fetchActions(communityId).then((rows) => rows && setActions(rows as HostAction[]));
      return;
    }
    if (event.type !== "action") return;
    const a = event.action as HostAction;
    setActions((cur) => (cur.some((x) => x.id === a.id) ? cur : [a, ...cur].slice(0, 50)));
    setFresh((cur) => new Set(cur).add(a.id));
    const meta = actionMeta(a.tool, a.status);
    setPulse((p) => p + 1);
    if (meta.mood !== "quiet") hold(MOOD_STATE[meta.mood], meta.label, meta.mood === "guarding" ? 14_000 : 8_000);
  });

  useEffect(
    () => () => {
      clearTimeout(transientTimer.current);
      clearTimeout(flareTimer.current);
    },
    [],
  );

  const memberSpoke = useCallback(
    (memberId: string) => {
      clearTimeout(flareTimer.current);
      setFlareId(memberId);
      flareTimer.current = setTimeout(() => setFlareId(null), 1400);
      // Never interrupt a stronger signal (a removal, a plan) with "reading".
      if (transientState.current === null || transientState.current === "listening") {
        hold("listening", "New messages", 6_000);
      }
    },
    [hold],
  );

  const photoShared = useCallback(() => hold("privacy", "Faces blurred for members who opted out", 9_000), [hold]);

  const resting = useMemo(() => restingState(actions), [actions]);
  const current = transient ?? resting;

  const value = useMemo<Pulse>(
    () => ({ ...current, pulse, flareId, actions, fresh, memberSpoke, photoShared, live, hueOf }),
    [current, pulse, flareId, actions, fresh, memberSpoke, photoShared, live, hueOf],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
