"use client";

import { TIME_ZONE } from "@/lib/time";
import {
  CalendarHeart,
  Eye,
  EyeOff,
  HandHeart,
  type LucideIcon,
  MessageCircle,
  MessagesSquare,
  ShieldAlert,
  Sparkles,
  Users,
  Activity,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { HostOrb, type OrbState } from "@/components/orb";
import { actionMeta } from "@/lib/ui/host-actions";
import { Avatar } from "./avatar";
import type { ChatMember } from "./chat";
import { useHostPulse } from "./host-pulse";

const STATES: Record<OrbState, { title: string; icon: LucideIcon; rest: string }> = {
  idle: { title: "Keeping watch", icon: Eye, rest: "Steps in when it helps the group" },
  listening: { title: "Reading the chat", icon: MessagesSquare, rest: "New messages" },
  thinking: { title: "Thinking", icon: Sparkles, rest: "Deciding what would help" },
  planning: { title: "Planning a meetup", icon: CalendarHeart, rest: "Finding a time and place" },
  guarding: { title: "Keeping you safe", icon: ShieldAlert, rest: "Checking a message" },
  posting: { title: "Talking to the group", icon: MessageCircle, rest: "Posted in the chat" },
  welcoming: { title: "Welcoming people", icon: HandHeart, rest: "Introducing new members" },
  privacy: { title: "Protecting a photo", icon: EyeOff, rest: "Blurring faces" },
};

export type PanelMember = ChatMember & { hue: string; you: boolean };

function StatusLine({ compact = false }: { compact?: boolean }) {
  const { state, detail } = useHostPulse();
  const s = STATES[state];
  const Icon = s.icon;
  return (
    <div className={compact ? "min-w-0" : "flex flex-col items-center text-center"} aria-live="polite">
      <p
        key={state}
        className={`enter flex items-center gap-2 font-semibold tracking-tight ${
          compact ? "text-sm" : "text-[1.375rem]"
        } ${state === "guarding" ? "text-guard-ink" : ""}`}
      >
        <Icon className={compact ? "size-4" : "size-5"} strokeWidth={1.75} aria-hidden />
        <span className="truncate">{s.title}</span>
      </p>
      {!compact && <p className="mt-1 text-sm text-ink-2">{detail ?? s.rest}</p>}
    </div>
  );
}

export function HostStage({ members, size = 300 }: { members: PanelMember[]; size?: number }) {
  const { state, pulse, flareId } = useHostPulse();
  return (
    <div className="flex flex-col items-center gap-4">
      <HostOrb
        state={state}
        size={size}
        pulse={pulse}
        flareId={flareId}
        label={`AI host: ${STATES[state].title}`}
        motes={members.map((m) => ({ id: m.id, hue: m.hue, you: m.you }))}
      />
      <StatusLine />
    </div>
  );
}

const timeFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });

