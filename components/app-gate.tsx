"use client";

import { Bell, Copy, Download, EllipsisVertical, PlusSquare, Share } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { HostOrb } from "@/components/orb";
import { INSTALLABLE_EVENT } from "@/components/pwa-register";
import { turnOnPush } from "@/components/push";

// After sign-up, phones use Hostless as an app from the Home Screen: it opens full screen, keeps
// people signed in, and (on iPhone, only then) can send notifications. On a phone browser this
// covers the page with a short guide until it's installed. In-app browsers (Messenger, Instagram,
// Facebook…) can't install anything, so there it explains how to open the real browser and offers a
// small way to carry on. Once installed, it asks once to turn on notifications. Laptops never see it.

type Mode = "server" | "desktop" | "bot" | "standalone" | "ios" | "android" | "inapp" | "other";

const IN_APP = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat|Twitter|LinkedInApp|GSA\//i;
const SKIP_KEY = "hostless:install-skip-until";
const ASKED_KEY = "hostless:notify-asked";
const DAY_MS = 86_400_000;

function detect(): Mode {
  const ua = navigator.userAgent;
  if (navigator.webdriver) return "bot"; // automated browsers (end-to-end tests) go straight through
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone) return "standalone";
  const ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  if (!ios && !android) return "desktop";
  if (IN_APP.test(ua)) return "inapp";
  return ios ? "ios" : android ? "android" : "other";
}

const noop = () => () => {};
const useMode = () => useSyncExternalStore(noop, detect, () => "server" as Mode);
const subscribeInstall = (cb: () => void) => {
  window.addEventListener(INSTALLABLE_EVENT, cb);
  return () => window.removeEventListener(INSTALLABLE_EVENT, cb);
};
const useCanInstall = () => useSyncExternalStore(subscribeInstall, () => !!window.__hostlessInstall, () => false);

export function AppGate({ vapidKey }: { vapidKey: string | null }) {
  const mode = useMode();
  if (mode === "standalone") return <NotifyOnce vapidKey={vapidKey} />;
  if (mode === "ios" || mode === "android" || mode === "inapp" || mode === "other") return <InstallGuide mode={mode} />;
  return null;
}

