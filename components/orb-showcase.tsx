"use client";

import { CalendarHeart, EyeOff, HandHeart, type LucideIcon, ShieldCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { HostOrb, type OrbState } from "./orb";

// A host's day in the demo community (simulated members only). Each scene is one of the
// host's four jobs; the legend below the fold lights the job the orb is doing right now.
const SCENES: { state: OrbState; icon: LucideIcon; text: string; flare: string; job: string; jobText: string }[] = [
  {
    state: "welcoming",
    icon: HandHeart,
    text: "Welcoming Ana, who shoots film like Paolo",
    flare: "m2",
    job: "Welcomes everyone",
    jobText: "Introduces new members to people who share their interests.",
  },
  {
    state: "planning",
    icon: CalendarHeart,
    text: "Planning a Saturday hike up Mt. Arayat",
    flare: "m4",
    job: "Plans meetups",
    jobText: "Proposes times and public venues, runs the poll, sends invites.",
  },
  {
    state: "guarding",
    icon: ShieldCheck,
    text: "Stopped a GCash scam before anyone saw it",
    flare: "m6",
    job: "Keeps scams out",
    jobText: "Holds money requests and pushy links before anyone sees them.",
  },
  {
    state: "privacy",
    icon: EyeOff,
    text: "Blurring Trish's face in the group photo",
    flare: "m1",
    job: "Protects photos",
    jobText: "Blurs the faces of members who opted out of photos.",
  },
];

const MOTES = ["amber", "teal", "pink", "violet", "sky", "mint", "gold", "amber"].map((h, i) => ({
  id: `m${i}`,
  hue: `var(--ff-${h})`,
}));

/** The landing's living orb, its caption, the page's pitch (children), and the orb's state legend. */
export function OrbShowcase({ size, children }: { size: number; children: ReactNode }) {
  const [i, setI] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % SCENES.length), reduced ? 6000 : 3800);
    return () => clearInterval(t);
  }, [reduced]);

  const scene = SCENES[i];
  const Icon = scene.icon;
  return (
    <>
      <section className="flex flex-1 flex-col items-center px-5 pt-2 pb-16 text-center sm:px-10">
        <div className="flex flex-col items-center gap-3">
          <div className="-mb-[80px] origin-top scale-[0.75] sm:mb-0 sm:scale-100">
            <HostOrb state={scene.state} size={size} pulse={i + 1} flareId={scene.flare} motes={MOTES} />
          </div>
          <p
            key={i}
            aria-live="polite"
            className={`enter flex items-center gap-2 text-sm ${scene.state === "guarding" ? "text-guard-ink" : "text-ink-2"}`}
          >
            <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {scene.text}
          </p>
        </div>
        {children}
      </section>

      <section aria-label="What the host does" className="border-t border-seam">
        <ul className="mx-auto grid max-w-6xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          {SCENES.map((s, n) => {
            const on = n === i;
            return (
              <li
                key={s.job}
                aria-current={on ? "true" : undefined}
                className={`flex gap-3.5 border-b border-seam px-6 py-7 transition-colors duration-700 ease-(--ease-flow) sm:border-r lg:border-b-0 lg:last:border-r-0 ${
                  on ? "[background:color-mix(in_oklab,var(--host)_10%,transparent)]" : ""
                }`}
              >
                <span className="relative mt-0.5 shrink-0">
                  <HostOrb size={20} state={s.state} still halo={false} />
                </span>
                <span>
                  <span className={`flex items-center gap-2 font-semibold ${on ? "" : "text-ink-2"}`}>
                    <s.icon className="size-4" strokeWidth={1.75} aria-hidden />
                    {s.job}
                  </span>
                  <span className="mt-1 block text-sm text-ink-2">{s.jobText}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
