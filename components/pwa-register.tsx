"use client";

import { useEffect } from "react";

/** Registers the service worker (notifications, installable app). Nothing renders. */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((err) => console.warn("service worker not registered", err));
  }, []);
  return null;
}
