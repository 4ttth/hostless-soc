"use client";

import { OnboardingScene } from "@/components/onboarding/scene";

const NONE: { id: string; color: string }[] = [];

/** The host orb and fireflies behind the sign-in card (same scene onboarding continues with). */
export function LoginScene() {
  return <OnboardingScene phase="intro" motes={NONE} fallbackSize={140} />;
}
