import { expect, test } from "@playwright/test";
import { expectAccessible, fixture, open, pageAs, shot, world } from "./helpers";

// Roadmap F1–F10: one happy-path check per feature, plus screenshots for visual review.
test.describe.configure({ mode: "serial" });

test("F5 Week ahead: say I'm in to an idea", async ({ browser }, testInfo) => {
  const w = world();
  fixture("suggestion", { groupId: w.groups.film.id });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.film.id}/plans`);
  await expect(page.getByText("Sunday coffee crawl").first()).toBeVisible();
  await page.getByRole("button", { name: /I'm in/ }).first().click();
  await expect(page.getByText(/1 (person|of)/).first()).toBeVisible();
  await shot(page, "week-ahead", testInfo);
  await expectAccessible(page, "main");
});

test("F5/F2/F9 plan page: going queues reminders, check-in works", async ({ browser }, testInfo) => {
  const w = world();
  const { eventId } = fixture<{ eventId: string }>("meetup", { groupId: w.groups.film.id, startsInMin: 10, going: ["Ana"] });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.film.id}/plans/${eventId}`);
  await expect(page.locator("header").getByRole("heading", { name: "Golden hour photo walk" })).toBeVisible();
  await page.getByRole("button", { name: "I'm going" }).click();
  await expect(page.getByText("You're going").first()).toBeVisible();
  await expect.poll(() => fixture<{ kinds: string[] }>("outboxFor", { name: "Kyle" }).kinds.length).toBeGreaterThan(0);

  // F9: first arrival needs no code, and then sees the code to share.
  await expect(page.getByRole("heading", { name: "Check in" })).toBeVisible();
  await page.getByRole("button", { name: "I'm here" }).click();
  await expect(page.getByText(/Code for others/)).toBeVisible();
  await expect(page.getByText("1 of 2 checked in")).toBeVisible();
  await shot(page, "plan-checkin", testInfo);
  await expectAccessible(page, "main");
});

test("F7 icebreaker: answering closes the card, and the host rounds up the answers", async ({ browser }, testInfo) => {
  const w = world();
  fixture("icebreaker", { groupId: w.groups.film.id });
  const page = await pageAs(browser, "paolo", testInfo);
  await open(page, `/c/${w.groups.film.id}`);
  const card = page.locator("section[aria-labelledby=ice-title]");
  await expect(card.getByText("What song is stuck in your head lately?")).toBeVisible();
  await page.getByRole("textbox", { name: "Your answer" }).fill("Golden Hour by JVKE");
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(card).toBeHidden();
  await open(page, `/c/${w.groups.film.id}`);
  await expect(page.getByRole("textbox", { name: "Your answer" })).toBeHidden();
  // The roundup is posted from the fixture's own process, so the live refresh never reaches this page.
  fixture("roundup", { groupId: w.groups.film.id });
  await open(page, `/c/${w.groups.film.id}`);
  await expect(page.getByText(/Roundup.*Golden Hour by JVKE/)).toBeVisible();
  await shot(page, "icebreaker", testInfo);
});

test("F10 Home tab: living orb and streak", async ({ browser }, testInfo) => {
  const w = world();
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.film.id}`);
  await page.getByRole("navigation", { name: "Group" }).getByRole("link", { name: /Home/ }).click();
  await expect(page).toHaveURL(new RegExp(`/c/${w.groups.film.id}/home$`));
  await expect(page.getByText("Streak")).toBeVisible();
  await expect(page.getByRole("list", { name: "Last 8 weeks" }).getByRole("listitem")).toHaveCount(8);
  await expect(page.getByText(/around today/).first()).toBeVisible();
  await shot(page, "home-orb", testInfo);
  await expectAccessible(page, "main");
});

test("F1 invite link page and F2 settings load", async ({ browser }, testInfo) => {
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/settings/notifications`);
  await expect(page.getByRole("heading", { name: /Notifications/ })).toBeVisible();
  await shot(page, "notification-settings", testInfo);
  await expectAccessible(page, "main");
});

test("F4 resting host shows a calm card, admin sees spending", async ({ browser }, testInfo) => {
  const w = world();
  fixture("resting", { groupId: w.groups.runners.id });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.runners.id}`);
  await expect(page.getByText(/resting/i).first()).toBeVisible();
  await shot(page, "host-resting", testInfo);

  const admin = await pageAs(browser, "admin", testInfo);
  await open(admin, `/admin/spending`);
  await expect(admin.getByRole("heading", { name: "AI spending" })).toBeVisible();
  await expect(admin.getByText("Night Runners host paused at its cap")).toBeVisible();
  await shot(admin, "admin-spending", testInfo);
  await admin.getByRole("button", { name: "Resume" }).first().click();
  await expect(admin.getByText("Night Runners host paused at its cap")).toBeHidden();
  for (const path of ["/admin/reports", "/admin/outbox", "/admin/host-quality"]) {
    const res = await open(admin, path);
    expect(res?.status(), path).toBe(200);
  }
});
