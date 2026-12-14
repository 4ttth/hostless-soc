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
    },
    exports: {
      CommunityRoom: exports.durableObject({ storage: "sqlite" }),
    },
    // The AI host's heartbeat: wake every active community every 2 minutes.
    triggers: [triggers.scheduled({ schedule: "*/2 * * * *" })],
    observability: { enabled: true },
  }),
});
