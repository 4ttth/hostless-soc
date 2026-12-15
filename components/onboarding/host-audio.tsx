"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MUSIC_SRC, recordedTakes, voiceClip, type VoiceScript } from "@/lib/onboarding/host-voice";

// Onboarding sound: a quiet ambient loop under everything, and the host speaking one of three
// pre-recorded lines when each step opens (sign-up and "Start a group" each have their own script). Browsers block audio until the person interacts, so
// playback starts on the first tap or key press if autoplay is refused. The mute choice persists.

// The files carry the real balance (voice clips at -16 LUFS, music at -30 LUFS), because iOS
// ignores element volume. These only add ducking on browsers that honour it.
const MUSIC_VOLUME = 0.8;
const MUSIC_DUCKED = 0.35;
const VOICE_VOLUME = 1;
const VOICE_DELAY_MS = 450;
/** The longest a submit waits for the host to finish its line before moving on. */
const LINE_WAIT_CAP_MS = 7000;
const STORAGE_KEY = "hostless:onboarding-sound";

// The latest fade per element wins, so a duck and a lift never fight over the volume.
const fades = new WeakMap<HTMLAudioElement, number>();

function fade(el: HTMLAudioElement, to: number, ms = 600) {
  const from = el.volume;
  const start = performance.now();
  const id = (fades.get(el) ?? 0) + 1;
  fades.set(el, id);
  const tick = (now: number) => {
    if (fades.get(el) !== id) return;
    // A frame's timestamp can be a little earlier than `start`: clamp, or volume goes below 0 and throws.
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    el.volume = Math.min(1, Math.max(0, from + (to - from) * t));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// The saved on/off choice, read as an external store (localStorage isn't there during server render).
const CHANGE_EVENT = "hostless:onboarding-sound-change";
const subscribeMuted = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGE_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGE_EVENT, cb);
  };
};
const readMuted = () => localStorage.getItem(STORAGE_KEY) === "off";

/**
 * Plays the music and the step's voice line from `script`; returns the mute state, a toggle, and
 * `lineDone()`, which resolves once the current line has finished (at once if nothing is speaking).
 */
