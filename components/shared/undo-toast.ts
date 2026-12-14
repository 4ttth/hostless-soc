"use client";

import { toast } from "sonner";

/** "You're in. The walk is on." with an Undo button for 4 seconds (Nielsen #3, user control). */
export function undoToast(message: string, onUndo: () => void, opts: { description?: string; duration?: number } = {}) {
  return toast(message, {
    description: opts.description,
    duration: opts.duration ?? 4000,
    action: { label: "Undo", onClick: onUndo },
  });
}
