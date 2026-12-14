import { Globe2, Lock, MapPin, UsersRound } from "lucide-react";
import type { ReactNode } from "react";
import { groupGradient } from "@/lib/ui/gradient";

export type GroupCardData = {
  id: string;
  name: string;
  description: string | null;
  city: string;
  interests: string[];
  visibility: "public" | "private";
  members: number;
};

/** A group at a glance: its gradient cover, name, place, size, privacy. */
export function GroupCard({ group, footer, badge }: { group: GroupCardData; footer?: ReactNode; badge?: ReactNode }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-seam bg-raised transition-colors hover:border-seam-strong">
      <div className="relative aspect-[12/5] w-full" style={groupGradient(group.id)}>
        {badge && <div className="absolute top-3 left-3">{badge}</div>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="leading-snug font-semibold tracking-tight">{group.name}</h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
          <span className="flex items-center gap-1">
            <MapPin className="size-3.5" strokeWidth={1.75} aria-hidden />
            {group.city}
          </span>
          <span className="flex items-center gap-1">
            <UsersRound className="size-3.5" strokeWidth={1.75} aria-hidden />
            <span className="tabular">{group.members}</span> member{group.members === 1 ? "" : "s"}
          </span>
          <span className="flex items-center gap-1">
            {group.visibility === "private" ? (
              <Lock className="size-3.5" strokeWidth={1.75} aria-hidden />
            ) : (
              <Globe2 className="size-3.5" strokeWidth={1.75} aria-hidden />
            )}
            {group.visibility === "private" ? "Private" : "Public"}
          </span>
        </p>
        {group.description && <p className="line-clamp-2 text-sm text-ink-2">{group.description}</p>}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {group.interests.slice(0, 4).map((i) => (
            <span key={i} className="rounded-full border border-seam px-2 py-0.5 text-xs text-ink-2">
              {i}
            </span>
          ))}
        </div>
        {footer && <div className="mt-auto pt-3">{footer}</div>}
      </div>
    </article>
  );
}
