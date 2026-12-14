"use client";

import { useRouter } from "next/navigation";
import { useLiveEvents } from "./live";

/** Re-renders the current tab when the server says shared state changed. */
export function LiveRefresh() {
  const router = useRouter();
  useLiveEvents((e) => {
    if ("type" in e && e.type === "refresh") router.refresh();
  });
  return null;
}
