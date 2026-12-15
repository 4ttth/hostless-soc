"use client";

import { Check, LoaderCircle, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { pop } from "@/components/onboarding/kit";
import { radii, surfaceAngle } from "@/lib/ui/globe";
import { hueFor } from "@/lib/ui/hue";
import { play, playPick } from "@/lib/sound/engine";
import { GlobeSound } from "@/lib/sound/globe";

// Interests as bubbles riding the bands of a slowly turning globe. Each band of latitude drifts at
// its own pace, alternating direction, so the globe seems to swirl. Drag sideways to spin it, up or
// down to tilt it; hover slows it so a mouse can aim; tap a bubble to pick it. A search field above
// finds one by name or adds your own. Holding, spinning and picking all have sound (lib/sound/globe.ts).
//
// Kept light for phones: one rAF loop, no blur, styles written only when they change, and the loop
// sleeps while the globe is off screen or the tab is hidden.

/** A stable shuffle (seeded), so the order looks random but doesn't jump between renders. */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Bands evenly spaced in height (so rows never crowd at the poles), top to bottom. */
const BAND_Y = [-0.84, -0.63, -0.42, -0.21, 0, 0.21, 0.42, 0.63, 0.84];
/** Drift per band in rad/s; alternating signs make neighbouring bands turn against each other. */
const BAND_SPEED = [0.05, -0.065, 0.08, -0.06, 0.07, -0.075, 0.06, -0.07, 0.05];
const TILT = -0.22; // the globe leans its top toward you a little, so the bands read as rings

type Bubble = { tag: string; band: number; base: number };
type Written = { t: string; o: string; z: string; p: string };

/** Spread the tags over the bands in proportion to each band's circumference. */
function layout(tags: string[]): Bubble[] {
  const weights = BAND_Y.map((y) => Math.sqrt(1 - y * y));
  const total = weights.reduce((a, b) => a + b, 0);
  const counts = weights.map((w) => Math.max(1, Math.floor((w / total) * tags.length)));
  // Hand out what rounding left over, widest bands first.
  const order = weights.map((w, i) => [w, i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0, left = tags.length - counts.reduce((a, b) => a + b, 0); left > 0; k++, left--) counts[order[k % order.length][1]]++;
  const out: Bubble[] = [];
  let next = 0;
  counts.forEach((n, band) => {
    const shift = band * 0.7; // stagger bands so bubbles don't line up in columns
    for (let j = 0; j < n && next < tags.length; j++) out.push({ tag: tags[next++], band, base: (j / n) * Math.PI * 2 + shift });
  });
  return out;
}

export function InterestSphere({
  options,
  selected,
  max,
  onToggle,
  onAddCustom,
  seed = 7,
}: {
  options: readonly string[];
  selected: string[];
  max: number;
  /** `rect` is where the bubble was on screen (the host's firefly flies from there). */
  onToggle: (tag: string, rect: DOMRect) => void;
  /** Adds a typed interest (normalized on the server). Omit to only allow listed ones. */
  onAddCustom?: (raw: string) => Promise<{ ok: true; tag: string } | { ok: false; reason: string }>;
  seed?: number;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLButtonElement | null)[]>([]);
  const bubbles = useMemo(() => layout(shuffled(options, seed)), [options, seed]);
  const motion = useRef({
    bands: BAND_SPEED.map(() => 0), // each band's own drift angle
    spin: 0, // the whole globe's turn (from dragging)
    spinVel: 0,
    tilt: TILT,
    hover: false,
    drag: null as null | { x: number; y: number; t: number; id: number; moved: boolean },
    focus: -1,
  });
  const swiped = useRef(false);
  const [sound] = useState(() => new GlobeSound());
  useEffect(() => () => sound.dispose(), [sound]);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const full = selected.length >= max;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const m = motion.current;
    const written: Written[] = bubbles.map(() => ({ t: "", o: "", z: "", p: "" }));
    let size = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => (size = { w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);

    let raf = 0;
    let last = performance.now();
    let lastSpin = m.spin;
    let speed = 0; // how fast the globe is actually turning (rad/s), smoothed
    let visible = true;
    let pace = 1; // eases toward 0.15 under the mouse, so bubbles hold still enough to click

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      pace += ((m.hover || m.focus >= 0 ? 0.15 : 1) - pace) * Math.min(1, dt * 4);
      if (!reduce) m.bands.forEach((_, b) => (m.bands[b] += BAND_SPEED[b] * pace * dt));
      if (!m.drag) {
        m.spin += m.spinVel * dt;
        m.spinVel *= Math.pow(0.08, dt); // a fling coasts, then settles
        m.tilt += (TILT - m.tilt) * Math.min(1, dt * 2.5); // and the tilt springs back
      }
      speed += ((m.spin - lastSpin) / Math.max(dt, 1e-3) - speed) * Math.min(1, dt * 12);
      lastSpin = m.spin;
      sound.frame(m.spin, speed);
      if (m.focus >= 0) {
        // Keyboard focus: turn the focused bubble's band so it faces you.
        const f = bubbles[m.focus];
        const angle = f.base + m.bands[f.band] + m.spin;
        const off = Math.atan2(Math.sin(angle), Math.cos(angle));
        m.bands[f.band] -= off * Math.min(1, dt * 6);
      }

      const { rx, ry } = radii(size.w, size.h);
      const cx = size.w / 2;
      const cy = size.h / 2;
      const ct = Math.cos(m.tilt);
      const st = Math.sin(m.tilt);
      bubbles.forEach((b, i) => {
        const node = els.current[i];
        if (!node) return;
        const y0 = BAND_Y[b.band];
        const ring = Math.sqrt(1 - y0 * y0);
        const a = b.base + m.bands[b.band] + m.spin;
        const x = Math.sin(a) * ring;
        const z0 = Math.cos(a) * ring;
        // Tilt around the horizontal axis.
        const y = y0 * ct - z0 * st;
        const z = y0 * st + z0 * ct;
        const depth = (z + 1) / 2; // 0 back … 1 front
        const scale = 0.5 + depth * 0.55;
        const t = `translate3d(${(cx + x * rx).toFixed(1)}px,${(cy + y * ry).toFixed(1)}px,0) translate(-50%,-50%) scale(${scale.toFixed(3)})`;
        const o = (0.12 + depth * depth * 0.88).toFixed(2);
        const zi = String(1 + Math.round(depth * 40));
        const p = z < -0.15 ? "none" : "auto";
        const w = written[i];
        if (w.t !== t) node.style.transform = w.t = t;
        if (w.o !== o) node.style.opacity = w.o = o;
        if (w.z !== zi) node.style.zIndex = w.z = zi;
        if (w.p !== p) node.style.pointerEvents = w.p = p;
      });
      raf = visible && !document.hidden ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      // The loop is about to sleep (off screen, tab hidden): let the sound settle with it.
      if (!visible || document.hidden) {
        sound.frame(m.spin, 0);
        sound.release();
      }
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", wake);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [bubbles, sound]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const m = motion.current;
    m.drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, moved: false };
    m.spinVel = 0;
    swiped.current = false;
    sound.hold();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const m = motion.current;
    const d = m.drag;
    const el = stage.current;
    if (!d || d.id !== e.pointerId || !el) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    if (!d.moved) {
      d.moved = true;
      swiped.current = true;
      m.focus = -1;
      el.setPointerCapture(e.pointerId);
    }
    // Grab the globe: the bubble under your finger follows it, wherever you touch, edge included.
    // A fixed turn per pixel left the rim sluggish (rim bubbles barely move as the globe turns).
    const box = el.getBoundingClientRect();
    const { rx, ry } = radii(box.width, box.height);
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height / 2;
    const turn = surfaceAngle((e.clientX - cx) / rx) - surfaceAngle((d.x - cx) / rx);
    m.spin += turn;
    m.spinVel = (turn / Math.max(8, e.timeStamp - d.t)) * 1000;
    // Dragging down rolls the front of the globe down with your finger.
    const roll = surfaceAngle((e.clientY - cy) / ry) - surfaceAngle((d.y - cy) / ry);
    m.tilt = Math.max(-0.75, Math.min(0.45, m.tilt - roll));
    d.x = e.clientX;
    d.y = e.clientY;
    d.t = e.timeStamp;
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const m = motion.current;
    if (!m.drag || m.drag.id !== e.pointerId) return;
    m.drag = null;
    sound.release();
    m.spinVel = Math.max(-6, Math.min(6, m.spinVel));
    if (stage.current?.hasPointerCapture(e.pointerId)) stage.current.releasePointerCapture(e.pointerId);
    // The click that ends a swipe has fired by now; let the next tap (or Enter) through.
    setTimeout(() => (swiped.current = false), 0);
  };

  // Every pick and un-pick goes through here, so each has its sound (picks climb the scale).
  const toggle = (tag: string, rect: DOMRect) => {
    if (selected.includes(tag)) play("unpick");
    else playPick(selected.length);
    onToggle(tag, rect);
  };

  const pick = (tag: string, el: HTMLElement) => {
    if (swiped.current) return; // that was a swipe, not a tap
    if (!selected.includes(tag) && full) {
      setNote(`You can pick up to ${max}. Tap one of your picks below to swap it out.`);
      return;
    }
    setNote(null);
    if (!selected.includes(tag) && el.firstElementChild instanceof HTMLElement) pop(el.firstElementChild);
    toggle(tag, el.getBoundingClientRect());
  };

  // Search: finds listed interests by name, or adds your own.
  const q = typed.trim().toLowerCase();
  // Best first: the exact name, then names starting with what you typed, then names containing it
  // (typing "ai" must find "ai", not "painting").
  const rank = (o: string) => (o.toLowerCase() === q ? 0 : o.toLowerCase().startsWith(q) ? 1 : 2);
  const matches = q
    ? options
        .filter((o) => o.toLowerCase().includes(q) && !selected.includes(o))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, 6)
    : [];
  const exactTag = options.find((o) => o.toLowerCase() === q);
  const exact = !!exactTag;

  async function addTyped() {
    if (!onAddCustom || !q || checking) return;
    if (full) return setNote(`You can pick up to ${max}.`);
    setChecking(true);
    setNote(null);
    const res = await onAddCustom(typed.trim());
    setChecking(false);
    if (!res.ok) return setNote(res.reason);
    playPick(selected.length);
    setTyped("");
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div data-anim className="flex flex-col gap-2">
        <label className="flex items-center gap-2 rounded-2xl border border-seam bg-raised/80 px-3.5 focus-within:border-host-ink">
          <Search className="size-4 shrink-0 text-ink-3" strokeWidth={1.75} aria-hidden />
          <span className="sr-only">Find or add an interest</span>
          <input
            data-noenter="1"
            value={typed}
            maxLength={60}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (exactTag && selected.includes(exactTag)) {
                  setTyped(""); // already one of your picks
                } else if (matches[0] && (exact || !onAddCustom)) {
                  toggle(matches[0], e.currentTarget.getBoundingClientRect());
                  setTyped("");
                } else void addTyped();
              }
              if (e.key === "Escape") setTyped("");
            }}
            placeholder={onAddCustom ? "Find one, or add your own (e.g. ukulele)" : "Find an interest"}
            className="min-w-0 flex-1 bg-transparent py-3 text-base placeholder:text-ink-3 focus:outline-none sm:text-sm"
          />
          {typed && (
            <button type="button" onClick={() => setTyped("")} className="text-ink-3 hover:text-ink" aria-label="Clear">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </label>
        {(matches.length > 0 || (q && !exact && onAddCustom)) && (
          <div className="flex flex-wrap gap-1.5">
            {matches.map((m) => (
              <button
                key={m}
                type="button"
                disabled={full}
                onClick={(e) => {
                  toggle(m, e.currentTarget.getBoundingClientRect());
                  setTyped("");
                }}
                className="rounded-full border border-seam bg-raised/80 px-3 py-1.5 text-sm hover:border-seam-strong disabled:opacity-40"
              >
                {m}
              </button>
            ))}
            {q && !exact && onAddCustom && (
              <button
                type="button"
                onClick={addTyped}
                disabled={checking}
                className="flex items-center gap-1.5 rounded-full bg-host px-3 py-1.5 text-sm font-medium text-on-host disabled:opacity-60"
              >
                {checking ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
                Add &ldquo;{typed.trim()}&rdquo;
              </button>
            )}
          </div>
        )}
      </div>

      <div
        ref={stage}
        data-anim
        role="group"
        aria-label="Interests. Drag to spin the globe; tap to pick."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerEnter={(e) => e.pointerType === "mouse" && (motion.current.hover = true)}
        onPointerLeave={() => (motion.current.hover = false)}
        // touch-none: every drag on the globe turns it (pan-y let the page take vertical drags, and a
        // drag that started a little off horizontal got cancelled mid-spin).
        className="relative -mx-6 h-[min(50vh,25rem)] cursor-grab touch-none overflow-hidden overscroll-contain select-none [contain:layout_paint] active:cursor-grabbing sm:mx-0"
      >
        {/* The globe's faint body: a soft lit disc behind the bubbles, painted once. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 aspect-square h-[92%] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_38%_30%,rgb(255_255_255/0.55),color-mix(in_oklab,var(--host)_14%,transparent)_45%,transparent_70%)] dark:bg-[radial-gradient(circle_at_38%_30%,rgb(255_255_255/0.08),color-mix(in_oklab,var(--host)_10%,transparent)_45%,transparent_70%)]"
        />
        {bubbles.map((b, i) => {
          const on = selected.includes(b.tag);
          return (
            <button
              key={b.tag}
              ref={(el) => {
                els.current[i] = el;
              }}
              type="button"
              aria-pressed={on}
              onClick={(e) => pick(b.tag, e.currentTarget)}
              onFocus={(e) => {
                // Only keyboard focus turns the globe; a mouse click must not move the bubble mid-click.
                if (e.currentTarget.matches(":focus-visible")) motion.current.focus = i;
              }}
              onBlur={() => (motion.current.focus = -1)}
              style={{ ["--hue" as string]: hueFor(b.tag) }}
              className="absolute top-0 left-0 rounded-full will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-host-ink"
            >
              <span
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs sm:px-3.5 sm:text-[0.8125rem] whitespace-nowrap transition-[background,box-shadow,color] duration-300 ${
                  on
                    ? "bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.8),var(--hue)_62%)] font-semibold text-[#0d1a05] shadow-[0_0_22px_-4px_var(--hue)]"
                    : "border border-white/50 bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.8),rgb(255_255_255/0.25)_48%,color-mix(in_oklab,var(--hue)_26%,transparent))] text-ink shadow-[inset_0_-6px_14px_-8px_color-mix(in_oklab,var(--hue)_65%,transparent)] dark:border-white/15 dark:bg-[radial-gradient(circle_at_30%_20%,rgb(255_255_255/0.2),rgb(255_255_255/0.04)_48%,color-mix(in_oklab,var(--hue)_30%,transparent))]"
                }`}
              >
                {on && <Check className="size-3" strokeWidth={2.75} aria-hidden />}
                {b.tag}
              </span>
            </button>
          );
        })}
      </div>

      {note && (
        <p role="alert" className="text-sm text-guard-ink">
          {note}
        </p>
      )}

      <div data-anim className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-ink-3 uppercase">
          Your picks <span className="tabular">{selected.length}/{max}</span>
        </p>
        {selected.length === 0 ? (
          <p className="text-sm text-ink-3">Tap bubbles to add them here.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {selected.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => toggle(tag, e.currentTarget.getBoundingClientRect())}
                className="flex items-center gap-1 rounded-full py-1 pr-2 pl-3 text-sm font-medium text-[#0d1a05]"
                style={{ background: hueFor(tag) }}
                aria-label={`Remove ${tag}`}
              >
                {tag}
                <X className="size-3.5" strokeWidth={2.25} aria-hidden />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
