import { expect, test } from "@playwright/test";
import { expectAccessible, fixture, open, pageAs, shot, world } from "./helpers";

// Private plan suggestions and the roadmap gaps closed after F1-F10.
test.describe.configure({ mode: "serial" });

test("suggest a plan privately: posted without the author's name, others say I'm in", async ({ browser }, testInfo) => {
  const w = world();
  const group = w.groups.startups;
  const idea = `Board game night ${testInfo.project.name}`;

  const author = await pageAs(browser, "mika", testInfo);
  await open(author, `/c/${group.id}/plans`);
  await author.getByRole("button", { name: "Suggest a plan" }).click();
  await author.getByRole("textbox", { name: "Your idea" }).fill(idea);
  await expect(author.getByText("never see your name")).toBeVisible();
  await shot(author, "suggest-sheet", testInfo);
  await expectAccessible(author, "[role='dialog']");
  await author.getByRole("button", { name: "Send to the host" }).click();
  await expect(author.getByText(/without your name/)).toBeVisible();

  // Nothing is visible until the wait is over.
  const reader = await pageAs(browser, "rafa", testInfo);
  await open(reader, `/c/${group.id}`);
  await expect(reader.getByText(idea)).toHaveCount(0);

  fixture("publishSuggestions");
  await open(reader, `/c/${group.id}`);
  const post = reader.getByRole("listitem").filter({ hasText: idea }).last();
  await expect(post).toContainText("Someone in the group would like to do this");
  await expect(post).toContainText("Suggested privately");
  await expect(post).not.toContainText("Mika");
  await post.getByRole("button", { name: "I'm in" }).click();
  await expect(post).toContainText("1 of 3 to plan it");
  await shot(reader, "suggestion-in-chat", testInfo);
  await expectAccessible(reader, "[aria-label='Group chat']");
});

test("Members never shows attendance history", async ({ browser }, testInfo) => {
  const w = world();
  fixture("wrap", { groupId: w.groups.pickleball.id });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.pickleball.id}/members`);
  await expect(page.getByText(/Members ·/)).toBeVisible();
  await expect(page.getByText(/Showed up/)).toHaveCount(0);
});

test("weekly wrap, orb wave and the admin meetup numbers", async ({ browser }, testInfo) => {
  const w = world();
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.pickleball.id}/home`);
  await expect(page.getByText("Weekly wrap")).toBeVisible();
  await expect(page.getByText("3 of 3 showed up")).toBeVisible();
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(page.getByText("Kyoto in autumn")).toBeVisible();
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(page.getByRole("heading", { name: "Next up" })).toBeVisible();
  await page.getByRole("button", { name: "Wave at everyone" }).click();
  await expect(page.getByText(/You waved at everyone|One wave a minute/)).toBeVisible();
  await shot(page, "home-wrap", testInfo);
  await expectAccessible(page, "main");

  const admin = await pageAs(browser, "admin", testInfo);
  const res = await open(admin, "/admin/meetups");
  expect(res?.status()).toBe(200);
  await expect(admin.getByText("Wrap walk").first()).toBeVisible();
});

test("mute and unmute the daily question", async ({ browser }, testInfo) => {
  const w = world();
  fixture("icebreaker", { groupId: w.groups.startups.id });
  const page = await pageAs(browser, "rafa", testInfo);
  await open(page, `/c/${w.groups.startups.id}`);
  await page.getByRole("button", { name: "Mute" }).click();
  await expect(page.getByText("Daily question is muted.")).toBeVisible();
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByText("What song is stuck in your head lately?")).toBeVisible();
});

test("tablet and phone headers and the host sheet don't overflow", async ({ browser }, testInfo) => {
  const w = world();
  const page = await pageAs(browser, "kyle", testInfo);
  // Worst case for header width: the live connection never opens, so the badge says "Connecting…".
  await page.routeWebSocket(/\/api\/live\//, (ws) => void ws.close());
  for (const width of [375, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, `/c/${w.groups.startups.id}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `page overflow at ${width}`).toBeLessThanOrEqual(0);
    const clipped = await page.getByRole("heading", { level: 1 }).evaluate((h) => h.scrollWidth - h.clientWidth);
    expect(clipped, `group name clipped at ${width}`).toBeLessThanOrEqual(0);
    await shot(page, `header-${width}`, testInfo);
    if (width < 1024) {
      await page.getByRole("button", { name: /Host$/ }).click();
      await page.waitForTimeout(500);
      await shot(page, `host-sheet-${width}`, testInfo);
      await page.getByRole("button", { name: "Close" }).click();
    }
  }
  // "Host resting" is the other wide badge.
  fixture("resting", { groupId: w.groups.runners.id });
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, `/c/${w.groups.runners.id}`);
    const clipped = await page.getByRole("heading", { level: 1 }).evaluate((h) => h.scrollWidth - h.clientWidth);
    expect(clipped, `resting group name clipped at ${width}`).toBeLessThanOrEqual(0);
  }
  fixture("resume", { groupId: w.groups.runners.id });
});
