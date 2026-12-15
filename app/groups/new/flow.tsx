"use client";

import { Check, Globe2, LoaderCircle, Lock, MapPin, Pencil, PenLine, Sparkles, UsersRound } from "lucide-react";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createGroupAction } from "@/app/actions/groups";
import { addCustomInterest } from "@/app/actions/profile";
import { SoundToggle, useHostAudio, useNavigateAfterLine } from "@/components/onboarding/host-audio";
import { InterestSphere } from "@/components/onboarding/interest-sphere";
import { field, NextButton, pop, StepFrame, StepNav, Title, useSteps, type StepMeta } from "@/components/onboarding/kit";
import { OnboardingScene, type Phase } from "@/components/onboarding/scene";
import { GROUP_VOICE } from "@/lib/onboarding/host-voice";
import { hueFor } from "@/lib/ui/hue";
import { CITIES, INTERESTS, isCanonicalInterest } from "@/lib/taxonomy";
import { play } from "@/lib/sound/engine";

// "Start a group" walks through the same animated steps as sign-up: you describe the group, and the
// host orb gathers its interests, pulses over its city, and raises a shield if it's private. The host
// speaks each step (GROUP_VOICE), and says it's setting the group up while it's being created.

type Step = "intro" | "name" | "city" | "interests" | "visibility" | "review";

const STEPS: Step[] = ["intro", "name", "city", "interests", "visibility", "review"];

const META: Record<Step, StepMeta> = {
  intro: { icon: Sparkles, label: "Hello" },
  name: { icon: PenLine, label: "Name" },
  city: { icon: MapPin, label: "City" },
  interests: { icon: Sparkles, label: "Interests" },
  visibility: { icon: UsersRound, label: "Who joins" },
  review: { icon: Check, label: "Review" },
};

/** Which scene moment each step plays. */
const PHASE: Record<Step, Phase> = {
  intro: "intro",
  name: "name",
  city: "city",
  interests: "interests",
  visibility: "privacy",
  review: "review",
};

const MAX = 5;

type Draft = { name: string; description: string; city: string; interests: string[]; visibility: "public" | "private" };

