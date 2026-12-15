import { expect, test } from "@playwright/test";
import { expectAccessible, fixture, open, pageAs, shot, world } from "./helpers";

// The Week ahead decision panel, Undo, the written wrap, and flows that had no browser test.
test.describe.configure({ mode: "serial" });

test("Week ahead asks one open question with two answers and Undo", async ({ browser }, testInfo) => {
  const w = world();
  const group = w.groups.startups;
  const title = `Trail walk ${testInfo.project.name}`;
  const { eventId } = fixture<{ eventId: string }>("meetup", { groupId: group.id, startsInMin: 2000, title });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${group.id}/plans`);
  const dock = page.getByRole("region", { name: `Join ${title}?` });
  await expect(dock.getByRole("button")).toHaveCount(2);
  await shot(page, "week-decision", testInfo);
  await expectAccessible(page, "main");
  await dock.getByRole("button", { name: "I'm in" }).click();
  await expect(page.getByText("You're in.")).toBeVisible();
  await expect(dock).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(dock).toBeVisible();

  // The same first-time Undo on the meetup page.
  await open(page, `/c/${group.id}/plans/${eventId}`);
  await page.getByRole("button", { name: "I'm going" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "I'm going" })).toBeEnabled();

  await open(page, `/c/${group.id}/plans`);
  await dock.getByRole("button", { name: "Not this time" }).click();
  await expect(dock).toBeHidden();
});

test("on the day: running late tells the group, can't come frees the spot", async ({ browser }, testInfo) => {
  const w = world();
  const group = w.groups.startups;
  const title = `Right now ${testInfo.project.name}`;
  const { eventId } = fixture<{ eventId: string }>("meetup", { groupId: group.id, startsInMin: -5, going: ["Rafa"], title });
  const page = await pageAs(browser, "rafa", testInfo);
  await open(page, `/c/${group.id}/plans/${eventId}`);
  await page.getByRole("button", { name: "Running late" }).click();
  await expect(page.getByText("We let the group know")).toBeVisible();
  await open(page, `/c/${group.id}`);
  await expect(page.getByText(`Rafa is running late to ${title}.`)).toBeVisible();
  await open(page, `/c/${group.id}/plans/${eventId}`);
  await page.getByRole("button", { name: "Can't come" }).click();
  await expect(page.getByText("Thanks for telling us.")).toBeVisible();
  await expect(page.getByText("0 of 6 going")).toBeVisible();
});

test("a freed spot skips repeat no-shows, emails the person promoted and cancels the leaver's reminders", () => {
  const w = world();
  expect(fixture("waitlist", { groupId: w.groups.startups.id })).toEqual({ mika: "waitlist", rafa: "going", promotedEmail: true, kyleStillQueued: 0 });
});

test("unpopular and stale ideas are replaced or dropped", async ({ browser }, testInfo) => {
  const w = world();
  const r = fixture<{ title: string; passed: string; stale: string }>("ideaUpkeep", { groupId: w.groups.startups.id });
  expect(r).toMatchObject({ passed: "dismissed", stale: "dismissed" });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.startups.id}`);
  await expect(page.getByText(`"${r.title}" didn't fit most of you`)).toBeVisible();
});

test("icebreakers: a photo answer, and three who say hiking put it on Week ahead", async ({ browser }, testInfo) => {
  const w = world();
  const group = w.groups.startups;
  fixture("icebreaker", { groupId: group.id });
  fixture("hikingAnswers", { groupId: group.id });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${group.id}`);
  await page.getByRole("textbox", { name: "Your answer" }).fill("Hiking for me too");
  await page.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(page.getByText(/of you mentioned hiking/)).toBeVisible();

  // A photo answer, from someone who hasn't answered yet, closes their card too.
  fixture("icebreaker", { groupId: group.id });
  // open() waits for hydration; a bare reload let the click land before the button had a handler.
  await open(page, `/c/${group.id}`);
  await page.getByRole("button", { name: "Answer with a photo" }).click();
  const dialog = page.getByRole("dialog", { name: "Share a photo" });
  await dialog.locator("input[type=file]").setInputFiles("public/icons/icon-512.png");
  await dialog.getByRole("button", { name: /& share|Share with the group/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("section[aria-labelledby=ice-title]")).toBeHidden();
  await shot(page, "icebreaker-photo", testInfo);
});

test("the weekly wrap carries the host's own lines", async ({ browser }, testInfo) => {
  const w = world();
  fixture("wrap", { groupId: w.groups.startups.id });
  const page = await pageAs(browser, "kyle", testInfo);
  await open(page, `/c/${w.groups.startups.id}/home`);
  await expect(page.getByText("A good week to be in this group.")).toBeVisible();
});
