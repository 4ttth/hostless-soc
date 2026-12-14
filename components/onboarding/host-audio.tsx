"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HOST_LINES, MUSIC_SRC, voiceClip, type VoiceStep } from "@/lib/onboarding/host-voice";

// Onboarding sound: a quiet ambient loop under everything, and the host speaking one of three
// pre-recorded lines when each step opens. Browsers block audio until the person interacts, so
// playback starts on the first tap or key press if autoplay is refused. The mute choice persists.

// The files carry the real balance (voice clips at -16 LUFS, music at -30 LUFS), because iOS
// ignores element volume. These only add ducking on browsers that honour it.
const MUSIC_VOLUME = 0.8;
const MUSIC_DUCKED = 0.35;
const VOICE_VOLUME = 1;
const VOICE_DELAY_MS = 450;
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

const isVoiceStep = (s: string): s is VoiceStep => Object.hasOwn(HOST_LINES, s);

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

/** Plays the music and the step's voice line; returns the mute state and a toggle. */
export function useHostAudio(step: string | null) {
  const muted = useSyncExternalStore(subscribeMuted, readMuted, () => false);
  const [unlocked, setUnlocked] = useState(false);
  const music = useRef<HTMLAudioElement | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);
  const lastTake = useRef<Record<string, number>>({});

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
    const duck = () => fade(m, MUSIC_DUCKED, 300);
    const lift = () => fade(m, MUSIC_VOLUME, 900);
    v.addEventListener("play", duck);
    v.addEventListener("ended", lift);
    v.addEventListener("pause", lift);
    return () => {
      v.removeEventListener("play", duck);
      v.removeEventListener("ended", lift);
      v.removeEventListener("pause", lift);
      m.pause();
      v.pause();
      music.current = voice.current = null;
    };
  }, []);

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

  // Each step speaks one of its three lines (never the same take twice in a row).
  useEffect(() => {
    const v = voice.current;
    if (!v) return;
    v.pause();
    if (muted || !unlocked || !step || !isVoiceStep(step)) return;
    const prev = lastTake.current[step];
    const options = [1, 2, 3].filter((n) => n !== prev);
    const take = options[Math.floor(Math.random() * options.length)];
    lastTake.current[step] = take;
    const t = setTimeout(() => {
      v.src = voiceClip(step, take);
      v.volume = VOICE_VOLUME;
      v.play().catch(() => {});
    }, VOICE_DELAY_MS);
    return () => clearTimeout(t);
  }, [step, muted, unlocked]);

  const toggle = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, readMuted() ? "on" : "off");
    window.dispatchEvent(new Event(CHANGE_EVENT));
    setUnlocked(true);
  }, []);

  return { muted, toggle };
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
