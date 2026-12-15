"use client";

import { TIME_ZONE } from "@/lib/time";
import { Camera, Ellipsis, ShieldAlert, ShieldX, SendHorizontal, Sparkles } from "lucide-react";
import { otherAppMention } from "@/lib/safety/heuristics";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { HostOrb } from "@/components/orb";
import { fetchMessages, fetchProfiles, sendMessage } from "@/app/actions/chat";
import type { ChatMessage } from "@/lib/data/messages";
import { ACTIONS, actionMeta, type ActionMeta } from "@/lib/ui/host-actions";
import { Avatar } from "./avatar";
import { EventCard } from "./event-card";
import { useHostPulse, type HostAction } from "./host-pulse";
import { useLiveEvents, useTypingSignal } from "./live";
import { play } from "@/lib/sound/engine";
import { messageSound } from "@/lib/sound/classify";
import { mentionQuery, type MentionMember } from "@/lib/chat/mentions";
import { MentionMenu, MessageText, TypingBar, type MentionOption } from "./mentions-ui";
import { PhotoCard } from "./photo-card";
import { PhotoDialog } from "./photo-dialog";
import { PollCard } from "./poll-card";
import { MessageActionsSheet, type ActionTarget } from "./message-actions";
import { HeldNotice } from "./held-notice";
import { RateHost } from "./rate-host";
import { IdeaSpotted } from "./idea-spotted";
import { SuggestPlanButton } from "./suggest-sheet";
import { SuggestionCard, type SuggestionData } from "./suggestion-card";

export type { ChatMessage };

export type ChatMember = {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  isPersona: boolean;
};

const timeFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TIME_ZONE, hour: "numeric", minute: "2-digit" });

