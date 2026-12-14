import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Shared helpers for the end-to-end tests (e2e/README.md).

export const STATE_DIR = join(process.cwd(), ".cloudflare", "e2e", "v3");
export const AUTH_DIR = join(process.cwd(), "e2e", ".auth");
export const SHOTS_DIR = join(process.cwd(), "e2e", "screenshots");

export type World = {
  people: Record<string, { id: string; email: string; name: string }>;
  groups: Record<string, { id: string; name: string }>;
};

export function world(): World {
  return JSON.parse(readFileSync(join(AUTH_DIR, "world.json"), "utf8")) as World;
}

/** Runs scripts/e2e-world.mts against the e2e database and returns its JSON output. */
export function runWorld(args: string[]): unknown {
  const out = execFileSync("npx", ["tsx", "--conditions=react-server", "scripts/e2e-world.mts", ...args], {
    env: { ...process.env, HOSTLESS_STATE_DIR: STATE_DIR, MODELS_MODE: "mock" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const line = out.trim().split("\n").at(-1) ?? "{}";
  return JSON.parse(line);
}

export function fixture<T = Record<string, unknown>>(name: string, args: Record<string, unknown> = {}): T {
  return runWorld(["fixture", name, JSON.stringify(args)]) as T;
}

/** A page signed in as one of the world's people (storage state saved by global-setup). */
export async function pageAs(browser: Browser, person: string, testInfo: TestInfo): Promise<Page> {
  const ctx = await browser.newContext({
    storageState: join(AUTH_DIR, `${person}.json`),
    viewport: testInfo.project.use.viewport ?? undefined,
    isMobile: testInfo.project.use.isMobile,
    hasTouch: testInfo.project.use.hasTouch,
    deviceScaleFactor: testInfo.project.use.deviceScaleFactor,
    userAgent: testInfo.project.use.userAgent,
    baseURL: testInfo.project.use.baseURL,
  });
  return ctx.newPage();
}

/** Navigates and waits until React has hydrated, so clicks reach their handlers. */
export async function open(page: Page, url: string) {
  const res = await page.goto(url);
  await page.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 30_000 });
  return res;
}

/** Full-page screenshot for visual verification, named by project. */
export async function shot(page: Page, name: string, testInfo: TestInfo) {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: join(SHOTS_DIR, `${name}-${testInfo.project.name}.png`), fullPage: false });
}

/** axe-core: no serious or critical violations on this screen. */
export async function expectAccessible(page: Page, include?: string) {
  // Let entrance animations (opacity fades) settle so contrast is measured on the final frame.
  await page.waitForTimeout(800);
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")})`)).toEqual([]);
}
