// Hostless UI sounds, played through one shared Web Audio graph. The files are built in LMMS (see
// brand/sound/build.py) and all tuned to D major pentatonic, so sounds that overlap never clash.
//
// Browsers only let a page make sound after the person interacts with it, so the context starts on
// the first tap or key press (installSoundUnlock). Until then, and while sound is off, the page is
// hidden, or the file hasn't loaded in time, play() simply does nothing: these sounds are garnish.

import { readSoundMuted } from "./prefs";
import { LOOPS } from "./loops.gen";

export type SoundName =
  | "send"
  | "receive"
  | "typing"
  | "plan"
  | "vote"
  | "pick-1"
  | "pick-2"
  | "pick-3"
  | "pick-4"
  | "pick-5"
  | "unpick"
  | "rsvp"
  | "join"
  | "notif-confirmed"
  | "notif-day-before"
  | "notif-2h"
  | "notif-changed"
  | "notif-cancelled"
  | "notif-digest"
  | "globe-tick"
  | "globe-pad"
  | "globe-air";

/** Overall level. The files are mastered quiet; this keeps them well under the host's voice. */
const MASTER = 0.8;
/** Small taps load first; the rest load in the background once sound is unlocked. */
const EARLY: SoundName[] = ["send", "receive", "typing", "vote", "pick-1", "pick-2", "pick-3", "pick-4", "pick-5", "unpick", "globe-tick"];
const LATER: SoundName[] = ["plan", "rsvp", "join", "notif-confirmed", "notif-day-before", "notif-2h", "notif-changed", "notif-cancelled", "notif-digest"];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
const lastPlayed = new Map<SoundName, number>();

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = typeof window === "undefined" ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!AC) return null;
  // iOS: Web Audio follows the ringer switch by default, so on silent the app made no sound at all.
  // "playback" plays through the switch (the in-app sound toggle still mutes everything); the cost
  // is that iOS pauses the person's own music when a sound plays.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session && session.type !== "playback") session.type = "playback";
  ctx = new AC({ latencyHint: "interactive" });
  master = ctx.createGain();
  master.gain.value = MASTER;
  master.connect(ctx.destination);
  return ctx;
}

function load(name: SoundName): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    const c = audio();
    if (!c) return Promise.resolve(null);
    p = fetch(`/sounds/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .catch(() => {
        buffers.delete(name); // try again next time
        return null;
      });
    buffers.set(name, p);
  }
  return p;
}

let installed = false;

/** Starts the audio context on the first interaction (the only moment browsers allow it), then loads the sounds. */
export function installSoundUnlock() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const unlock = () => {
    if (readSoundMuted()) return; // stay asleep; a later interaction can still wake it
    const c = audio();
    if (!c) return;
    if (c.state !== "running") c.resume().catch(() => {});
    for (const n of EARLY) load(n);
    setTimeout(() => LATER.forEach(load), 1500);
  };
  for (const type of ["pointerdown", "touchend", "keydown", "click"]) window.addEventListener(type, unlock, { capture: true, passive: true });
}

const ready = () => !!ctx && ctx.state === "running" && !readSoundMuted() && document.visibilityState === "visible";

/**
 * Plays a sound once. `gapMs` drops repeats closer together than that; `lateMs` drops it if the
 * file takes longer than that to arrive (feedback that comes late is worse than none).
 */
export function play(name: SoundName, opts: { rate?: number; gain?: number; gapMs?: number; lateMs?: number } = {}) {
  if (!ready()) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1e9) < (opts.gapMs ?? 60)) return;
  lastPlayed.set(name, now);
  load(name).then((buf) => {
    if (!buf || !ctx || !master || !ready() || performance.now() - now > (opts.lateMs ?? 300)) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    const g = ctx.createGain();
    g.gain.value = opts.gain ?? 1;
    src.connect(g).connect(master);
    src.start();
    src.onended = () => g.disconnect();
  });
}

const PICKS: SoundName[] = ["pick-1", "pick-2", "pick-3", "pick-4", "pick-5"];
/** Picking interests climbs the scale: the nth pick plays the nth note. */
export const playPick = (alreadyPicked: number) => play(PICKS[Math.max(0, alreadyPicked) % PICKS.length]);

/** A sound that keeps playing until stopped, steered while it plays (level and brightness). */
export type LoopVoice = {
  /** Glide the level (0…1) with time constant `tau` seconds. */
  level: (v: number, tau?: number) => void;
  /** Glide the low-pass cutoff (Hz). */
  cutoff: (hz: number, tau?: number) => void;
  /** Disconnect everything (call once the level has faded to 0). */
  dispose: () => void;
};

/**
 * Starts a seamless loop at level 0. `breathe` adds a slow swell to its level and brightness, so a
 * held sound keeps moving instead of sitting still. Returns null when sound isn't available.
 */
export function startLoop(name: SoundName, opts: { cutoff?: number; breathe?: boolean } = {}): LoopVoice | null {
  const c = ctx;
  if (!c || !master || !ready()) return null;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = opts.cutoff ?? 1200;
  filter.Q.value = 0.5;
  const breath = c.createGain(); // 1 ± a little, from the LFO
  const level = c.createGain();
  level.gain.value = 0;
  filter.connect(breath).connect(level).connect(master);

  const extras: AudioNode[] = [];
  let lfo: OscillatorNode | null = null;
  if (opts.breathe) {
    lfo = c.createOscillator();
    lfo.frequency.value = 0.17; // one slow breath every ~6 s
    const toLevel = c.createGain();
    toLevel.gain.value = 0.14;
    const toCutoff = c.createGain();
    toCutoff.gain.value = 260;
    lfo.connect(toLevel).connect(breath.gain);
    lfo.connect(toCutoff).connect(filter.frequency);
    lfo.start();
    extras.push(toLevel, toCutoff);
  }

  let src: AudioBufferSourceNode | null = null;
  let disposed = false;
  load(name).then((buf) => {
    if (!buf || disposed || !ctx) return;
    src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const span = LOOPS[name];
    if (span) {
      src.loopStart = span.start;
      src.loopEnd = span.end;
    }
    src.connect(filter);
    src.start(0, span?.start ?? 0);
  });

  return {
    level(v, tau = 0.2) {
      level.gain.setTargetAtTime(v, c.currentTime, tau);
    },
    cutoff(hz, tau = 0.3) {
      filter.frequency.setTargetAtTime(hz, c.currentTime, tau);
    },
    dispose() {
      disposed = true;
      try {
        src?.stop();
        lfo?.stop();
      } catch {
        // already stopped
      }
      for (const n of [src, lfo, filter, breath, level, ...extras]) n?.disconnect();
    },
  };
}
