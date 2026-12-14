import { expect, test } from "@playwright/test";
import { expectAccessible, open, pageAs, shot, world } from "./helpers";

// Phase 0: the group shell (header + tabs) that every roadmap feature lives in.
test("group page shows tabs, chat and the members roster", async ({ browser }, testInfo) => {
  const w = world();
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.film.id}`);
  await expect(page.getByRole("heading", { name: "Film Club" })).toBeVisible();
  const tabs = page.getByRole("navigation", { name: "Group" });
  await expect(tabs.getByRole("link", { name: /Chat/ })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();

  await tabs.getByRole("link", { name: /Members/ }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${w.groups.film.id}/members$`));
  await expect(page.getByText("You", { exact: true })).toBeVisible();
  await expect(page.getByText("Ana", { exact: true })).toBeVisible();
  await shot(page, "members-tab", testInfo);
  await expectAccessible(page, "main");
});

test("non-members get a 404 for someone else's group", async ({ browser }, testInfo) => {
  const w = world();
  const page = await pageAs(browser, "ana", testInfo);
  const res = await page.goto(`/c/${w.groups.startups.id}`);
  expect(res?.status()).toBe(404);
});
