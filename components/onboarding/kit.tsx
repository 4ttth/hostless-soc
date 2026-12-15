"use client";

import gsap from "gsap";
import { ArrowLeft, ArrowRight, Check, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { HostOrb } from "@/components/orb";

// The step-by-step frame shared by sign-up onboarding and "Start a group": the three.js scene
// behind, step pills and a progress line on top, and a glass panel whose content animates in.

// Steps differ in which animated parts they have; an empty selection is expected, not an error.
gsap.config({ nullTargetWarn: false });

export const field =
  "w-full rounded-2xl border border-seam bg-raised/80 px-4 py-3 text-lg transition-colors placeholder:text-ink-3 focus:border-host-ink focus:outline-none";

const ease = "expo.out";

/** A small spring when something is picked. */
export const pop = (el: HTMLElement) => gsap.fromTo(el, { scale: 0.86 }, { scale: 1, duration: 0.6, ease: "elastic.out(1.2, 0.4)" });

/** Headline whose words rise into place one after another. */
export function Title({ children }: { children: string }) {
  return (
    <h1 className="text-[2rem] leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-[2.6rem]" aria-label={children}>
      {children.split(" ").map((w, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <span className="inline-block overflow-hidden pb-[0.08em] align-bottom" aria-hidden>
            <span data-word className="inline-block">
              {w}
            </span>
          </span>
        </Fragment>
      ))}
    </h1>
  );
}

export function Chip({
  on,
  onToggle,
  children,
  disabled,
}: {
  on: boolean;
  onToggle: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      data-chip
      aria-pressed={on}
      disabled={disabled && !on}
      onClick={onToggle}
      className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors duration-300 ease-(--ease-flow) disabled:opacity-40 ${
        on ? "border-host bg-host font-medium text-on-host" : "border-seam bg-raised/70 hover:border-seam-strong"
      }`}
    >
      {on && <Check className="-ml-0.5 size-3.5" strokeWidth={2.5} aria-hidden />}
      {children}
    </button>
  );
}

/** Step state with validation: moving forward stops at the first step that isn't complete. */
export function useSteps<S extends string>(steps: S[], validate: (s: S) => string | null) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);

  const go = (to: number) => {
    if (to > index) {
      for (let i = index; i < to; i++) {
        const err = validate(steps[i]);
        if (err) {
          setError(err);
          setIndex(i);
          gsap.fromTo(panel.current, { x: -8 }, { x: 0, duration: 0.5, ease: "elastic.out(1, 0.3)" });
          return;
        }
      }
    }
    setError(null);
    setDir(to > index ? 1 : -1);
    setIndex(Math.max(0, Math.min(steps.length - 1, to)));
  };

  return {
    index,
    step: steps[index],
    dir,
    go,
    error,
    panel,
    last: index === steps.length - 1,
    percent: Math.round((index / Math.max(1, steps.length - 1)) * 100),
  };
}

/** Panel entrance: the panel slides in, words rise, then fields and chips follow in a stagger. */
function useEntrance(panel: RefObject<HTMLDivElement | null>, key: string, dir: number) {
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    const mm = gsap.matchMedia();
    mm.add(
      { motion: "(prefers-reduced-motion: no-preference)", reduce: "(prefers-reduced-motion: reduce)" },
      (ctx) => {
        if (ctx.conditions?.reduce) {
          gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25 });
          return;
        }
        const tl = gsap.timeline();
        tl.fromTo(el, { x: 40 * dir, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease });
        tl.fromTo(el.querySelectorAll("[data-word]"), { yPercent: 110 }, { yPercent: 0, duration: 0.8, stagger: 0.045, ease }, 0.05);
        tl.fromTo(
          el.querySelectorAll("[data-anim]"),
          { y: 18, opacity: 0, filter: "blur(6px)" },
          { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.7, stagger: 0.07, ease },
          0.2,
        );
        tl.fromTo(
          el.querySelectorAll("[data-chip]"),
          { scale: 0.8, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.45, stagger: { each: 0.012, from: "start" }, ease: "back.out(2)" },
          0.3,
        );
      },
      el,
    );
    el.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    return () => mm.revert();
  }, [panel, key, dir]);
}

/**
 * Follow the active field: when a text field in the panel gets focus, or the on-screen keyboard
 * opens or resizes, scroll just enough to keep that field above the keyboard. The panel sits low
 * on phones and the first field is focused without scrolling (so the slide-in doesn't jump), which
 * otherwise leaves it hidden behind the iPhone keyboard.
 */
function useFollowFocus(panel: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const vv = window.visualViewport;
    let timer = 0;
    const follow = () => {
      window.clearTimeout(timer);
      // Wait for the keyboard and the entrance animation to settle before measuring.
      timer = window.setTimeout(() => {
        const el = document.activeElement;
        if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || !panel.current?.contains(el)) return;
        const r = el.getBoundingClientRect();
        const top = (vv?.offsetTop ?? 0) + 72; // keep clear of the header
        const bottom = (vv?.offsetTop ?? 0) + (vv?.height ?? window.innerHeight) - 16;
        if (r.bottom > bottom) window.scrollBy({ top: r.bottom - bottom, behavior: "smooth" });
        else if (r.top < top) window.scrollBy({ top: r.top - top, behavior: "smooth" });
      }, 150);
    };
    document.addEventListener("focusin", follow);
    vv?.addEventListener("resize", follow);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("focusin", follow);
      vv?.removeEventListener("resize", follow);
    };
  }, [panel]);
}

export type StepMeta = { icon: LucideIcon; label: string };

/**
 * The page frame around a step flow. `hidden` carries the real form fields (the visible controls
 * only edit a draft); Enter moves to the next step everywhere except text areas and opted-out inputs.
 */
export function StepFrame<S extends string>({
  steps,
  meta,
  flow,
  pending,
  homeHref,
  scene,
  action,
  hidden,
  aside,
  children,
}: {
  steps: S[];
  meta: Record<S, StepMeta>;
  flow: ReturnType<typeof useSteps<S>>;
  pending: boolean;
  homeHref: string;
  scene: ReactNode;
  action: (form: FormData) => void;
  hidden: ReactNode;
  /** Extra controls at the right end of the header (e.g. the sound toggle). */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const { index, go, panel, last, percent, dir, step } = flow;
  const panelKey = pending ? "pending" : step;
  useEntrance(panel, panelKey, dir);
  useFollowFocus(panel);

  return (
    <div className="relative flex min-h-app flex-col">
      {scene}
      <header className="flex items-center justify-between px-5 pt-5 sm:px-10">
        <Link href={homeHref} className="flex items-center gap-2.5 text-[1.0625rem] font-semibold tracking-tight">
          <HostOrb size={24} halo={false} still />
          Hostless
        </Link>
        <div className="flex items-center gap-2">
          <ol className="hidden items-center gap-1 sm:flex" aria-label="Steps">
          {steps.map((s, i) => {
            const Icon = meta[s].icon;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  disabled={pending}
                  aria-current={i === index ? "step" : undefined}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition-colors ${
                    i === index ? "bg-raised font-medium text-ink ring-1 ring-seam" : i < index ? "text-ink-2 hover:text-ink" : "text-ink-3"
                  }`}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} aria-hidden />
                  {meta[s].label}
                </button>
              </li>
            );
          })}
          </ol>
          {aside}
        </div>
      </header>

      <div className="mx-5 mt-4 h-0.5 overflow-hidden rounded-full bg-seam sm:mx-10" aria-hidden>
        <div className="h-full rounded-full bg-host transition-[width] duration-700 ease-(--ease-flow)" style={{ width: `${pending ? 100 : percent}%` }} />
      </div>

      <form action={action} className="flex flex-1 flex-col">
        {hidden}
        <div className="flex flex-1 items-end pt-[38vh] pb-10 lg:items-center lg:pt-6">
          <div className="w-full px-5 sm:px-10 lg:ml-auto lg:w-[min(46rem,55vw)] lg:pr-16">
            <div
              ref={panel}
              key={panelKey}
              className="flex flex-col gap-6 rounded-[1.75rem] border border-seam/70 bg-ground/70 p-6 shadow-[0_30px_80px_-40px_rgb(0_0_0/0.45)] backdrop-blur-xl sm:p-8"
              onKeyDown={(e) => {
                const target = e.target as HTMLElement;
                if (e.key === "Enter" && !(target instanceof HTMLTextAreaElement) && !target.dataset.noenter && !last && !pending) {
                  e.preventDefault();
                  go(index + 1);
                }
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

/** Next (or Continue) for a step, with an optional label. */
export function NextButton({ onClick, children = "Continue" }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button
      type="button"
      data-anim
      onClick={onClick}
      className="group flex items-center gap-2 rounded-full bg-host px-6 py-3 font-semibold text-on-host transition-transform duration-300 ease-(--ease-flow) hover:scale-[1.03] active:scale-[0.97]"
    >
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
    </button>
  );
}

/** Back + Continue, or Back + the submit button on the last step. */
export function StepNav({ flow, submitLabel }: { flow: { index: number; last: boolean; go: (to: number) => void }; submitLabel: string }) {
  const { index, last, go } = flow;
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      {index > 0 ? (
        <button type="button" data-anim onClick={() => go(index - 1)} className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-ink-2 hover:text-ink">
          <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden /> Back
        </button>
      ) : (
        <span />
      )}
      {last ? (
        <button
          type="submit"
          data-anim
          className="group flex items-center gap-2 rounded-full bg-host px-6 py-3 font-semibold text-on-host transition-transform duration-300 ease-(--ease-flow) hover:scale-[1.03] active:scale-[0.97]"
        >
          {submitLabel}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} aria-hidden />
        </button>
      ) : (
        <NextButton onClick={() => go(index + 1)} />
      )}
    </div>
  );
}
