"use client";

import { Hand } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { waveAt } from "@/app/actions/home";
import { Avatar } from "@/components/ui/avatar";

/** F10 waves: a light hello to someone who's around. */
export function WaveList({ communityId, people }: { communityId: string; people: { id: string; name: string; avatarUrl: string | null; hue: string; active: boolean }[] }) {
  const [waved, setWaved] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  if (!people.length) return null;
  return (
    <ul className="flex flex-col">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3 border-b border-border py-2.5 last:border-0">
          <Avatar name={p.name} src={p.avatarUrl} hue={p.hue} size={32} />
          <span className="flex-1 text-sm">
            {p.name}
            {p.active && <span className="ml-2 text-xs text-primary-ink">around today</span>}
          </span>
          <button
            type="button"
            disabled={pending || waved.has(p.id)}
            onClick={() =>
              start(async () => {
                const r = await waveAt(communityId, p.id);
                if (r.error) return void toast.error(r.error);
                setWaved((w) => new Set(w).add(p.id));
                toast.success(r.sent ? `You waved at ${p.name}` : `You already waved at ${p.name} today`);
              })
            }
            className="flex min-h-11 items-center gap-1.5 rounded-full border border-border px-3 text-sm transition-colors hover:border-border-strong disabled:opacity-50"
          >
            <Hand className="size-4" aria-hidden /> {waved.has(p.id) ? "Waved" : "Wave"}
          </button>
        </li>
      ))}
    </ul>
  );
}
