"use client";

import { MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";

/**
 * Every Motion animation follows the system "reduce motion" setting. Also marks the document once
 * React has hydrated (`<html data-hydrated>`), which end-to-end tests wait for before clicking.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
