import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type FullConfig } from "@playwright/test";
import { AUTH_DIR, runWorld, type World } from "./helpers";

const PASSWORD = "e2e-password-123";
const SIGNED_IN = ["kyle", "ana", "paolo", "admin"];

/** Seeds the e2e database and signs in the people the tests act as. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL ?? "http://localhost:3100";
  mkdirSync(AUTH_DIR, { recursive: true });
  const world = runWorld(["setup"]) as World;
  writeFileSync(join(AUTH_DIR, "world.json"), JSON.stringify(world, null, 2));

  const browser = await chromium.launch();
  for (const key of SIGNED_IN) {
    const page = await browser.newPage({ baseURL });
    await page.goto("/login");
    await page.getByLabel("Email").fill(world.people[key].email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: /^sign in$/i }).click();
    await page.waitForURL(/\/home/, { timeout: 30_000 });
    await page.context().storageState({ path: join(AUTH_DIR, `${key}.json`) });
    await page.close();
  }
  await browser.close();
}
