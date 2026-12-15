"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HostOrb } from "@/components/orb";
import { splitMentions, type MentionMember } from "@/lib/chat/mentions";
import { play } from "@/lib/sound/engine";
import { useLiveEvents } from "./live";

/** A message body with @mentions highlighted (yours stands out more). */
export function MessageText({ body, members, viewerId }: { body: string; members: MentionMember[]; viewerId: string }) {
  const parts = useMemo(() => splitMentions(body, members), [body, members]);
  return (
    <>
      {parts.map((p, i) =>
        p.mention ? (
          <span
            key={i}
            className={`rounded-md px-1 font-medium ${
              p.mention === viewerId
                ? "bg-host text-on-host"
                : p.mention === "host"
                  ? "bg-host/15 text-host-ink"
                  : "bg-seam/70 text-ink"
            }`}
          >
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

export type MentionOption = { id: string; name: string; hint?: string };

/** The @ menu above the composer. `active` is the highlighted row (arrow keys move it). */
export function MentionMenu({ options, active, onPick }: { options: MentionOption[]; active: number; onPick: (o: MentionOption) => void }) {
  if (options.length === 0) return null;
  return (
    <ul
      id="mention-menu"
      role="listbox"
      aria-label="Mention someone"
      className="enter absolute bottom-full left-0 z-30 mb-2 max-h-64 w-72 overflow-y-auto rounded-2xl border border-seam bg-raised p-1.5 shadow-xl"
    >
      {options.map((o, i) => (
        <li key={o.id} role="option" aria-selected={i === active}>
          <button
            type="button"
            // Keep focus in the input: pick on mousedown, before the blur.
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(o);
            }}
            className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm ${i === active ? "bg-ground" : "hover:bg-ground"}`}
          >
            {o.id === "host" ? (
              <HostOrb size={22} halo={false} still />
            ) : (
              <span className="grid size-[22px] place-items-center rounded-full bg-seam text-[0.7rem] font-semibold">{o.name[0]?.toUpperCase()}</span>
            )}
            <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
            {o.hint && <span className="text-xs text-ink-3">{o.hint}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

const TYPING_TTL_MS = 6000;

/** "Ana is typing…" / "AI host is thinking…" from the live room. */
export function TypingBar({ names, viewerId }: { names: Map<string, string>; viewerId: string }) {
  const [typing, setTyping] = useState<Map<string, number>>(() => new Map());
  const typingRef = useRef(typing);
  useEffect(() => {
    typingRef.current = typing;
  });

  useLiveEvents((event) => {
    if (event.type === "typing") {
      if (event.userId === viewerId) return;
      // Someone starts typing: a light rattle (not on every keystroke update, and not too often).
      if (event.active && !typingRef.current.has(event.userId)) play("typing", { gapMs: 4000 });
      setTyping((cur) => {
        const next = new Map(cur);
        if (event.active) next.set(event.userId, Date.now() + TYPING_TTL_MS);
        else next.delete(event.userId);
        return next;
      });
    } else if (event.type === "message") {
      // Their message arrived: they're done typing.
      const m = event.message as { sender_id?: string | null; sender_type?: string };
      const id = m.sender_type === "host" ? "host" : m.sender_id;
      if (id) setTyping((cur) => (cur.has(id) ? new Map([...cur].filter(([k]) => k !== id)) : cur));
    }
  });

  // Forget anyone whose last "typing" is too old (a closed tab never sends "stop").
  useEffect(() => {
    if (typing.size === 0) return;
    const t = setInterval(() => {
      setTyping((cur) => {
        const now = Date.now();
        const next = new Map([...cur].filter(([, until]) => until > now));
        return next.size === cur.size ? cur : next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [typing.size]);

  const host = typing.has("host");
  const people = [...typing.keys()].filter((id) => id !== "host").map((id) => names.get(id) ?? "Someone");
  if (!host && people.length === 0) return <div className="h-6" aria-hidden />;

  const who =
    people.length === 0
      ? ""
      : people.length === 1
        ? `${people[0]} is typing`
        : people.length === 2
          ? `${people[0]} and ${people[1]} are typing`
          : `${people.length} people are typing`;
  return (
    <p className="flex h-6 items-center gap-2 px-3 text-xs text-ink-2" aria-live="polite">
      <span className="flex gap-0.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 rounded-full bg-ink-3 motion-safe:animate-bounce" style={{ animationDelay: `${i * 140}ms` }} />
        ))}
      </span>
      {host && <span className="font-medium text-host-ink">AI host is thinking{who ? "," : "…"}</span>}
      {who && <span>{who}…</span>}
    </p>
  );
}
