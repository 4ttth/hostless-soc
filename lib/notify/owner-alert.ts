import "server-only";
import { appUrl, registerEmail } from "./outbox";

const TITLES: Record<string, string> = {
  cap: "A group's host hit its daily cap",
  loop: "A group's host was paused: likely a loop",
  spike: "AI spend spiked",
  global: "All AI hosts were paused",
  manual: "AI hosts paused by an admin",
};

registerEmail("owner_alert", async (p) => {
  const kind = String(p.incidentKind ?? "manual");
  return {
    subject: `[Hostless] ${TITLES[kind] ?? "AI spending alert"}`,
    heading: TITLES[kind] ?? "AI spending alert",
    intro: typeof p.note === "string" ? p.note : typeof p.reason === "string" ? `Reason: ${p.reason}.` : "The spending guard stepped in. Safety checks keep running.",
    facts: [
      { label: "Kind", value: kind },
      ...(typeof p.hostMessages === "number" ? [{ label: "Host msgs", value: String(p.hostMessages) }] : []),
    ],
    primary: { label: "Open Spending", url: appUrl("/admin/spending") },
  };
});