export function Chat({
  communityId,
  simulate,
  intro,
  dock,
  ideas = {},
  ratings = {},
  canSuggest = false,
  viewerId,
  members: initialMembers,
  initialMessages,
}: {
  communityId: string;
  /** Ask the server for simulated-member turns while this page is open. */
  simulate: boolean;
  /** Banner + description, shown at the top of the conversation. */
  intro: ReactNode;
  /** Demo director controls (sandbox owner only). */
  dock?: ReactNode;
  /** F6: "Idea spotted" cards, keyed by the message that floated the idea. */
  ideas?: Record<number, SuggestionData>;
  /** Show the private "Suggest a plan" button beside the message box. */
  canSuggest?: boolean;
  /** F8: the viewer's ratings of host replies. */
  ratings?: Record<number, boolean>;
  viewerId: string;
  members: ChatMember[];
  initialMessages: ChatMessage[];
}) {
  const { memberSpoke, photoShared, actions, hueOf } = useHostPulse();
  const [messages, setMessages] = useState(initialMessages);
  const [members, setMembers] = useState(() => new Map(initialMembers.map((m) => [m.id, m])));
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);
  const [arrived, setArrived] = useState<Set<number>>(() => new Set());
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState(0);
  const [menuIndex, setMenuIndex] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState(false);
  const typing = useTypingSignal();
  const seen = useRef(new Set(initialMessages.map((m) => m.id)));
  const lastTyping = useRef(0);

  const mentionList: MentionMember[] = useMemo(() => [...members.values()].map((m) => ({ id: m.id, name: m.name })), [members]);
  const typingNames = useMemo(() => new Map([...members.values()].map((m) => [m.id, m.name])), [members]);

  // The @ menu: the AI host first, then members, filtered by what's typed after "@".
  const query = menuDismissed ? null : mentionQuery(draft, caret);
  const options: MentionOption[] = useMemo(() => {
    if (!query) return [];
    const q = query.query.toLowerCase();
    const all: MentionOption[] = [
      { id: "host", name: "Host", hint: "AI host" },
      ...[...members.values()].filter((m) => m.id !== viewerId).map((m) => ({ id: m.id, name: m.name, hint: m.isPersona ? "simulated" : undefined })),
    ];
    return all.filter((o) => o.name.toLowerCase().includes(q)).slice(0, 8);
  }, [query, members, viewerId]);

  function pickMention(o: MentionOption) {
    if (!query) return;
    const before = draft.slice(0, query.start);
    const after = draft.slice(caret);
    const insert = `@${o.name} `;
    const next = before + insert + after;
    setDraft(next);
    const pos = before.length + insert.length;
    setCaret(pos);
    setMenuIndex(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(pos, pos);
    });
  }

  function onDraftChange(e: React.ChangeEvent<HTMLInputElement>) {
    const value = e.target.value;
    setDraft(value);
    setCaret(e.target.selectionStart ?? value.length);
    setMenuDismissed(false);
    setMenuIndex(0);
    // Tell the room we're typing, at most every 2.5s; empty input means we stopped.
    const now = Date.now();
    if (!value.trim()) {
      lastTyping.current = 0;
      typing(false);
    } else if (now - lastTyping.current > 2500) {
      lastTyping.current = now;
      typing(true);
    }
  }

  function onDraftKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (options.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setMenuIndex((i) => (i + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      pickMention(options[Math.min(menuIndex, options.length - 1)]);
    } else if (e.key === "Escape") {
      setMenuDismissed(true);
    }
  }
  // Phones: the composer buttons leave room for a one-word placeholder only.
  const [placeholder, setPlaceholder] = useState("Message…");
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const sync = () => setPlaceholder(mq.matches ? "Message the group, or @Host to ask your host…" : "Message…");
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Live updates from the community's room. The server already filtered them for this member.
  useLiveEvents((event) => {
    if (event.type === "resync") {
      // Catching up after a reconnect is quiet: those messages aren't arriving now.
      fetchMessages(communityId).then((rows) => {
        if (!rows) return;
        for (const r of rows) seen.current.add(r.id);
        setMessages(rows);
      });
      return;
    }
    if (event.type !== "message") return;
    const row = event.message as unknown as ChatMessage;
    // A new message from someone else sounds (an edit or a status change of one we have doesn't).
    if (row.sender_id !== viewerId && !seen.current.has(row.id)) {
      const sound = messageSound(row);
      if (sound) play(sound, { gapMs: sound === "receive" ? 700 : 1500, lateMs: sound === "receive" ? 400 : 2000 });
    }
    seen.current.add(row.id);
    setMessages((cur) => {
      if (cur.some((m) => m.id === row.id)) return cur.map((m) => (m.id === row.id ? { ...m, ...row } : m));
      return [...cur, row].sort((a, b) => a.id - b.id);
    });
    setArrived((cur) => new Set(cur).add(row.id));
    if (row.status === "visible" && row.sender_type === "member" && row.sender_id) memberSpoke(row.sender_id);
    if (row.photo_id) photoShared();
  });

  // Someone new joined: load their profile (visible once we share a community).
  useEffect(() => {
    const unknown = [
      ...new Set(messages.map((m) => m.sender_id).filter((id): id is string => !!id && !members.has(id))),
    ];
    if (unknown.length === 0) return;
    fetchProfiles(unknown).then((data) => {
      if (!data.length) return;
      setMembers((cur) => {
        const next = new Map(cur);
        for (const p of data)
          next.set(p.id, { id: p.id, name: p.display_name, avatarUrl: p.avatar_url, bio: p.bio, isPersona: p.is_persona });
        return next;
      });
    });
  }, [messages, members]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  // Simulated members only talk while someone is watching. The server enforces the real limits.
  const requestTurn = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    fetch(`/api/communities/${communityId}/simulate`, { method: "POST" }).catch(() => {});
  }, [communityId]);

  useEffect(() => {
    if (!simulate) return;
    let timer: ReturnType<typeof setTimeout>;
    const loop = () => {
      requestTurn();
      timer = setTimeout(loop, 22_000 + Math.random() * 8_000);
    };
    timer = setTimeout(loop, 2_500);
    return () => clearTimeout(timer);
  }, [simulate, requestTurn]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || sending) return;
    play("send"); // the whoosh goes with the tap, not after the round trip
    setSending(true);
    setError(null);
    lastTyping.current = 0;
    typing(false);
    const res = await sendMessage(communityId, body);
    setSending(false);
    if (!("message" in res) || !res.message) {
      setError(res.error ?? "Message not sent. Try again.");
      return;
    }
    const data = res.message as ChatMessage;
    seen.current.add(data.id);
    setDraft("");
    setMessages((cur) => (cur.some((m) => m.id === data.id) ? cur : [...cur, data]));
    setArrived((cur) => new Set(cur).add(data.id));
    memberSpoke(viewerId);
    if (simulate) {
      // Give the personas a chance to answer soon; the cooldown drops whichever call is early.
      setTimeout(requestTurn, 4_000);
      setTimeout(requestTurn, 21_000);
    }
  }

  return (
    <section aria-label="Group chat" className="relative flex min-w-0 flex-1 flex-col">
      <div className="relative flex-1 overflow-y-auto overscroll-contain px-4 pt-6 pb-4 sm:px-8">
        <div className="mx-auto w-full max-w-[680px]">
          {intro}
          <ol className="flex flex-col gap-5">
            {messages.map((m, i) => (
              <MessageItem
                key={m.id}
                message={m}
                sender={m.sender_id ? members.get(m.sender_id) : undefined}
                mine={m.sender_id === viewerId}
                viewerId={viewerId}
                mentionList={mentionList}
                hue={m.sender_id ? hueOf(m.sender_id) : "var(--seam-strong)"}
                action={m.sender_type === "host" ? actionFor(actions, m) : null}
                fresh={arrived.has(m.id)}
                onActions={(t) => setActionTarget(t)}
                idea={ideas[m.id]}
                rating={ratings[m.id] ?? null}
                viewerPerson={{ id: viewerId, name: "You", avatarUrl: members.get(viewerId)?.avatarUrl ?? null, hue: hueOf(viewerId) }}
                onEditHeld={(body) => {
                  setMessages((ms) => ms.filter((x) => x.id !== m.id));
                  setDraft(body);
                  inputRef.current?.focus();
                }}
                grouped={
                  i > 0 &&
                  messages[i - 1].sender_id === m.sender_id &&
                  messages[i - 1].sender_type === m.sender_type &&
                  m.sender_type === "member"
                }
              />
            ))}
          </ol>
          <div ref={bottomRef} />
        </div>
      </div>

      {dock}

      <form onSubmit={send} className="shrink-0 px-4 pb-5 sm:px-8">
        <div className="relative mx-auto w-full max-w-[680px]">
          <TypingBar names={typingNames} viewerId={viewerId} />
          <MentionMenu options={options} active={Math.min(menuIndex, Math.max(0, options.length - 1))} onPick={pickMention} />
          {error && (
            <p role="alert" className="mb-2 flex items-center gap-2 text-sm text-guard-ink">
              <ShieldAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden /> {error}
            </p>
          )}
          <div className="flex items-center gap-1.5 rounded-full border border-seam bg-raised p-1.5 transition-colors focus-within:border-host-ink">
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              className="flex h-10 items-center gap-2 rounded-full px-3 text-sm text-ink-2 transition-colors hover:bg-ground hover:text-ink"
            >
              <Camera className="size-[1.125rem]" strokeWidth={1.75} aria-hidden />
              <span className="hidden min-[420px]:inline">Photo</span>
              <span className="sr-only min-[420px]:hidden">Photo</span>
            </button>
            {canSuggest && <SuggestPlanButton communityId={communityId} compact />}
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <input
              id="chat-input"
              ref={inputRef}
              value={draft}
              onChange={onDraftChange}
              onKeyDown={onDraftKey}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
              onBlur={() => setMenuDismissed(true)}
              role="combobox"
              aria-controls="mention-menu"
              aria-expanded={options.length > 0}
              aria-autocomplete="list"
              maxLength={2000}
              autoComplete="off"
              placeholder={placeholder}
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-[0.9375rem] placeholder:text-ink-3 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="flex h-10 items-center gap-2 rounded-full bg-host px-4 text-sm font-semibold text-on-host transition-[opacity,transform] duration-300 ease-(--ease-flow) active:scale-95 disabled:opacity-40"
            >
              <SendHorizontal className="size-4" strokeWidth={2} aria-hidden />
              Send
            </button>
          </div>
        </div>
      </form>
      <MessageActionsSheet
        target={actionTarget}
        communityId={communityId}
        onClose={() => setActionTarget(null)}
        onReply={(name) => {
          setDraft((d) => `@${name} ${d}`);
          inputRef.current?.focus();
        }}
        onBlocked={(uid) => setMessages((ms) => ms.filter((x) => x.sender_id !== uid))}
        onUnblocked={() => window.location.reload()}
      />
      <PhotoDialog
        communityId={communityId}
        viewerId={viewerId}
        members={[...members.values()].map((m) => ({ id: m.id, name: m.name }))}
        open={photoOpen}
        onClose={() => setPhotoOpen(false)}
      />
    </section>
  );
}

