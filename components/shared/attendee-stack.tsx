import { Plus } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { namesPhrase } from "@/lib/time";
import { cn } from "@/lib/utils";

export type Person = { id: string; name: string; avatarUrl?: string | null; hue: string };

/** Overlapping avatars + "Ana, Paolo and 3 others" (social proof with real names and counts). */
export function AttendeeStack({
  people,
  total = people.length,
  max = 4,
  showNames = true,
  openSlot = false,
  size = 24,
  suffix,
  className,
}: {
  people: Person[];
  total?: number;
  max?: number;
  showNames?: boolean;
  /** A dashed "+" slot: room for one more. */
  openSlot?: boolean;
  size?: number;
  suffix?: string;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const label = namesPhrase(people.map((p) => p.name), total);
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {(shown.length > 0 || openSlot) && (
        <span className="flex shrink-0 items-center" aria-hidden>
          {shown.map((p, i) => (
            <Avatar
              key={p.id}
              name={p.name}
              src={p.avatarUrl}
              hue={p.hue}
              size={size}
              className={cn("ring-2 ring-background", i > 0 && "-ml-2")}
            />
          ))}
          {openSlot && (
            <span
              style={{ width: size, height: size }}
              className={cn(
                "flex items-center justify-center rounded-full border border-dashed border-primary-ink text-primary-ink ring-2 ring-background",
                shown.length > 0 && "-ml-2",
              )}
            >
              <Plus className="size-3" strokeWidth={2.25} />
            </span>
          )}
        </span>
      )}
      {showNames && label && (
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {label}
          {suffix ? ` ${suffix}` : ""}
        </span>
      )}
    </div>
  );
}
