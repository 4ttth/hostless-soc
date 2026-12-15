import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, open, pageAs, shot, world } from "./helpers";

// F6 "Idea spotted": a member floats an activity, the host asks in chat whether to plan it,
// and two more yeses (quorum 3) hand it to the host.
test.describe.configure({ mode: "serial" });

async function waitForIdea(page: Page, url: string) {
  await expect
    .poll(async () => {
      await open(page, url);
      return page.getByRole("article", { name: "Idea spotted" }).count();
    }, { timeout: 30_000 })
    .toBeGreaterThan(0);
  return page.getByRole("article", { name: "Idea spotted" }).last();
}

test("host turns a chat idea into an Idea spotted question, and yeses hand it to the host", async ({ browser }, testInfo) => {
  const w = world();
  // Each project uses its own group: ideas are spotted at most once per group every 6 hours.
  const mobile = testInfo.project.name === "mobile";
  const group = mobile ? w.groups.film : w.groups.pickleball;
  const [activity, text, yes1, yes2] = mobile
    ? ["hiking", "We should go hiking at Mt. Arayat this weekend", "ana", "paolo"]
    : ["pickleball", "Let's play pickleball doubles on Saturday", "ana", "paolo"];
  const url = `/c/${group.id}`;

  const kyle = await pageAs(browser, "kyle", testInfo);
  await open(kyle, url);
  await kyle.getByRole("combobox", { name: "Message" }).fill(text);
  await kyle.getByRole("button", { name: "Send" }).click();

  const first = await pageAs(browser, yes1, testInfo);
  const card = await waitForIdea(first, url);
  await expect(card).toContainText(`Looks like Kyle is up for ${activity}. Anyone else in? Should I organize a ${activity} meetup?`);
  await expect(card.getByRole("button", { name: "Not now" })).toBeVisible();
  await card.getByRole("button", { name: "Yes, plan it" }).click();
  await expect(card.getByRole("button", { name: "You're in" })).toBeVisible();
  await expect(card).toContainText("One more yes and I'll start planning.");
  await shot(first, "idea-spotted", testInfo);
  await expectAccessible(first, "[aria-label='Group chat']");

  // Week ahead shows the same card as chat: "Idea spotted" with a green border on every side.
  await open(first, `${url}/plans`);
  const weekCard = first.locator("article", { hasText: "Idea spotted" }).first();
  await expect(weekCard).toBeVisible();
  await expect(weekCard.getByRole("button", { name: "Yes, plan it" })).toBeVisible();
  await shot(first, "idea-spotted-week-ahead", testInfo);

  const second = await pageAs(browser, yes2, testInfo);
  const card2 = await waitForIdea(second, url);
  await expect(card2).toContainText(`Looks like ${activity} is something several of you want to do:`);
  await Promise.all([
    second.waitForResponse((r) => r.request().method() === "POST" && r.ok()),
    card2.getByRole("button", { name: "Yes, plan it" }).click(),
  ]);

  // The third yes reaches quorum: the idea is handed to the host.
  await expect
    .poll(async () => {
      await open(second, url);
      return second.getByRole("article", { name: "Idea spotted" }).last().innerText();
    }, { timeout: 20_000 })
    .toContain("On it! I'm planning this one.");
  await expect(second.getByText(`3 of you are in for a ${activity} meetup.`)).toBeVisible();
});
