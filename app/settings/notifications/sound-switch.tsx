"use client";

import { useSyncExternalStore } from "react";
import { Switch } from "@/components/ui/switch";
import { play } from "@/lib/sound/engine";
import { readSoundMuted, setSoundMuted, subscribeSoundPref } from "@/lib/sound/prefs";

/** This device's sound switch (also the onboarding host's mute button). Saved in the browser. */
export function SoundSwitch() {
  const muted = useSyncExternalStore(subscribeSoundPref, readSoundMuted, () => false);
  return (
    <Switch
      checked={!muted}
      aria-label="Sounds"
      onCheckedChange={(on) => {
        setSoundMuted(!on);
        if (on) setTimeout(() => play("pick-3"), 30); // a sample of what's back on
      }}
    />
  );
}
