"use client";

import { useEffect } from "react";

/** Chrome's install offer (Android): fired once, early, so it is kept here for the install guide. */
export type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window {
    __hostlessInstall?: InstallPrompt | null;
  }
}

export const INSTALLABLE_EVENT = "hostless:installable";

/** Registers the service worker (notifications, installable app) and keeps the install offer. Nothing renders. */
export function PwaRegister() {
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault(); // shown from our own guide instead of Chrome's mini-bar
      window.__hostlessInstall = e as InstallPrompt;
      window.dispatchEvent(new Event(INSTALLABLE_EVENT));
    };
    const installed = () => {
      window.__hostlessInstall = null;
      window.dispatchEvent(new Event(INSTALLABLE_EVENT));
    };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => console.warn("service worker not registered", err));
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}
