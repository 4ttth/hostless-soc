// The interest globe's sound. Three layers, all steered by the globe's own motion:
//   hold  → a warm pad swells in while a finger rests on the globe, breathes while it stays, and
//           fades out on release. It's a seamless loop that is faded, never cut, so there's no seam
//           and no sound stopping halfway.
//   spin  → a soft bed of air whose level and brightness follow how fast the globe turns,
//   ticks → and a wooden tick each time the turning globe brings the next slot to the front:
//           faster spins tick faster, a little higher and a little brighter.
// A quick tap on a bubble never gets as far as the pad (it waits a beat), so picking stays crisp.

import { play, startLoop, type LoopVoice } from "./engine";

const PAD_LEVEL = 0.6;
const PAD_DELAY_MS = 160; // a tap is shorter than this
const IDLE_DISPOSE_MS = 4000;
const TICK_STEP = (Math.PI * 2) / 14; // a tick per 1/14 turn
const MIN_TICK_SPEED = 0.25; // rad/s; slower than this is the globe settling, not a spin

export class GlobeSound {
  private pad: LoopVoice | null = null;
  private air: LoopVoice | null = null;
  private held = false;
  private padTimer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private lastSlot: number | null = null;
  private airLevel = 0;

  hold() {
    this.held = true;
    clearTimeout(this.idleTimer);
    clearTimeout(this.padTimer);
    this.padTimer = setTimeout(() => {
      if (!this.held) return;
      this.pad ??= startLoop("globe-pad", { cutoff: 500, breathe: true });
      this.pad?.level(PAD_LEVEL, 0.55); // ~1.5 s to full: a swell, not a switch
      this.pad?.cutoff(2600, 1.6); // and it opens up slowly while held
    }, PAD_DELAY_MS);
  }

  release() {
    this.held = false;
    clearTimeout(this.padTimer);
    this.pad?.level(0, 0.45);
    this.pad?.cutoff(600, 0.8);
    this.scheduleIdle();
  }

  /**
   * Call every animation frame with the globe's turn angle and its speed (rad/s). Ticks when the
   * turn crosses into the next slot, and keeps the air bed in step with the speed.
   */
  frame(spin: number, speed: number) {
    const s = Math.abs(speed);
    const slot = Math.floor(spin / TICK_STEP);
    if (this.lastSlot !== null && slot !== this.lastSlot && s > MIN_TICK_SPEED) {
      const k = Math.min(1, s / 6);
      play("globe-tick", { rate: 0.94 + k * 0.22, gain: 0.35 + k * 0.5, gapMs: 38 });
    }
    this.lastSlot = slot;

    const target = s > MIN_TICK_SPEED ? Math.min(0.55, 0.12 + s * 0.09) : 0;
    if (Math.abs(target - this.airLevel) < 0.01) return;
    if (target > 0) {
      clearTimeout(this.idleTimer);
      this.air ??= startLoop("globe-air", { cutoff: 700 });
      this.air?.cutoff(700 + Math.min(1, s / 5) * 3000, 0.15);
    }
    this.air?.level(target, target > this.airLevel ? 0.08 : 0.35);
    this.airLevel = target;
    if (target === 0) this.scheduleIdle();
  }

  /** Lets the loops go once everything has faded out (they're restarted on the next touch). */
  private scheduleIdle() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.held || this.airLevel > 0) return;
      this.pad?.dispose();
      this.air?.dispose();
      this.pad = this.air = null;
    }, IDLE_DISPOSE_MS);
  }

  dispose() {
    clearTimeout(this.padTimer);
    clearTimeout(this.idleTimer);
    this.pad?.dispose();
    this.air?.dispose();
    this.pad = this.air = null;
  }
}
