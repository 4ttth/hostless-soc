"use client";

import { Bell, BellOff, BellRing, LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription } from "@/app/actions/push";

type State = "unsupported" | "ios-install" | "blocked" | "off" | "on" | "busy";

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Turns push notifications on or off for this browser. iPhones only allow push for an app added to
 * the Home Screen, so there it explains that first.
 */
export function NotifyToggle({ vapidKey, compact = false }: { vapidKey: string | null; compact?: boolean }) {
  const [state, setState] = useState<State>("busy");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      let next: State;
      if (!vapidKey || !("serviceWorker" in navigator)) next = "unsupported";
      else if (!("PushManager" in window)) next = ios && !standalone ? "ios-install" : "unsupported";
      else if (Notification.permission === "denied") next = "blocked";
      else {
        const reg = await navigator.serviceWorker.ready;
        next = (await reg.pushManager.getSubscription()) ? "on" : "off";
      }
      if (!cancelled) setState(next);
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, [vapidKey]);

  async function toggle() {
    if (!vapidKey) return;
    setError(null);
    const was = state;
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (was === "on" && existing) {
        await removePushSubscription(existing.endpoint);
        await existing.unsubscribe();
        setState("off");
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        setState(Notification.permission === "denied" ? "blocked" : "off");
        return;
      }
      const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(vapidKey) }));
      const res = await savePushSubscription(sub.toJSON());
      if (!res.ok) {
        await sub.unsubscribe();
        setError(res.error ?? "Couldn't turn on notifications.");
        setState("off");
        return;
      }
      setState("on");
    } catch (err) {
      console.warn("notifications", err);
      setError("Couldn't turn on notifications in this browser.");
      setState("off");
    }
  }

  if (state === "unsupported") return null;
  const label =
    state === "on"
      ? "Notifications on"
      : state === "blocked"
        ? "Notifications blocked"
        : state === "ios-install"
          ? "Add to Home Screen for alerts"
          : "Turn on notifications";
  const Icon = state === "busy" ? LoaderCircle : state === "on" ? BellRing : state === "blocked" ? BellOff : Bell;

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={toggle}
        disabled={state === "busy" || state === "blocked" || state === "ios-install"}
        title={
          state === "blocked"
            ? "Notifications are blocked for this site in your browser settings."
            : state === "ios-install"
              ? "On iPhone, tap Share → Add to Home Screen, then open Hostless from there to turn on notifications."
              : label
        }
        aria-pressed={state === "on"}
        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm transition-colors disabled:cursor-default ${
          state === "on" ? "text-host-ink" : "text-ink-2 hover:text-ink"
        }`}
      >
        <Icon className={`size-4 ${state === "busy" ? "animate-spin" : ""}`} strokeWidth={1.75} aria-hidden />
        <span className={compact ? "sr-only" : "hidden sm:inline"}>{label}</span>
      </button>
      {error && (
        <span role="alert" className="absolute top-full right-0 z-50 mt-1 w-56 rounded-xl border border-seam bg-raised p-2 text-xs text-guard-ink shadow">
          {error}
        </span>
      )}
    </span>
  );
}
