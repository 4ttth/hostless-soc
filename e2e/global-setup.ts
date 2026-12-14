import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type FullConfig, type Page } from "@playwright/test";
import { AUTH_DIR, runWorld, type World } from "./helpers";

const PASSWORD = "e2e-password-123";
const SIGNED_IN = ["kyle", "ana", "paolo", "mika", "rafa", "admin"];

/** Seeds the e2e database and signs in the people the tests act as. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL ?? "http://localhost:3100";
  mkdirSync(AUTH_DIR, { recursive: true });
  const world = runWorld(["setup"]) as World;
  writeFileSync(join(AUTH_DIR, "world.json"), JSON.stringify(world, null, 2));

  const browser = await chromium.launch();
  for (const key of SIGNED_IN) {
    const page = await browser.newPage({ baseURL });
    await signIn(page, world.people[key].email);
    await page.context().storageState({ path: join(AUTH_DIR, `${key}.json`) });
    await page.close();
  }
  await browser.close();
}

/**
 * On a cold dev server Vite may still be bundling dependencies and reload the page mid sign-in,
 * so wait for hydration before clicking and retry a few times.
 */
async function signIn(page: Page, email: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      await page.goto("/login");
      await page.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 60_000 });
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(PASSWORD);
      await page.getByRole("button", { name: /^sign in$/i }).click();
      await page.waitForURL(/\/home/, { timeout: 30_000 });
      return;
    } catch (err) {
      if (attempt >= 4) throw err;
    }
  }
}
