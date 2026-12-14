"use client";

import { LoaderCircle, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { hueFor } from "@/lib/ui/hue";

// Interests as bubbles floating on a slowly turning sphere. Swipe or drag to spin it; tap a bubble to
// pick it. The "+" bubble in the middle finds one by name or adds your own. Bubbles are real buttons
// (keyboard focus turns the sphere to face them), positioned in 3D each frame without React renders.

type Vec = [number, number, number];
type Mat = [number, number, number, number, number, number, number, number, number];

const IDENTITY: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function mul(a: Mat, b: Mat): Mat {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}
const rotY = (t: number): Mat => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)];
const rotX = (t: number): Mat => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)];
const apply = (m: Mat, v: Vec): Vec => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

/** Evenly spread points on a unit sphere (Fibonacci lattice). */
function lattice(n: number): Vec[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(golden * i) * r, y, Math.sin(golden * i) * r] as Vec;
  });
}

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
  const bubbles = useRef<(HTMLButtonElement | null)[]>([]);
  const items = useMemo(() => shuffled(options, seed), [options, seed]);
  const points = useMemo(() => lattice(items.length), [items.length]);
  const motion = useRef({ m: IDENTITY, vx: 0, vy: 0, dragging: false, moved: false, lastX: 0, lastY: 0, focus: -1 });
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const full = selected.length >= max;

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let size = { w: el.clientWidth, h: el.clientHeight };
    const ro = new ResizeObserver(() => (size = { w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    const start = performance.now();

    const frame = (now: number) => {
      const s = motion.current;
      const t = (now - start) / 1000;
      if (s.focus >= 0) {
        // Turn the focused bubble toward the viewer.
        const [x, y, z] = apply(s.m, points[s.focus]);
        s.m = mul(rotX(Math.atan2(y, Math.hypot(x, z)) * 0.12), mul(rotY(-Math.atan2(x, z) * 0.12), s.m));
      } else if (!s.dragging) {
        if (!reduce) s.vx += (0.0025 - s.vx) * 0.02; // drift back to a slow spin
        s.m = mul(rotX(s.vy), mul(rotY(s.vx), s.m));
        s.vy *= 0.94;
        if (reduce) s.vx *= 0.9;
      }
      const R = Math.min(size.w, size.h) * 0.42;
      const cx = size.w / 2;
      const cy = size.h / 2;
      points.forEach((p, i) => {
        const b = bubbles.current[i];
        if (!b) return;
        const [x, y, z] = apply(s.m, p);
        const depth = (z + 1) / 2; // 0 back … 1 front
        const wobble = reduce ? 0 : Math.sin(t * 0.9 + i * 1.7) * 3;
        const scale = 0.55 + depth * 0.55;
        b.style.transform = `translate(-50%, -50%) translate3d(${(cx + x * R).toFixed(1)}px, ${(cy + y * R + wobble).toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        b.style.opacity = (0.18 + depth * 0.82).toFixed(2);
        b.style.zIndex = String(1 + Math.round(depth * 100));
        b.style.pointerEvents = z < -0.25 ? "none" : "auto";
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [points]);

  const onPointerDown = (e: React.PointerEvent) => {
    const s = motion.current;
    s.dragging = true;
    s.moved = false;
    s.focus = -1;
    s.lastX = e.clientX;
    s.lastY = e.clientY;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s = motion.current;
    if (!s.dragging) return;
    const dx = e.clientX - s.lastX;
    const dy = e.clientY - s.lastY;
    if (!s.moved && Math.hypot(dx, dy) < 5) return;
    if (!s.moved) {
      s.moved = true;
      stage.current?.setPointerCapture(e.pointerId);
    }
    s.lastX = e.clientX;
    s.lastY = e.clientY;
    s.vx = dx * 0.006;
    s.vy = -dy * 0.006;
    s.m = mul(rotX(s.vy), mul(rotY(s.vx), s.m));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const s = motion.current;
    s.dragging = false;
    if (stage.current?.hasPointerCapture(e.pointerId)) stage.current.releasePointerCapture(e.pointerId);
  };

  const pick = (tag: string, el: HTMLElement) => {
    if (motion.current.moved) return; // that was a swipe, not a tap
    if (!selected.includes(tag) && full) {
      setNote(`You can pick up to ${max}. Tap one of your picks below to swap it out.`);
      return;
    }
    setNote(null);
    onToggle(tag, el.getBoundingClientRect());
  };

  // The "+" panel: finds listed interests by name, or adds your own.
  const q = typed.trim().toLowerCase();
  const matches = q ? options.filter((o) => o.toLowerCase().includes(q) && !selected.includes(o)).slice(0, 6) : [];
  const exact = options.some((o) => o.toLowerCase() === q);

  async function addTyped() {
    if (!onAddCustom || !q || checking) return;
    if (full) return setNote(`You can pick up to ${max}.`);
    setChecking(true);
    setNote(null);
    const res = await onAddCustom(typed.trim());
    setChecking(false);
    if (!res.ok) return setNote(res.reason);
    setTyped("");
    setAdding(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={stage}
        data-anim
        role="group"
        aria-label="Interests. Drag to spin; tap to pick."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="relative h-[min(52vh,26rem)] w-full cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
      >
        {items.map((tag, i) => {
          const on = selected.includes(tag);
          const hue = hueFor(tag);
          return (
            <button
              key={tag}
              ref={(el) => {
                bubbles.current[i] = el;
              }}
              type="button"
              aria-pressed={on}
              onClick={(e) => pick(tag, e.currentTarget)}
              onFocus={() => {
                motion.current.focus = i;
                motion.current.moved = false;
              }}
              onBlur={() => (motion.current.focus = -1)}
              style={{ ["--hue" as string]: hue }}
              className={`absolute top-0 left-0 rounded-full px-3.5 py-1.5 text-[0.8125rem] whitespace-nowrap will-change-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-host-ink ${
                on
                  ? "bg-[radial-gradient(circle_at_30%_25%,rgb(255_255_255/0.85),var(--hue)_60%)] font-semibold text-[#0d1a05] shadow-[0_0_22px_-2px_var(--hue)]"
                  : "border border-white/40 bg-[radial-gradient(circle_at_30%_22%,rgb(255_255_255/0.7),rgb(255_255_255/0.12)_45%,color-mix(in_oklab,var(--hue)_22%,transparent))] text-ink shadow-[inset_0_-6px_14px_-8px_color-mix(in_oklab,var(--hue)_60%,transparent)] backdrop-blur-[1px] dark:border-white/15 dark:bg-[radial-gradient(circle_at_30%_22%,rgb(255_255_255/0.22),rgb(255_255_255/0.04)_45%,color-mix(in_oklab,var(--hue)_28%,transparent))]"
              }`}
            >
              {tag}
            </button>
          );
        })}

        {/* The middle bubble: find or add an interest. */}
        <button
          type="button"
          onClick={() => {
            if (motion.current.moved) return;
            setAdding((a) => !a);
            setNote(null);
          }}
          aria-expanded={adding}
          className="absolute top-1/2 left-1/2 z-[120] grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-host text-on-host shadow-[0_0_30px_-4px_var(--host)] transition-transform hover:scale-110 active:scale-95"
          aria-label={adding ? "Close" : "Find or add an interest"}
        >
          {adding ? <X className="size-5" strokeWidth={2.25} aria-hidden /> : <Plus className="size-6" strokeWidth={2.25} aria-hidden />}
        </button>

        {adding && (
          <div
            className="enter absolute inset-x-3 bottom-3 z-[130] flex flex-col gap-2 rounded-2xl border border-seam bg-raised/95 p-3 shadow-xl backdrop-blur"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <label className="flex items-center gap-2 rounded-xl border border-seam bg-ground px-3 focus-within:border-host-ink">
              <Search className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden />
              <span className="sr-only">Find or add an interest</span>
              <input
                autoFocus
                data-noenter="1"
                value={typed}
                maxLength={60}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (matches[0] && (exact || !onAddCustom)) {
                      const el = e.currentTarget;
                      onToggle(matches[0], el.getBoundingClientRect());
                      setTyped("");
                    } else void addTyped();
                  }
                  if (e.key === "Escape") setAdding(false);
                }}
                placeholder="Find one, or type your own (e.g. ukulele)"
                className="min-w-0 flex-1 bg-transparent py-2 text-sm placeholder:text-ink-3 focus:outline-none"
              />
            </label>
            {(matches.length > 0 || (q && !exact && onAddCustom)) && (
              <div className="flex flex-wrap gap-1.5">
                {matches.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={full}
                    onClick={(e) => {
                      onToggle(m, e.currentTarget.getBoundingClientRect());
                      setTyped("");
                    }}
                    className="rounded-full border border-seam px-3 py-1 text-sm hover:border-seam-strong disabled:opacity-40"
                  >
                    {m}
                  </button>
                ))}
                {q && !exact && onAddCustom && (
                  <button
                    type="button"
                    onClick={addTyped}
                    disabled={checking}
                    className="flex items-center gap-1.5 rounded-full bg-host px-3 py-1 text-sm font-medium text-on-host disabled:opacity-60"
                  >
                    {checking ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
                    Add &ldquo;{typed.trim()}&rdquo;
                  </button>
                )}
              </div>
            )}
          </div>
        )}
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
                onClick={(e) => onToggle(tag, e.currentTarget.getBoundingClientRect())}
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
