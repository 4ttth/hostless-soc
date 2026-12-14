import type { Transition, Variants } from "motion/react";

// Shared Motion presets. The flow ease matches --ease-flow in globals.css. Every animated
// component sits under <MotionConfig reducedMotion="user"> (components/motion/provider.tsx), so
// people who ask for reduced motion get the final state without movement.

export const EASE_FLOW = [0.16, 1, 0.3, 1] as const;

export const flow: Transition = { duration: 0.45, ease: EASE_FLOW };
export const quick: Transition = { duration: 0.2, ease: EASE_FLOW };
export const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 };

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: flow },
};

export const slideUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: flow },
  exit: { opacity: 0, y: 8, transition: quick },
};

export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.04 } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: flow },
  exit: { opacity: 0, height: 0, transition: quick },
};

/** A row that is new to the list: it lights briefly in the host colour (the "row-new" feel). */
export const highlightRow: Variants = {
  hidden: { opacity: 0, y: -8, backgroundColor: "color-mix(in oklab, var(--host) 22%, transparent)" },
  show: {
    opacity: 1,
    y: 0,
    backgroundColor: "color-mix(in oklab, var(--host) 0%, transparent)",
    transition: { ...flow, backgroundColor: { duration: 2.2, ease: EASE_FLOW } },
  },
};

/** Press feedback for tappable cards and buttons built on motion elements. */
export const press = { whileTap: { scale: 0.97 }, transition: quick } as const;
