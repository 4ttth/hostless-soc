import { BellRing, CalendarPlus } from "lucide-react";
import Link from "next/link";

/** F2 on the invite card: add to calendar, and where reminders are set. */
export function RemindRow({ eventId }: { eventId: string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <a href={`/api/ics/${eventId}`} className="flex min-h-11 items-center gap-1.5 text-primary-ink underline-offset-4 hover:underline">
        <CalendarPlus className="size-4" strokeWidth={1.75} aria-hidden /> Add to calendar
      </a>
      <Link href="/settings/notifications" className="flex min-h-11 items-center gap-1.5 text-muted-foreground underline-offset-4 hover:underline">
        <BellRing className="size-4" strokeWidth={1.75} aria-hidden /> Remind me: day before · 2h before
      </Link>
    </div>
  );
}
