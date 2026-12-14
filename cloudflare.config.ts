import { bindings, defineConfig, defineWorker, exports, triggers } from "cf/config";

// Hostless runs as one Worker: the Next.js app (via vinext), the per-community live rooms
// (Durable Objects), and the host agent's heartbeat (cron), all on the same bindings.
export default defineConfig({
  worker: defineWorker({
    name: "hostless",
    entrypoint: "./worker/index.ts",
    compatibilityDate: "2026-12-12",
    compatibilityFlags: ["nodejs_compat"],
    // The public address. workers.dev and preview URLs are off so sessions live on one host.
    domains: ["hostless.ssecka.tech"],
    workersDev: false,
    previewUrls: false,
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      // Browser tests only: the Worker sees declared bindings, not .env.e2e, so model mocking is declared here.
      ...(process.env.HOSTLESS_E2E ? { MODELS_MODE: bindings.text("mock") } : {}),
      ASSETS: bindings.assets(),
      DB: bindings.d1({ name: "hostless-db", id: "05da8100-0e38-4194-9696-3ecd513bb958" }),
      MEDIA: bindings.r2({ name: "hostless-media" }),
      // Public origin for sign-in cookies and origin checks (local dev infers localhost).
      BETTER_AUTH_URL: bindings.text("https://hostless.ssecka.tech"),
      // Secrets: .env.local in development; `cf workers secrets` in production.
      // FAST_MODEL_API_KEY + FAST_TEXT_MODEL are optional secrets (read via process.env): without them
      // the fast routes use Muse Spark.
      MODEL_API_KEY: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      AGENT_TICK_SECRET: bindings.secret(),
      // Comma-separated emails of accounts allowed into the unlisted admin console (/admin).
      ADMIN_EMAILS: bindings.secret(),
      // Web Push (PWA notifications). The public key is public by design; the private key signs requests.
      VAPID_PUBLIC_KEY: bindings.text("BJn5-YiESVm8SLrdQ9qRdZ41vAEMYJUstA6wgOAmR_HWkftjtys_BXHEpKPoHDjqNV5nF3tEsidI24n_6Wz51Vo"),
      VAPID_PRIVATE_KEY: bindings.secret(),
      // Email (reminders, owner alerts) through Cloudflare Email Sending, from a verified domain.
      // EMAIL_FROM is the sender ("Hostless <host@domain>"); OWNER_ALERT_EMAIL gets spend/safety alerts.
      SEND_EMAIL: bindings.sendEmail(),
      EMAIL_FROM: bindings.secret(),
      OWNER_ALERT_EMAIL: bindings.secret(),
    },
    exports: {
      CommunityRoom: exports.durableObject({ storage: "sqlite" }),
    },
    // One cron every minute; lib/jobs/schedule.ts decides which jobs are due (host heartbeat every
    // 2 min, email outbox every minute, weekly planner on Mondays, ...).
    triggers: [triggers.scheduled({ schedule: "* * * * *" })],
    observability: { enabled: true },
  }),
});
