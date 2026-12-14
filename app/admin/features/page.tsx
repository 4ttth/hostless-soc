import { eventCounts } from "@/lib/analytics/summary";
import { listFlags } from "@/lib/flags";
import { num, table } from "../styles";
import { PageTitle, Section } from "../ui";
import { FlagRow } from "./flag-row";

export default async function AdminFeatures() {
  const [flags, events] = await Promise.all([listFlags(), eventCounts(7)]);
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <PageTitle
        title="Features"
        sub="Roll each roadmap feature out by group. A percentage rolls out to a stable slice of groups; off turns it off everywhere."
      />
      <Section title="Rollout">
        <ul className="rounded-2xl border border-border bg-card px-4">
          {flags.map((f) => (
            <FlagRow key={f.flag} flag={f.flag} label={f.label} enabled={f.value.enabled} percent={f.value.percent} />
          ))}
        </ul>
      </Section>
      <Section title="Product events (7 days)">
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className={table}>
            <thead>
              <tr>
                <th>Event</th>
                <th>Count</th>
              </tr>
            </thead>
            <tbody>
              {events.length === 0 && (
                <tr>
                  <td colSpan={2} className="text-subtle-foreground">
                    No events yet. They appear as people use the new features.
                  </td>
                </tr>
              )}
              {events.map((e) => (
                <tr key={e.name}>
                  <td className="tabular">{e.name}</td>
                  <td className="tabular">{num(e.n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
