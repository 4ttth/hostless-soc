"use client";

import { LoaderCircle, Users } from "lucide-react";
import { useFormStatus } from "react-dom";
import { HostOrb } from "@/components/orb";

/** The orb thinks while the server matches the member into a community. */
export function FindButton({ name, city }: { name: string; city: string }) {
  const { pending } = useFormStatus();
  return (
    <>
      <HostOrb size={260} state={pending ? "thinking" : "idle"} label={pending ? "Finding your community" : "Your AI host"} />
      <div className="flex flex-col gap-2">
        <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">Welcome, {name}</h1>
        <p className="text-ink-2" aria-live="polite">
          {pending ? `Looking for people near you in ${city}…` : `You're not in a community yet. We'll match you with people in ${city}.`}
        </p>
      </div>
      <button
        type="submit"
        disabled={pending}
        className="flex items-center gap-2 rounded-full bg-host px-6 py-3.5 font-semibold text-on-host transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? (
          <LoaderCircle className="size-4 animate-spin" strokeWidth={2} aria-hidden />
        ) : (
          <Users className="size-4" strokeWidth={2} aria-hidden />
        )}
        {pending ? "Finding your community…" : "Find my community"}
      </button>
    </>
  );
}
