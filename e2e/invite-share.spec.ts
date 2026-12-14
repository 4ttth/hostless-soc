import { expect, test } from "@playwright/test";
import { expectAccessible, open, pageAs, shot, world } from "./helpers";

// F1 share: any member shares an invite link or QR code. Someone new opens it, signs up, onboards,
// and lands straight in that group (not a matched one).
test.describe.configure({ mode: "serial" });

test("share sheet shows the invite link and a QR code, and a new person joins through it", async ({ browser }, testInfo) => {
  const w = world();
  const film = w.groups.film;
  const invitee = `Invitee ${testInfo.project.name}`;

  // 1. A member opens the share sheet from the Group menu.
  const member = await pageAs(browser, "kyle", testInfo);
  await open(member, `/c/${film.id}`);
  await member.getByRole("button", { name: "Group menu" }).click();
  await member.getByRole("button", { name: /Share invite link/ }).click();
  const sheet = member.getByRole("dialog", { name: "Invite a friend" });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("img", { name: `QR code to join ${film.name}` })).toBeVisible();
  const link = await sheet.getByRole("textbox", { name: "Invite link" }).inputValue();
  expect(link).toMatch(/\/i\/[a-z0-9]{6,16}$/);
  await shot(member, "invite-share-sheet", testInfo);
  await expectAccessible(member, "[role=dialog]");

  // 2. Someone without an account opens the link (what scanning the QR does).
  const ctx = await browser.newContext({
    viewport: testInfo.project.use.viewport ?? undefined,
    isMobile: testInfo.project.use.isMobile,
    hasTouch: testInfo.project.use.hasTouch,
    baseURL: testInfo.project.use.baseURL,
  });
  const guest = await ctx.newPage();
  await guest.goto(new URL(link).pathname);
  await expect(guest).toHaveURL(/\/login\?invite=[a-z0-9]{6,16}$/);
  await guest.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 30_000 });
  await expect(guest.getByText(`You're invited to`)).toBeVisible();
  await expect(guest.getByText(film.name, { exact: true })).toBeVisible();
  await shot(guest, "invite-login-banner", testInfo);

  // 3. Sign up.
  await guest.getByRole("button", { name: /Create an account/ }).click();
  await guest.getByLabel("Email").fill(`invitee-${testInfo.project.name}-${Date.now()}@example.test`);
  await guest.getByLabel("Password").fill("invite-flow-pass-2026");
  await guest.getByRole("button", { name: /^Create account$/ }).click();
  await expect(guest).toHaveURL(/\/onboarding$/);
  await guest.locator("html[data-hydrated]").waitFor({ state: "attached", timeout: 30_000 });

  // 4. Onboarding.
  const next = () => guest.getByRole("button", { name: /^Continue$/ }).click();
  await guest.getByRole("button", { name: /Let's go/ }).click();
  await guest.getByRole("textbox", { name: "Display name" }).fill(invitee);
  await next();
  await guest.getByRole("button", { name: "Angeles" }).click();
  await next();
  // The interest search is always visible now (no button to open it).
  const find = guest.getByRole("textbox", { name: "Find or add an interest" });
  for (const tag of ["pickleball", "photography"]) {
    await find.fill(tag);
    await find.press("Enter");
  }
  await expect(guest.getByText(/Your picks\s*2\//i)).toBeVisible();
  await next();
  await guest.getByRole("button", { pressed: false }).filter({ hasText: /weekend|weekday/i }).first().click();
  await next();
  await next();
  await guest.getByRole("button", { name: "Find my community" }).click();

  // 5. Straight into the invited group.
  await expect(guest).toHaveURL(new RegExp(`/c/${film.id}$`), { timeout: 30_000 });
  await expect(guest.getByRole("heading", { name: film.name })).toBeVisible();
  await expect(guest.getByText(`${invitee} joined with an invite.`)).toBeVisible();
  await shot(guest, "invite-joined", testInfo);
  await ctx.close();
});
