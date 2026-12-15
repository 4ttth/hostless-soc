"use client";

import { Check, Vote } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { castVote, fetchPoll } from "@/app/actions/chat";
import { useLiveEvents } from "./live";
import { usePreloadedCards, type PollData, type PollVote } from "./card-data";
import { play } from "@/lib/sound/engine";

type Poll = PollData;
type VoteRow = PollVote;

export function PollCard({ pollId, viewerId }: { pollId: string; viewerId: string }) {
  const pre = usePreloadedCards().polls?.[pollId];
  const [poll, setPoll] = useState<Poll | null>(pre?.poll ?? null);
  const [votes, setVotes] = useState<VoteRow[]>(pre?.votes ?? []);
  const [error, setError] = useState<string | null>(null);
  // The viewer's vote while it is still saving: a reload triggered by someone else's vote must not
  // wipe it from the screen before the server has it.
  const saving = useRef<number | null>(null);

  const load = useCallback(async () => {
    const data = await fetchPoll(pollId);
    if (!data) return;
    setPoll(data.poll);
    const mineNow = saving.current;
    setVotes(mineNow == null ? data.votes : [...data.votes.filter((v) => v.user_id !== viewerId), { user_id: viewerId, option_index: mineNow }]);
  }, [pollId, viewerId]);

  useEffect(() => {
    if (pre) return;
    let cancelled = false;
    fetchPoll(pollId).then((data) => {
      if (cancelled || !data) return;
      setPoll(data.poll);
      setVotes(data.votes);
    });
    return () => {
      cancelled = true;
    };
  }, [pre, pollId]);
  // Votes and closing arrive live; after a reconnect, reload once.
  useLiveEvents((event) => {
    if ((event.type === "poll" && event.pollId === pollId) || event.type === "resync") void load();
  });

  if (!poll) return <div className="mt-3 h-28 animate-pulse rounded-2xl border border-seam" />;

  const mine = votes.find((v) => v.user_id === viewerId)?.option_index;
  const open = poll.status === "open";
  const total = votes.length;

  async function vote(index: number) {
    setError(null);
    if (index !== mine) play("vote");
    setVotes((cur) => [...cur.filter((v) => v.user_id !== viewerId), { user_id: viewerId, option_index: index }]);
    saving.current = index;
    const res = await castVote(pollId, index).catch(() => ({ ok: false }));
    saving.current = null;
    if (!res.ok) {
      setError("Vote not saved. Try again.");
      void load();
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-seam p-4">
      <p className="mb-3 flex items-start gap-2 font-semibold">
        <Vote className="mt-0.5 size-[1.125rem] shrink-0 text-host-ink" strokeWidth={1.75} aria-hidden />
        {poll.question}
      </p>
      <ul className="flex flex-col gap-2">
        {poll.options.map((option, i) => {
          const count = votes.filter((v) => v.option_index === i).length;
          const pct = total ? Math.round((count / total) * 100) : 0;
          const on = mine === i;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!open}
                onClick={() => vote(i)}
                aria-pressed={on}
                className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors disabled:cursor-default ${
                  on ? "border-host-ink" : "border-seam enabled:hover:border-seam-strong"
                }`}
              >
                <span
                  className="absolute inset-y-0 left-0 transition-[width] duration-700 ease-(--ease-flow) [background:color-mix(in_oklab,var(--host)_24%,transparent)]"
                  style={{ width: `${pct}%` }}
                  aria-hidden
                />
                <span className="relative flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    {on && <Check className="size-4 shrink-0 text-host-ink" strokeWidth={2.25} aria-hidden />}
                    {option}
                  </span>
                  <span className="tabular text-ink-2">{count}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-ink-3">
        <span className="tabular">{total}</span> vote{total === 1 ? "" : "s"} · {open ? "tap an option to vote" : "voting closed"}
      </p>
      {error && <p className="mt-1 text-xs text-guard-ink">{error}</p>}
    </div>
  );
}
