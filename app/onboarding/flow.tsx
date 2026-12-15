"use client";

import { Check, Clock, EyeOff, LoaderCircle, MapPin, Pencil, Sparkles, UserRound } from "lucide-react";
import { useActionState, useMemo, useRef, useState } from "react";
import { addCustomInterest, saveProfile } from "@/app/actions/profile";
import { SoundToggle, useHostAudio, useNavigateAfterLine } from "@/components/onboarding/host-audio";
import { TimeGrid } from "@/components/onboarding/time-grid";
import { InterestSphere } from "@/components/onboarding/interest-sphere";
import { field, NextButton, pop, StepFrame, StepNav, Title, useSteps, type StepMeta } from "@/components/onboarding/kit";
import { OnboardingScene, type Phase } from "@/components/onboarding/scene";
import { SIGNUP_VOICE } from "@/lib/onboarding/host-voice";
import { hueFor } from "@/lib/ui/hue";
import {
  AVAILABILITY,
  CITIES,
  INTERESTS,
  isCanonicalInterest,
  MAX_CUSTOM_INTERESTS,
  MAX_INTERESTS,
} from "@/lib/taxonomy";

export type ProfileDraft = {
  display_name: string;
  bio: string;
  city: string;
  interests: string[];
  availability: string[];
  photo_opt_out: boolean;
};

type Step = Exclude<Phase, "matching">;

const META: Record<Step, StepMeta> = {
  intro: { icon: Sparkles, label: "Hello" },
  name: { icon: UserRound, label: "You" },
  city: { icon: MapPin, label: "City" },
  interests: { icon: Sparkles, label: "Interests" },
  times: { icon: Clock, label: "Free time" },
  privacy: { icon: EyeOff, label: "Privacy" },
  review: { icon: Check, label: "Review" },
};

const ALL_STEPS: Step[] = ["intro", "name", "city", "interests", "times", "privacy", "review"];
const EDIT_STEPS: Step[] = ["name", "city", "interests", "times", "privacy", "review"];

