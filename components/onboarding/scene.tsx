"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HostOrb, type OrbState } from "@/components/orb";
import type { OnboardingEngine, Phase } from "./engine";

export type { Phase } from "./engine";

/**
 * Full-screen three.js backdrop for sign-up and onboarding. The engine (and three.js) load only
 * after mount, and only when the browser allows motion and has WebGL; otherwise the lightweight
 * CSS host orb stands in, so the flow works everywhere.
 */
export function OnboardingScene({
  phase,
  motes,
  times = 0,
  privacy = false,
  cityPulse = 0,
  originFor = () => null,
  fallbackSize = 220,
}: {
  phase: Phase;
  motes: { id: string; color: string }[];
  times?: number;
  privacy?: boolean;
  /** Increment to send a pulse across the ground (a city was picked). */
  cityPulse?: number;
  /** Where on screen a new interest was picked, so its firefly launches from there. */
  originFor?: (id: string) => { x: number; y: number } | null;
  fallbackSize?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<OnboardingEngine | null>(null);
  const [mode, setMode] = useState<"loading" | "3d" | "fallback">("loading");
  const latest = useRef({ phase, motes, times, privacy, originFor });
  useLayoutEffect(() => {
    latest.current = { phase, motes, times, privacy, originFor };
  });

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = (() => {
      try {
        return !!document.createElement("canvas").getContext("webgl2");
      } catch {
        return false;
      }
    })();
    if (reduce || !gl || !canvas.current) {
      setMode("fallback");
      return;
    }
    let disposed = false;
    let observer: ResizeObserver | null = null;
    import("./engine")
      .then(({ OnboardingEngine }) => {
        if (disposed || !canvas.current) return;
        const e = new OnboardingEngine(canvas.current);
        engine.current = e;
        const fit = () => e.resize(window.innerWidth, window.innerHeight);
        fit();
        observer = new ResizeObserver(fit);
        observer.observe(document.documentElement);
        const l = latest.current;
        e.setPhase(l.phase);
        e.syncMotes(l.motes, l.originFor);
        e.setTimes(l.times);
        e.setPrivacy(l.privacy);
        e.start();
        setMode("3d");
      })
      .catch((err) => {
        console.warn("onboarding scene unavailable", err);
        setMode("fallback");
      });
    return () => {
      disposed = true;
      observer?.disconnect();
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);

  useEffect(() => engine.current?.setPhase(phase), [phase]);
  useEffect(() => engine.current?.syncMotes(motes, latest.current.originFor), [motes]);
  useEffect(() => engine.current?.setTimes(times), [times]);
  useEffect(() => engine.current?.setPrivacy(privacy), [privacy]);
  useEffect(() => {
    if (cityPulse > 0) engine.current?.pulseCity();
  }, [cityPulse]);

  const orbState: OrbState = phase === "matching" ? "thinking" : phase === "privacy" ? "privacy" : motes.length ? "listening" : "idle";
  return (
    <>
      <canvas
        ref={canvas}
        aria-hidden
        className={`pointer-events-none fixed inset-0 -z-10 h-full w-full transition-opacity duration-1000 ${mode === "3d" ? "opacity-100" : "opacity-0"}`}
      />
      {mode === "fallback" && (
        <div className="flex justify-center lg:fixed lg:top-1/2 lg:left-[22vw] lg:-translate-x-1/2 lg:-translate-y-1/2">
          <HostOrb size={fallbackSize} state={orbState} motes={motes.map((m) => ({ id: m.id, hue: m.color }))} label="Your AI host" />
        </div>
      )}
    </>
  );
}
