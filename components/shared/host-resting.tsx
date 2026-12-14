import { HostOrb } from "@/components/orb";

// F4 member view: when the spending guard pauses a group's host, members see a calm notice,
// never an error. Chat and safety keep working.

export function HostRestingBadge() {
  return (
    <span className="flex items-center gap-1.5 rounded-full px-2 py-1 text-xs text-muted-foreground">
      <span className="size-1.5 rounded-full bg-subtle-foreground" aria-hidden />
      <span className="sr-only lg:not-sr-only">Host resting</span>
    </span>
  );
}

export function HostRestingCard({ untilTomorrow }: { untilTomorrow: boolean }) {
  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-3 sm:px-8">
      <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-6 py-5 text-center">
        <HostOrb size={36} halo={false} still className="opacity-60 grayscale" />
        <p className="font-semibold">{untilTomorrow ? "The host is resting until tomorrow" : "The host is resting for now"}</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          Chat works as normal and safety checks stay on. Meetups already planned won&apos;t change.
        </p>
      </div>
    </div>
  );
}