export function OnboardingFlow({ initial, editing, isDemo }: { initial: ProfileDraft; editing: boolean; isDemo: boolean }) {
  const steps = editing ? EDIT_STEPS : ALL_STEPS;
  const [draft, setDraft] = useState<ProfileDraft>(initial);
  const [custom, setCustom] = useState<string[]>(initial.interests.filter((i) => !isCanonicalInterest(i)));
  const [cityPulse, setCityPulse] = useState(0);
  const [state, action, submitting] = useActionState(saveProfile, undefined);
  // Still "pending" after the server answers, while the host finishes its line before we navigate.
  const pending = submitting || !!state?.redirectTo;
  const origins = useRef(new Map<string, { x: number; y: number }>());

  const flow = useSteps(steps, (s) => {
    if (s === "name" && !draft.display_name.trim()) return "Add a name your group will see.";
    if (s === "city" && !draft.city) return "Pick your city.";
    if (s === "interests" && draft.interests.length < 2) return "Pick at least 2 interests.";
    if (s === "times" && draft.availability.length < 1) return "Pick at least one time you're usually free.";
    return null;
  });
  const { step, go, index, error, last } = flow;
  const sound = useHostAudio(SIGNUP_VOICE, pending ? (editing ? null : "matching") : step);
  useNavigateAfterLine(state?.redirectTo, sound.lineDone);

  const set = <K extends keyof ProfileDraft>(k: K, v: ProfileDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const full = draft.interests.length >= MAX_INTERESTS;

  const toggleInterest = (tag: string, rect: DOMRect) => {
    const on = draft.interests.includes(tag);
    if (!on && full) return;
    if (!on) origins.current.set(tag, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    set("interests", on ? draft.interests.filter((i) => i !== tag) : [...draft.interests, tag]);
  };

  /** A typed interest: normalized on the server (or refused), then picked. */
  async function addTyped(raw: string): Promise<{ ok: true; tag: string } | { ok: false; reason: string }> {
    if (custom.length >= MAX_CUSTOM_INTERESTS) return { ok: false, reason: `You can add up to ${MAX_CUSTOM_INTERESTS} of your own.` };
    const res = await addCustomInterest(raw);
    if (!res.ok) return { ok: false, reason: res.reason };
    if (!res.canonical) setCustom((cur) => (cur.includes(res.tag) ? cur : [...cur, res.tag]));
    setDraft((d) => (d.interests.includes(res.tag) || d.interests.length >= MAX_INTERESTS ? d : { ...d, interests: [...d.interests, res.tag] }));
    return { ok: true, tag: res.tag };
  }

  const sphereOptions = useMemo(() => [...INTERESTS, ...custom.filter((c) => !isCanonicalInterest(c))], [custom]);

  const motes = useMemo(() => draft.interests.map((i) => ({ id: i, color: hueFor(i) })), [draft.interests]);

  return (
    <StepFrame
      steps={steps}
      meta={META}
      flow={flow}
      pending={pending}
      homeHref={editing ? "/home" : "/"}
      action={action}
      aside={<SoundToggle muted={sound.muted} onToggle={sound.toggle} />}
      scene={
        <OnboardingScene
          phase={pending ? "matching" : step}
          motes={motes}
          times={draft.availability.length}
          privacy={draft.photo_opt_out && (step === "privacy" || step === "review" || pending)}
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
          {/* The whole profile travels in hidden fields; the visible controls only edit the draft. */}
          <input type="hidden" name="display_name" value={draft.display_name} />
          <input type="hidden" name="bio" value={draft.bio} />
          <input type="hidden" name="city" value={draft.city} />
          {draft.interests.map((i) => (
            <input key={i} type="hidden" name="interests" value={i} />
          ))}
          {draft.availability.map((a) => (
            <input key={a} type="hidden" name="availability" value={a} />
          ))}
          {draft.photo_opt_out && <input type="hidden" name="photo_opt_out" value="on" />}
        </>
      }
    >
      {pending ? (
        <div className="flex flex-col gap-4 py-6" aria-live="polite">
          <Title>{editing ? "Saving your profile" : isDemo ? "Joining Mindcraft" : "Finding your people"}</Title>
          <p data-anim className="text-ink-2">
            {editing
              ? "Your host is updating what it knows about you."
              : isDemo
                ? "Your host is adding you to Mindcraft with everyone here…"
                : `Your host is looking for people in ${draft.city} who are into ${draft.interests.slice(0, 2).join(" and ")}…`}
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
                <Sparkles className="size-4" strokeWidth={1.75} aria-hidden /> Your AI host
              </p>
              <Title>Hi! I&apos;ll be your host.</Title>
              <p data-anim className="max-w-[52ch] text-lg text-ink-2">
                Tell me a little about you. I&apos;ll place you in a small group nearby, get everyone talking, and plan
                meetups at public places, around when you&apos;re free.
              </p>
              {isDemo && (
                <p data-anim className="text-sm text-ink-3">
                  Demo: use made-up details if you like. You&apos;ll join <strong className="font-semibold text-ink-2">Mindcraft</strong> with
                  everyone here; members marked &ldquo;simulated&rdquo; are AI.
                </p>
              )}
              <div className="flex justify-end">
                <NextButton onClick={() => go(index + 1)}>Let&apos;s go</NextButton>
              </div>
            </>
          )}

          {step === "name" && (
            <>
              <Title>What should people call you?</Title>
              <label data-anim className="flex flex-col gap-2">
                <span className="sr-only">Display name</span>
                <input
                  data-autofocus
                  value={draft.display_name}
                  onChange={(e) => set("display_name", e.target.value)}
                  maxLength={40}
                  placeholder="Your first name or a nickname"
                  className={field}
                />
              </label>
              <label data-anim className="flex flex-col gap-2 text-sm font-medium">
                <span>
                  A line about you <span className="font-normal text-ink-3">(optional)</span>
                </span>
                <textarea
                  value={draft.bio}
                  onChange={(e) => set("bio", e.target.value)}
                  rows={2}
                  maxLength={280}
                  placeholder="Weekend hiker, always hunting for the best kape"
                  className={`${field} text-base`}
                />
              </label>
            </>
          )}

          {step === "city" && (
            <>
              <Title>Where are you based?</Title>
              <p data-anim className="text-ink-2">Your group meets in person, so it&apos;s people near you.</p>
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
              <Title>What are you into?</Title>
              <p data-anim className="-mt-3 text-ink-2">
                Spin it and tap what you like. Each one joins your host as a firefly. Pick at least 2, up to {MAX_INTERESTS}.
              </p>
              <InterestSphere
                options={sphereOptions}
                selected={draft.interests}
                max={MAX_INTERESTS}
                onToggle={toggleInterest}
                onAddCustom={addTyped}
              />
            </>
          )}

          {step === "times" && (
            <>
              <Title>When are you usually free?</Title>
              <p data-anim className="text-ink-2">Your host proposes meetup times that already fit the group.</p>
              <TimeGrid
                selected={draft.availability}
                onToggle={(slot) =>
                  set("availability", draft.availability.includes(slot) ? draft.availability.filter((s) => s !== slot) : [...draft.availability, slot])
                }
              />
            </>
          )}

          {step === "privacy" && (
            <>
              <Title>Photos from meetups</Title>
              <p data-anim className="text-ink-2">
                When someone shares an event photo and tags you, Hostless can blur your face before anyone else sees it.
                You can change this anytime.
              </p>
              <div data-anim className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {([
                  [true, "Blur my face", "Tagged photos show you blurred."],
                  [false, "Show my face", "Tagged photos show you as taken."],
                ] as const).map(([value, title, hint]) => (
                  <button
                    key={title}
                    type="button"
                    data-chip
                    aria-pressed={draft.photo_opt_out === value}
                    onClick={(e) => {
                      set("photo_opt_out", value);
                      pop(e.currentTarget);
                    }}
                    className={`flex flex-col gap-1 rounded-2xl border p-4 text-left transition-colors ${
                      draft.photo_opt_out === value ? "border-host-ink bg-raised" : "border-seam bg-raised/60 hover:border-seam-strong"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      {value ? <EyeOff className="size-4" strokeWidth={1.75} aria-hidden /> : <UserRound className="size-4" strokeWidth={1.75} aria-hidden />}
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
              <Title>{editing ? "Your profile" : "Looks good?"}</Title>
              <dl className="flex flex-col divide-y divide-seam rounded-2xl border border-seam bg-raised/70">
                {([
                  ["name", "Name", draft.display_name + (draft.bio ? ` · ${draft.bio}` : "")],
                  ["city", "City", draft.city],
                  ["interests", "Interests", draft.interests.join(", ")],
                  ["times", "Free", draft.availability.map((a) => AVAILABILITY[a as keyof typeof AVAILABILITY] ?? a).join(", ")],
                  ["privacy", "Photos", draft.photo_opt_out ? "Blur my face" : "Show my face"],
                ] as const).map(([s, label, value]) => (
                  <div data-anim key={s} className="flex items-start gap-3 px-4 py-3">
                    <dt className="w-20 shrink-0 text-sm text-ink-3">{label}</dt>
                    <dd className="min-w-0 flex-1 text-sm">{value || "-"}</dd>
                    <button type="button" onClick={() => go(steps.indexOf(s))} className="text-ink-3 hover:text-ink" aria-label={`Edit ${label}`}>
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
          {step !== "intro" && <StepNav flow={flow} submitLabel={editing ? "Save profile" : isDemo ? "Join Mindcraft" : "Find my community"} />}
        </>
      )}
    </StepFrame>
  );
}
