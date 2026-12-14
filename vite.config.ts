import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";

// Photon ships a .wasm module that the Cloudflare plugin loads as a WebAssembly.Module import.
// Pre-bundling would turn it into runtime compilation, which Workers forbid.
const wasmDeps = ["@cf-wasm/photon"];

export default defineConfig({
  optimizeDeps: { exclude: wasmDeps },
  environments: {
    rsc: { optimizeDeps: { exclude: wasmDeps } },
    ssr: { optimizeDeps: { exclude: wasmDeps } },
  },
  plugins: [
    vinext(),
    cloudflare({
      // End-to-end tests run against their own local database and bucket (e2e/README.md).
      persistState: process.env.HOSTLESS_E2E ? { path: ".cloudflare/e2e" } : true,
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