export function NewGroupFlow({ defaultCity, suggested }: { defaultCity: string; suggested: string[] }) {
  const [draft, setDraft] = useState<Draft>({
    name: "",
    description: "",
    city: defaultCity,
    interests: suggested.filter(isCanonicalInterest).slice(0, 3),
    visibility: "public",
  });
  const [cityPulse, setCityPulse] = useState(0);
  const [state, action, submitting] = useActionState(createGroupAction, undefined);
  // Still "pending" after the server answers, while the host finishes its line before we navigate.
  const pending = submitting || !!state?.redirectTo;
  const origins = useRef(new Map<string, { x: number; y: number }>());

  const flow = useSteps(STEPS, (s) => {
    if (s === "name" && draft.name.trim().length < 3) return "Give the group a name (at least 3 characters).";
    if (s === "city" && !draft.city) return "Pick the city where the group meets.";
    if (s === "interests" && draft.interests.length < 1) return "Pick at least one interest.";
    return null;
  });
  const { step, go, index, error, last } = flow;
  const sound = useHostAudio(GROUP_VOICE, pending ? "setup" : step);
  useNavigateAfterLine(state?.redirectTo, sound.lineDone);
  useEffect(() => {
    if (state?.redirectTo) play("join");
  }, [state?.redirectTo]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const full = draft.interests.length >= MAX;

  const toggleInterest = (tag: string, rect: DOMRect) => {
    const on = draft.interests.includes(tag);
    if (!on && full) return;
    if (!on) origins.current.set(tag, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    set("interests", on ? draft.interests.filter((i) => i !== tag) : [...draft.interests, tag]);
  };

  const [custom, setCustom] = useState<string[]>([]);
  const sphereOptions = useMemo(() => [...INTERESTS, ...custom], [custom]);

  /** A typed interest, normalized on the server (the same check as on profiles), then picked. */
  async function addTyped(raw: string): Promise<{ ok: true; tag: string } | { ok: false; reason: string }> {
    const res = await addCustomInterest(raw);
    if (!res.ok) return { ok: false, reason: res.reason };
    if (!res.canonical) setCustom((cur) => (cur.includes(res.tag) ? cur : [...cur, res.tag]));
    setDraft((d) => (d.interests.includes(res.tag) || d.interests.length >= MAX ? d : { ...d, interests: [...d.interests, res.tag] }));
    return { ok: true, tag: res.tag };
  }

  const motes = useMemo(() => draft.interests.map((i) => ({ id: i, color: hueFor(i) })), [draft.interests]);
  const shield = draft.visibility === "private" && (step === "visibility" || step === "review" || pending);

  return (
    <StepFrame
      steps={STEPS}
      meta={META}
      flow={flow}
      pending={pending}
      homeHref="/home"
      action={action}
      aside={<SoundToggle muted={sound.muted} onToggle={sound.toggle} />}
      scene={
        <OnboardingScene
          phase={pending ? "matching" : PHASE[step]}
          motes={motes}
          privacy={shield}
          cityPulse={cityPulse}
          originFor={(id) => {
            const o = origins.current.get(id) ?? null;
            origins.current.delete(id);
            return o;
          }}
        />
      }
      hidden={
        <>
          <input type="hidden" name="name" value={draft.name} />
          <input type="hidden" name="description" value={draft.description} />
          <input type="hidden" name="city" value={draft.city} />
          {draft.interests.map((i) => (
            <input key={i} type="hidden" name="interests" value={i} />
          ))}
          <input type="hidden" name="visibility" value={draft.visibility} />
        </>
      }
    >
      {pending ? (
        <div className="flex flex-col gap-4 py-6" aria-live="polite">
          <Title>Setting up your group</Title>
          <p data-anim className="text-ink-2">
            Your host is setting up {draft.name.trim() || "the group"} and getting ready to welcome people in {draft.city}…
          </p>
          {/* The entrance animation moves the wrapper; the icon spins on its own (sharing one element, the two transforms fought and the icon stood still). */}
          <span data-anim className="block size-5">
            <LoaderCircle className="size-5 animate-spin text-host-ink" aria-hidden />
          </span>
        </div>
      ) : (
        <>
          {step === "intro" && (
            <>
              <p data-anim className="flex items-center gap-2 text-sm font-medium text-host-ink">
                <Sparkles className="size-4" strokeWidth={1.75} aria-hidden /> Start a group
              </p>
              <Title>You start it. I&apos;ll run it.</Title>
              <p data-anim className="max-w-[52ch] text-lg text-ink-2">
                Tell me what the group is about. I&apos;ll welcome everyone who joins, get conversations going, plan meetups at
                public places, and keep scams out, so nobody has to be the admin.
              </p>
              <div className="flex justify-end">
                <NextButton onClick={() => go(index + 1)}>Let&apos;s start</NextButton>
              </div>
            </>
          )}

          {step === "name" && (
            <>
              <Title>What&apos;s the group called?</Title>
              <label data-anim className="flex flex-col gap-2">
                <span className="sr-only">Group name</span>
                <input
                  data-autofocus
                  value={draft.name}
                  onChange={(e) => set("name", e.target.value)}
                  maxLength={60}
                  placeholder="e.g. Sunday Trail & Kape"
                  className={field}
                />
              </label>
              <label data-anim className="flex flex-col gap-2 text-sm font-medium">
                <span>
                  What do you do together? <span className="font-normal text-ink-3">(optional)</span>
                </span>
                <textarea
                  value={draft.description}
                  onChange={(e) => set("description", e.target.value)}
                  rows={2}
                  maxLength={200}
                  placeholder="Easy 5k loops around Clark, kape after."
                  className={`${field} text-base`}
                />
              </label>
            </>
          )}

          {step === "city" && (
            <>
              <Title>Where does it meet?</Title>
              <p data-anim className="text-ink-2">People nearby can find it, and the host plans meetups around here.</p>
              <div data-anim className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CITIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    data-chip
                    aria-pressed={draft.city === c}
                    onClick={(e) => {
                      set("city", c);
                      setCityPulse((p) => p + 1);
                      pop(e.currentTarget);
                    }}
                    className={`flex items-center gap-2 rounded-2xl border px-3.5 py-3 text-left text-sm transition-colors ${
                      draft.city === c ? "border-host bg-host font-semibold text-on-host" : "border-seam bg-raised/70 hover:border-seam-strong"
                    }`}
                  >
                    <MapPin className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === "interests" && (
            <>
              <Title>What&apos;s it about?</Title>
              <p data-anim className="-mt-3 text-ink-2">Spin it and tap up to {MAX}. They help the right people find the group.</p>
              <InterestSphere
                options={sphereOptions}
                selected={draft.interests}
                max={MAX}
                onToggle={toggleInterest}
                onAddCustom={addTyped}
                seed={13}
              />
            </>
          )}

          {step === "visibility" && (
            <>
              <Title>Who can join?</Title>
              <p data-anim className="text-ink-2">You can change this later from the group menu.</p>
              <div data-anim className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    ["public", Globe2, "Public", "Anyone can find it and join right away."],
                    ["private", Lock, "Private", "People ask to join, and your AI host reviews each request."],
                  ] as const
                ).map(([value, Icon, title, hint]) => (
                  <button
                    key={value}
                    type="button"
                    data-chip
                    aria-pressed={draft.visibility === value}
                    onClick={(e) => {
                      set("visibility", value);
                      pop(e.currentTarget);
                    }}
                    className={`flex flex-col gap-1 rounded-2xl border p-4 text-left transition-colors ${
                      draft.visibility === value ? "border-host-ink bg-raised" : "border-seam bg-raised/60 hover:border-seam-strong"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                      {title}
                    </span>
                    <span className="text-sm text-ink-2">{hint}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === "review" && (
            <>
              <Title>Ready to open it?</Title>
              <dl className="flex flex-col divide-y divide-seam rounded-2xl border border-seam bg-raised/70">
                {(
                  [
                    ["name", "Name", draft.name.trim() + (draft.description.trim() ? ` · ${draft.description.trim()}` : "")],
                    ["city", "City", draft.city],
                    ["interests", "Interests", draft.interests.join(", ")],
                    ["visibility", "Joining", draft.visibility === "private" ? "Private: the host reviews requests" : "Public: anyone joins"],
                  ] as const
                ).map(([s, label, value]) => (
                  <div data-anim key={s} className="flex items-start gap-3 px-4 py-3">
                    <dt className="w-20 shrink-0 text-sm text-ink-3">{label}</dt>
                    <dd className="min-w-0 flex-1 text-sm">{value || "-"}</dd>
                    <button type="button" onClick={() => go(STEPS.indexOf(s))} className="text-ink-3 hover:text-ink" aria-label={`Edit ${label}`}>
                      <Pencil className="size-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
              </dl>
            </>
          )}

          {(error || (last && state?.error)) && (
            <p role="alert" className="text-sm text-guard-ink">
              {error ?? state?.error}
            </p>
          )}

          {step !== "intro" && <StepNav flow={flow} submitLabel="Create group" />}
        </>
      )}
    </StepFrame>
  );
}