/** The host action that posted this message (agent_actions.result.message_id), for the meta line. */
function actionFor(actions: HostAction[], m: ChatMessage): ActionMeta | null {
  const a = actions.find((x) => (x.result as { message_id?: number } | null)?.message_id === m.id);
  if (a) return actionMeta(a.tool, a.status);
  if (m.poll_id) return ACTIONS.create_poll;
  return null;
}

function MessageItem({
  message,
  sender,
  mine,
  viewerId,
  mentionList,
  grouped,
  fresh,
  hue,
  action,
  onActions,
  onEditHeld,
  idea,
  viewerPerson,
  rating,
}: {
  message: ChatMessage;
  sender?: ChatMember;
  mine: boolean;
  viewerId: string;
  mentionList: MentionMember[];
  grouped: boolean;
  fresh: boolean;
  hue: string;
  action: ActionMeta | null;
  onActions: (t: ActionTarget) => void;
  onEditHeld: (body: string) => void;
  idea?: SuggestionData;
  rating: boolean | null;
  viewerPerson: { id: string; name: string; avatarUrl: string | null; hue: string };
}) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const time = timeFmt.format(new Date(message.created_at));
  const enter = fresh ? "enter" : "";

  if (message.sender_type === "system") {
    return (
      <li className={`flex items-center gap-3 text-xs text-ink-3 ${enter}`}>
        <span className="h-px flex-1 bg-seam" aria-hidden />
        {message.body}
        <span className="h-px flex-1 bg-seam" aria-hidden />
      </li>
    );
  }

  if (message.sender_type === "host") {
    return (
      <li className={`flex gap-3 ${enter}`}>
        <HostOrb size={32} halo={false} still state="posting" className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="font-semibold text-host-ink">AI host</span>
            {action && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-2">
                <action.icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                {action.label}
              </span>
            )}
            <time className="tabular text-xs text-ink-3">{time}</time>
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words">
            <MessageText body={message.body} members={mentionList} viewerId={viewerId} />
          </p>
          {message.poll_id && <PollCard pollId={message.poll_id} viewerId={viewerId} />}
          {message.event_id && !message.poll_id && <EventCard eventId={message.event_id} viewerId={viewerId} />}
          {idea?.source === "member" && <SuggestionCard s={idea} viewer={viewerPerson} compact />}
          {action?.label === "Replied" && <RateHost messageId={message.id} initial={rating} />}
        </div>
      </li>
    );
  }

  const name = sender?.name ?? "Member";
  const removed = message.status === "removed";
  const held = message.status === "held";
  // Other social apps aren't held, but the people reading get a warning (the sender doesn't).
  const otherApp = !mine && !removed && !held ? otherAppMention(message.body) : null;

  const canAct = !mine && !removed && !!message.sender_id;
  const openActions = () => canAct && onActions({ messageId: message.id, senderId: message.sender_id!, senderName: name });

  return (
    <>
      <li
        className={`group relative flex gap-3 ${grouped ? "-mt-3.5" : ""} ${enter}`}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") pressTimer.current = setTimeout(openActions, 500);
        }}
        onPointerUp={() => clearTimeout(pressTimer.current)}
        onPointerLeave={() => clearTimeout(pressTimer.current)}
        onContextMenu={(e) => {
          if (canAct) {
            e.preventDefault();
            openActions();
          }
        }}
      >
        {canAct && (
          <button
            type="button"
            aria-label={`Message actions for ${name}`}
            onClick={openActions}
            className="absolute top-0 right-0 flex size-8 items-center justify-center rounded-full text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-raised focus-visible:opacity-100"
          >
            <Ellipsis className="size-4" aria-hidden />
          </button>
        )}
        <div className="w-8 shrink-0 pt-0.5">{!grouped && <Avatar name={name} url={sender?.avatarUrl ?? null} hue={hue} />}</div>
        <div className="min-w-0 flex-1">
          {!grouped && (
            <p className="text-sm">
              <span className="font-semibold">{mine ? "You" : name}</span>
              {sender?.isPersona && (
                <span className="ml-2 inline-flex items-center gap-1 text-xs text-ink-3">
                  <Sparkles className="size-3" strokeWidth={1.75} aria-hidden />
                  simulated
                </span>
              )}
              <time className="tabular ml-2 text-xs text-ink-3">{time}</time>
            </p>
          )}
          {removed ? (
            <p className="mt-1 inline-flex items-center gap-2 rounded-lg border border-dashed border-guard/50 px-3 py-1.5 text-sm text-guard-ink">
              <ShieldX className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              Removed by the host for safety
            </p>
          ) : (
            <p className={`mt-0.5 whitespace-pre-wrap break-words ${held ? "text-ink-2" : ""}`}>
              <MessageText body={message.body} members={mentionList} viewerId={viewerId} />
            </p>
          )}
          {otherApp && (
            <p role="note" className="mt-1 flex items-start gap-1.5 text-xs text-guard-ink">
              <ShieldAlert className="mt-px size-3.5 shrink-0" strokeWidth={1.75} aria-hidden />
              Heads up: {name} might be asking you to move to {otherApp}. Be wary of taking chats off Hostless.
            </p>
          )}
          {message.photo_id && !removed && <PhotoCard photoId={message.photo_id} />}
          {held && mine && <HeldNotice messageId={message.id} onEdit={onEditHeld} />}
        </div>
      </li>
      {idea && !held && !removed && <IdeaSpotted s={idea} viewer={viewerPerson} time={time} fresh={fresh} />}
    </>
  );
}