function InstallGuide({ mode }: { mode: "ios" | "android" | "inapp" | "other" }) {
  const canInstall = useCanInstall();
  const [skipped, setSkipped] = useState(() => Number(localStorage.getItem(SKIP_KEY) ?? 0) > Date.now());
  const [installed, setInstalled] = useState(false);
  const [copied, setCopied] = useState(false);
  if (skipped) return null;

  const skip = () => {
    localStorage.setItem(SKIP_KEY, String(Date.now() + DAY_MS));
    setSkipped(true);
  };
  const install = async () => {
    const p = window.__hostlessInstall;
    if (!p) return;
    await p.prompt();
    if ((await p.userChoice).outcome === "accepted") setInstalled(true);
  };
  const copy = async () => {
    await navigator.clipboard.writeText(window.location.origin + "/home").catch(() => {});
    setCopied(true);
  };

  let title: string;
  let lead: string;
  let body: ReactNode;
  // A way to carry on where installing can't happen here, may not be offered (iPhone browsers), or is done.
  let escape: string | null = null;
  if (mode === "inapp") {
    title = "Open Hostless in your browser";
    lead = "This app's built-in browser can't add Hostless to your Home Screen.";
    body = (
      <Steps>
        <Step n={1} icon={<EllipsisVertical className="size-4" aria-hidden />}>
          Tap the <strong>⋯</strong> or <strong>⋮</strong> menu at the top or bottom of the screen.
        </Step>
        <Step n={2}>
          Choose <strong>Open in browser</strong> (or Open in Safari / Chrome).
        </Step>
        <Step n={3}>Add Hostless to your Home Screen from there.</Step>
        <button type="button" onClick={copy} className="mt-1 flex items-center justify-center gap-2 rounded-full border border-seam px-4 py-2.5 text-sm font-medium">
          <Copy className="size-4" aria-hidden /> {copied ? "Link copied: paste it in Safari or Chrome" : "Copy the link instead"}
        </button>
      </Steps>
    );
    escape = "Continue here for now";
  } else if (mode === "ios") {
    title = "Add Hostless to your Home Screen";
    lead = "It opens full screen like an app, and it's the only way an iPhone can send you notifications.";
    body = (
      <Steps>
        <Step n={1} icon={<Share className="size-4" aria-hidden />}>
          Tap <strong>Share</strong> in the toolbar (the square with an arrow).
        </Step>
        <Step n={2} icon={<PlusSquare className="size-4" aria-hidden />}>
          Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </Step>
        <Step n={3}>
          Open <strong>Hostless</strong> from your Home Screen and sign in once more with the same email and password.
        </Step>
        {/* Some iPhone browsers (Brave, older Chrome or Firefox) leave Add to Home Screen out of the
            Share sheet, and we can't tell them apart from Safari, so there's always a way on. */}
        <p className="pt-1 text-sm text-ink-3">
          No <strong className="font-medium text-ink-2">Add to Home Screen</strong> in your browser? Open Hostless in Safari instead.
        </p>
        <button type="button" onClick={copy} className="flex items-center justify-center gap-2 rounded-full border border-seam px-4 py-2.5 text-sm font-medium">
          <Copy className="size-4" aria-hidden /> {copied ? "Link copied: paste it in Safari" : "Copy the link for Safari"}
        </button>
      </Steps>
    );
    escape = "Continue in this browser (no notifications)";
  } else if (installed) {
    title = "Hostless is installed";
    lead = "Open it from your Home Screen or app drawer to carry on.";
    body = null;
    escape = "Continue in the browser";
  } else {
    title = "Install Hostless";
    lead = "It opens full screen like an app and can send you notifications.";
    body = canInstall ? (
      <button type="button" onClick={install} className="flex items-center justify-center gap-2 rounded-full bg-host px-5 py-3 font-semibold text-on-host">
        <Download className="size-4" aria-hidden /> Install Hostless
      </button>
    ) : (
      <Steps>
        <Step n={1} icon={<EllipsisVertical className="size-4" aria-hidden />}>
          Tap the browser&apos;s <strong>⋮</strong> menu.
        </Step>
        <Step n={2}>
          Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
        </Step>
        <Step n={3}>
          Open <strong>Hostless</strong> from your Home Screen.
        </Step>
      </Steps>
    );
    if (mode === "other") escape = "Continue in the browser";
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="app-gate-title" className="fixed inset-0 z-[60] overflow-y-auto bg-ground/97 backdrop-blur-sm">
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <HostOrb size={64} halo={false} />
        <div className="flex flex-col gap-2">
          <h2 id="app-gate-title" className="text-[1.625rem] leading-tight font-semibold tracking-[-0.02em]">
            {title}
          </h2>
          <p className="text-ink-2">{lead}</p>
        </div>
        {body}
        {escape && (
          <button type="button" onClick={skip} className="self-center px-3 py-2 text-sm text-ink-3 underline underline-offset-4 hover:text-ink-2">
            {escape}
          </button>
        )}
      </div>
    </div>
  );
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="flex flex-col gap-3">{children}</ol>;
}

function Step({ n, icon, children }: { n: number; icon?: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-seam bg-raised/70 p-3.5 text-sm">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-host text-xs font-semibold text-on-host">{n}</span>
      <span className="flex-1 pt-0.5 leading-snug">{children}</span>
      {icon && <span className="pt-0.5 text-ink-2">{icon}</span>}
    </li>
  );
}

/** In the installed app: one gentle ask to turn on notifications (the bell in the header stays). */
function NotifyOnce({ vapidKey }: { vapidKey: string | null }) {
  const [show, setShow] = useState(
    () =>
      !!vapidKey &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      Notification.permission === "default" &&
      !localStorage.getItem(ASKED_KEY),
  );
  const [busy, setBusy] = useState(false);
  if (!show || !vapidKey) return null;
  const close = () => {
    localStorage.setItem(ASKED_KEY, "1");
    setShow(false);
  };
  return (
    <div role="dialog" aria-labelledby="notify-once-title" className="fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto flex max-w-md flex-col gap-3 rounded-3xl border border-seam bg-raised p-5 shadow-[0_-8px_40px_-12px_rgb(0_0_0/0.5)]">
        <div className="flex items-center gap-2">
          <Bell className="size-5 text-host-ink" strokeWidth={1.75} aria-hidden />
          <h2 id="notify-once-title" className="font-semibold">
            Turn on notifications?
          </h2>
        </div>
        <p className="text-sm text-ink-2">Hear when someone mentions you, when a meetup is confirmed, and a reminder the day before.</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={close} className="rounded-full border border-seam px-4 py-2.5 text-sm">
            Not now
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await turnOnPush(vapidKey).catch(() => null);
              close();
            }}
            className="rounded-full bg-host px-4 py-2.5 text-sm font-semibold text-on-host disabled:opacity-60"
          >
            Turn on
          </button>
        </div>
      </div>
    </div>
  );
}
