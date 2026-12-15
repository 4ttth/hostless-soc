import { expect, test } from "@playwright/test";
import { fixture, shot } from "./helpers";

// The live demo: "Try the demo" creates an email-and-password demo account, the person goes
// through the normal onboarding, and lands in the shared Mindcraft group with its seeded calendar.
test.describe.configure({ mode: "serial" });

test("Try the demo: a demo account onboards and joins Mindcraft, with a meetup already planned", async ({ browser }, testInfo) => {
  fixture("demoMode", { on: true });
  const ctx = await browser.newContext({
    viewport: testInfo.project.use.viewport ?? undefined,
    isMobile: testInfo.project.use.isMobile,
    hasTouch: testInfo.project.use.hasTouch,
    baseURL: testInfo.project.use.baseURL,
  });
  try {
    const page = await ctx.newPage();

    // 1. The demo button leads to sign-up in demo mode.
    await page.goto("/");
    await page.getByRole("button", { name: /Try the demo/ }).click();
    await expect(page).toHaveURL(/\/login\?demo=1$/);
    await page.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 30_000 });
    await expect(page.getByText("Demo account.")).toBeVisible();

    // 2. A real email and password, so it can sign in again from the Home Screen app.
    await page.getByLabel("Email").fill(`demo-${testInfo.project.name}-${Date.now()}@example.test`);
    await page.getByLabel("Password").fill("demo-flow-pass-2026");
    await page.getByRole("button", { name: "Create demo account" }).click();
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 30_000 });

    // 3. The same onboarding as everyone else.
    const next = () => page.getByRole("button", { name: /^Continue$/ }).click();
    await page.getByRole("button", { name: /Let's go/ }).click();
    await page.getByRole("textbox", { name: "Display name" }).fill(`Demo ${testInfo.project.name}`);
    await next();
    await page.getByRole("button", { name: "Angeles" }).click();
    await next();
    const find = page.getByRole("textbox", { name: "Find or add an interest" });
    for (const tag of ["coding", "programming"]) {
      await find.fill(tag);
      await find.press("Enter");
    }
    await expect(page.getByText(/Your picks\s*2\//i)).toBeVisible();
    await next();
    await page.getByRole("button", { name: "Weekday afternoons", pressed: false }).click();
    await next();
    await next();
    await page.getByRole("button", { name: "Join Mindcraft" }).click();

    // 4. Straight into Mindcraft, where a meetup is already set and Week ahead has ideas.
    await expect(page).toHaveURL(/\/c\/[0-9a-f-]+$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Mindcraft" })).toBeVisible();
    await expect(page.getByText("Saturday coding study session").first()).toBeVisible();
    await shot(page, "demo-mindcraft", testInfo);
    await page.getByRole("link", { name: /Week ahead/ }).click();
    await expect(page.getByText("Python pair-programming night")).toBeVisible();
  } finally {
    await ctx.close();
    fixture("demoMode", { on: false });
  }
});
