import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { getPrefs } from "@/lib/notify/prefs";
import { requireOnboardedUserId } from "@/lib/session";
import { PrefSwitch } from "./pref-switch";
import { SoundSwitch } from "./sound-switch";

const ROWS = [
  { key: "email_confirmed", title: "Meetup confirmed", body: "With a calendar file so it lands in your calendar." },
  { key: "email_day_before", title: "The day before", body: "Time, place and who's going." },
  { key: "email_2h", title: "2 hours before", body: "A nudge to head out." },
  { key: "email_changes", title: "Changes and cancellations", body: "If the time or place moves." },
  { key: "digest_weekly", title: "Weekly digest", body: "Your group's week ahead, every Monday." },
] as const;

/** F2 Profile → Notifications. */
export default async function NotificationsPage() {
  const userId = await requireOnboardedUserId();
  const prefs = await getPrefs(userId);
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-8">
      <Link href="/home" className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Back
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
        <p className="mt-1 text-muted-foreground">Email reminders for meetups you&apos;re going to. Every email has a one-tap way to turn them off.</p>
      </div>
      <ul className="rounded-2xl border border-border bg-card px-4">
        {ROWS.map((r) => (
          <li key={r.key} className="flex items-center gap-4 border-b border-border py-4 last:border-0">
            <div className="flex-1">
              <p className="font-semibold">{r.title}</p>
              <p className="text-sm text-muted-foreground">{r.body}</p>
            </div>
            <PrefSwitch prefKey={r.key} label={r.title} on={prefs[r.key]} />
          </li>
        ))}
      </ul>
      <div>
        <h2 className="text-lg font-semibold tracking-tight">On this device</h2>
        <p className="mt-1 text-sm text-muted-foreground">Saved in this browser, so set it on each device you use.</p>
      </div>
      <ul className="rounded-2xl border border-border bg-card px-4">
        <li className="flex items-center gap-4 py-4">
          <div className="flex-1">
            <p className="font-semibold">Sounds</p>
            <p className="text-sm text-muted-foreground">Soft sounds for messages, picks, votes and meetup updates.</p>
          </div>
          <SoundSwitch />
        </li>
      </ul>
    </main>
  );
}
