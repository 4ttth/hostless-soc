"use client";

import { useEffect } from "react";
import { installSoundUnlock, play, type SoundName } from "@/lib/sound/engine";

// Push sounds: browsers can't give a push notification a custom sound, so when Hostless is open
// and visible the service worker shows the notification silently and hands its sound to the page
// (public/sw.js). With the app closed, the phone plays its own notification tone.
const PUSH_SOUNDS = new Set<string>([
  "receive",
  "plan",
  "join",
  "notif-confirmed",
  "notif-day-before",
  "notif-2h",
  "notif-changed",
  "notif-cancelled",
  "notif-digest",
] satisfies SoundName[]);

/** Wakes the UI sounds on the first interaction and plays the sounds of pushes that arrive while open. Renders nothing. */
export function SoundBoot() {
  useEffect(() => {
    installSoundUnlock();
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: string; sound?: string } | null;
      if (d?.type === "hostless:sound" && d.sound && PUSH_SOUNDS.has(d.sound)) play(d.sound as SoundName, { gapMs: 1500, lateMs: 2000 });
    };
    sw.addEventListener("message", onMessage);
    return () => sw.removeEventListener("message", onMessage);
  }, []);
  return null;
}