function ActivityFeed() {
  const { actions, fresh } = useHostPulse();
  if (actions.length === 0) {
    return (
      <p className="flex items-start gap-3 py-6 text-sm text-ink-2">
        <Activity className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
        Nothing yet. Every decision the host makes shows up here, with its reason.
      </p>
    );
  }
  return (
    <ol className="flex flex-col">
      {actions.map((a) => {
        const meta = actionMeta(a.tool, a.status);
        const Icon = meta.icon;
        const blocked = a.status !== "executed";
        const danger = blocked || meta.mood === "guarding";
        const result = (a.result ?? null) as { error?: string; excerpt?: string | null; was_held?: boolean } | null;
        return (
          <li
            key={a.id}
            className={`grid grid-cols-[1.75rem_1fr_auto] gap-x-3 border-b border-seam py-3.5 ${
              fresh.has(a.id) ? (danger ? "row-new-guard" : "row-new") : ""
            }`}
          >
            <span
              className={`flex size-7 items-center justify-center rounded-lg ${
                danger ? "bg-guard-wash text-guard-ink" : "text-host-ink [background:color-mix(in_oklab,var(--host)_22%,transparent)]"
              }`}
            >
              <Icon className="size-4" strokeWidth={1.75} aria-hidden />
            </span>
            <p className={`self-center text-sm font-semibold ${blocked ? "text-guard-ink" : ""}`}>{meta.label}</p>
            <time className="tabular self-center text-xs text-ink-3" dateTime={a.created_at}>
              {timeFmt.format(new Date(a.created_at))}
            </time>
            <p className="col-start-2 col-end-4 mt-1 text-sm text-ink-2">{a.reason}</p>
            {!blocked && a.tool === "remove_message" && result?.excerpt && (
              <p className="col-start-2 col-end-4 mt-2 border-l border-guard pl-3 text-xs text-ink-2">
                {result.was_held ? "Stopped before anyone saw it: " : "Removed: "}
                <q className="italic">{result.excerpt}</q>
              </p>
            )}
            {blocked && result?.error && (
              <p className="col-start-2 col-end-4 mt-1 text-xs text-ink-3">
                Tried to {(ACTION_VERB[a.tool] ?? a.tool.replaceAll("_", " "))}: {result.error}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const ACTION_VERB: Record<string, string> = {
  post_message: "reply",
  remove_message: "remove a message",
  create_poll: "open a poll",
  propose_event: "propose a meetup",
  confirm_event: "confirm a meetup",
  send_reminder: "send a reminder",
};

function MemberList({ members }: { members: PanelMember[] }) {
  return (
    <>
      <ul className="flex flex-col">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-3 border-b border-seam py-3">
            <Avatar name={m.name} url={m.avatarUrl} hue={m.hue} size={32} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">
                {m.name}
                {m.you && <span className="font-normal text-ink-3"> · you</span>}
              </p>
              {m.isPersona && (
                <p className="flex items-center gap-1 text-xs text-ink-3">
                  <Sparkles className="size-3" strokeWidth={1.75} aria-hidden /> Simulated member
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-xs text-ink-3">
        Simulated members are AI personas that make the demo feel lived-in. They are always labeled.
      </p>
    </>
  );
}

function Tabs({ members }: { members: PanelMember[] }) {
  const [tab, setTab] = useState<"activity" | "members">("activity");
  const tabClass = (on: boolean) =>
    `flex flex-1 items-center justify-center gap-2 py-3 text-sm transition-colors ${
      on ? "text-ink shadow-[inset_0_-2px_var(--host)]" : "text-ink-2 hover:text-ink"
    }`;
  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      <div role="tablist" aria-label="Host panel" className="flex border-b border-seam">
        <button role="tab" aria-selected={tab === "activity"} onClick={() => setTab("activity")} className={tabClass(tab === "activity")}>
          <Activity className="size-4" strokeWidth={1.75} aria-hidden /> Host activity
        </button>
        <button role="tab" aria-selected={tab === "members"} onClick={() => setTab("members")} className={tabClass(tab === "members")}>
          <Users className="size-4" strokeWidth={1.75} aria-hidden /> Members
          <span className="tabular text-xs text-ink-3">{members.length}</span>
        </button>
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
        {tab === "activity" ? <ActivityFeed /> : <MemberList members={members} />}
      </div>
    </div>
  );
}

/** Desktop: the right column. */
export function HostPanel({ members }: { members: PanelMember[] }) {
  return (
    <aside aria-label="AI host" className="hidden w-[400px] shrink-0 flex-col items-center gap-6 border-l border-seam px-7 pt-8 lg:flex">
      <HostStage members={members} size={300} />
      <Tabs members={members} />
    </aside>
  );
}

/** Realtime status, in the header. */
export function LiveBadge() {
  const { live } = useHostPulse();
  return (
    <span className="flex items-center gap-1.5 px-2 text-xs text-ink-2" aria-live="polite">
      <span className={`size-1.5 rounded-full ${live ? "bg-host-ink" : "bg-seam-strong"}`} aria-hidden />
      {/* "Connecting…" is for screen readers only: shown, it squeezed the group name until the socket opened.
          Visible text is "Live" alone, from sm up; phones get the dot. */}
      {live ? <span className="sr-only sm:not-sr-only">Live</span> : <span className="sr-only">Connecting…</span>}
    </span>
  );
}

/** Phones and tablets: a live host strip under the header that opens the same panel as a sheet. */
export function MobileHostButton({ members, footer }: { members: PanelMember[]; footer?: ReactNode }) {
  const { state, pulse, detail } = useHostPulse();
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full shrink-0 items-center gap-3 border-b border-seam px-4 py-2 text-left transition-colors hover:bg-raised sm:px-6 lg:hidden"
        aria-haspopup="dialog"
      >
        <HostOrb state={state} size={30} pulse={pulse} halo={false} />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <StatusLine compact />
          <span className="truncate text-xs text-ink-3">{detail ?? STATES[state].rest}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-xs text-ink-2">
          <Activity className="size-3.5" strokeWidth={1.75} aria-hidden /> Host
        </span>
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-label="AI host"
        className="mt-auto mb-0 h-[88dvh] w-full max-w-none rounded-t-3xl border-t border-seam bg-ground p-0 text-ink backdrop:bg-black/50 lg:hidden"
      >
        <div className="flex h-full flex-col items-center gap-5 px-5 pt-4">
          <div className="flex w-full justify-end">
            <button type="button" onClick={() => setOpen(false)} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:text-ink">
              <X className="size-4" strokeWidth={1.75} aria-hidden /> Close
            </button>
          </div>
          <HostStage members={members} size={220} />
          <Tabs members={members} />
          {footer && <div className="grid w-full grid-cols-2 justify-items-center gap-1 border-t border-seam px-2 py-3 sm:flex sm:justify-center sm:gap-2">{footer}</div>}
        </div>
      </dialog>
    </>
  );
}
