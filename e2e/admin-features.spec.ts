import { expect, test } from "@playwright/test";
import { expectAccessible, open, pageAs, shot } from "./helpers";

// Phase 0: staged rollout. Admins can see and change each roadmap feature's flag.
test("admin can toggle a feature flag", async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "admin console is desktop-first");
  const page = await pageAs(browser, "admin", testInfo);
  await open(page, "/admin/features");
  await expect(page.getByRole("heading", { name: "Features" })).toBeVisible();
  const toggle = page.getByRole("switch", { name: /icebreakers/i });
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await toggle.click();
  await expect(page.getByRole("switch", { name: /icebreakers off/i })).toBeVisible();
  await expect(page.getByText("icebreakers: off")).toBeVisible();
  await page.reload();
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" });
  await expect(page.getByRole("switch", { name: /icebreakers/i })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("switch", { name: /icebreakers/i }).click();
  await expect(page.getByText("icebreakers: on for 100%")).toBeVisible();
  await shot(page, "admin-features", testInfo);
  await expectAccessible(page, "main");
});

test("non-admins get a 404 on the admin console", async ({ browser }, testInfo) => {
  const page = await pageAs(browser, "kyle", testInfo);
  const res = await page.goto("/admin/features");
  expect(res?.status()).toBe(404);
});