export function useHostAudio(script: VoiceScript, step: string | null) {
  const muted = useSyncExternalStore(subscribeMuted, readMuted, () => false);
  const [unlocked, setUnlocked] = useState(false);
  const music = useRef<HTMLAudioElement | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);
  const lastTake = useRef<Record<string, number>>({});
  // True from the moment a line is queued until it ends, fails or is stopped.
  const speaking = useRef(false);
  const waiters = useRef(new Set<() => void>());
  // Read by the element listeners below, which outlive a render: the latest switch states.
  const live = useRef({ muted, unlocked });
  useEffect(() => {
    live.current = { muted, unlocked };
  }, [muted, unlocked]);
  const settle = useCallback(() => {
    speaking.current = false;
    for (const done of [...waiters.current]) done();
  }, []);

  // Create the elements once; tear them down when leaving onboarding.
  useEffect(() => {
    const m = new Audio(MUSIC_SRC);
    m.loop = true;
    m.volume = 0;
    m.preload = "auto";
    music.current = m;
    const v = new Audio();
    v.preload = "auto";
    voice.current = v;
    // The music should be playing whenever sound is on: true unless muted, not yet unlocked, or
    // leaving onboarding. Phones pause it on their own (a voice line taking the audio, switching
    // apps, a stalled stream) and nothing restarted it, so it cut out until the next page.
    const wanted = () => live.current.unlocked && !live.current.muted && !document.hidden && music.current === m;
    const resume = () => {
      if (wanted() && m.paused) m.play().catch(() => {});
    };
    let retry: ReturnType<typeof setTimeout> | undefined;
    const onMusicPause = () => {
      clearTimeout(retry);
      // A voice line may have taken the audio: the lift after it resumes the music instead.
      retry = setTimeout(() => (v.paused ? resume() : undefined), 400);
    };
    const duck = () => fade(m, MUSIC_DUCKED, 300);
    const lift = () => {
      resume();
      fade(m, MUSIC_VOLUME, 900);
    };
    const onVisible = () => {
      if (!document.hidden) resume();
    };
    m.addEventListener("pause", onMusicPause);
    m.addEventListener("stalled", onMusicPause);
    document.addEventListener("visibilitychange", onVisible);
    v.addEventListener("play", duck);
    v.addEventListener("ended", lift);
    v.addEventListener("pause", lift);
    v.addEventListener("ended", settle);
    v.addEventListener("error", settle);
    return () => {
      clearTimeout(retry);
      m.removeEventListener("pause", onMusicPause);
      m.removeEventListener("stalled", onMusicPause);
      document.removeEventListener("visibilitychange", onVisible);
      v.removeEventListener("play", duck);
      v.removeEventListener("ended", lift);
      v.removeEventListener("pause", lift);
      v.removeEventListener("ended", settle);
      v.removeEventListener("error", settle);
      settle();
      m.pause();
      v.pause();
      music.current = voice.current = null;
    };
  }, [settle]);

  // Try to start right away; if the browser refuses, wait for the first interaction.
  useEffect(() => {
    if (muted || unlocked) return;
    const m = music.current;
    if (!m) return;
    let cancelled = false;
    m.play()
      .then(() => !cancelled && setUnlocked(true))
      .catch(() => {});
    // Start inside the gesture handler itself: some browsers (iOS Safari) only allow it there.
    const unlock = () => {
      m.play().catch(() => {});
      setUnlocked(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [muted, unlocked]);

  // Music follows the mute switch.
  useEffect(() => {
    const m = music.current;
    if (!m || !unlocked) return;
    if (muted) {
      fade(m, 0, 400);
      const t = setTimeout(() => m.pause(), 420);
      return () => clearTimeout(t);
    }
    m.play().catch(() => {});
    fade(m, voice.current && !voice.current.paused ? MUSIC_DUCKED : MUSIC_VOLUME, 1500);
  }, [muted, unlocked]);

  // Each step speaks one of its recorded takes (never the same take twice in a row when there's a choice).
  useEffect(() => {
    const v = voice.current;
    if (!v) return;
    v.pause();
    settle();
    if (muted || !unlocked || !step) return;
    const takes = recordedTakes(script, step);
    if (takes.length === 0) return;
    const prev = lastTake.current[step];
    const options = takes.length > 1 ? takes.filter((n) => n !== prev) : takes;
    const take = options[Math.floor(Math.random() * options.length)];
    lastTake.current[step] = take;
    speaking.current = true;
    const t = setTimeout(() => {
      v.src = voiceClip(script, step, take);
      v.volume = VOICE_VOLUME;
      v.play().catch(settle);
    }, VOICE_DELAY_MS);
    return () => {
      clearTimeout(t);
      settle();
    };
  }, [script, step, muted, unlocked, settle]);

  /** Resolves when the current line ends, or after a cap so a stuck clip never holds up the flow. */
  const lineDone = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!speaking.current) return resolve();
        const finish = () => {
          clearTimeout(cap);
          waiters.current.delete(finish);
          resolve();
        };
        const cap = setTimeout(finish, LINE_WAIT_CAP_MS);
        waiters.current.add(finish);
      }),
    [],
  );

  const toggle = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, readMuted() ? "on" : "off");
    window.dispatchEvent(new Event(CHANGE_EVENT));
    setUnlocked(true);
  }, []);

  return { muted, toggle, lineDone };
}

/** Once the server says where to go, let the host finish its line, then navigate there. */
export function useNavigateAfterLine(to: string | undefined, lineDone: () => Promise<void>) {
  const router = useRouter();
  useEffect(() => {
    if (!to) return;
    let live = true;
    lineDone().then(() => {
      if (live) router.push(to);
    });
    return () => {
      live = false;
    };
  }, [to, lineDone, router]);
}

export function SoundToggle({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  const Icon = muted ? VolumeX : Volume2;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={muted ? "Turn sound on" : "Turn sound off"}
      title={muted ? "Sound off" : "Sound on"}
      className="flex size-9 items-center justify-center rounded-full border border-seam bg-raised/70 text-ink-2 backdrop-blur transition-colors hover:text-ink"
    >
      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
