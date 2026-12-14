import Link from "next/link";
import { overview, recentErrors } from "@/lib/admin/stats";
import { getSetting } from "@/lib/config";
import { ago, num, table } from "./styles";
import { PageTitle, Section, Stat } from "./ui";

export default async function AdminOverview() {
  const [o, errors, demo] = await Promise.all([overview(), recentErrors(), getSetting("demo_mode")]);
  const heartbeatAge = o.heartbeatAgeMs;
  const budgetPct = o.budget ? Math.min(100, Math.round((o.tokensToday / o.budget) * 100)) : 100;
  const runs = Object.values(o.runs24h).reduce((a, b) => a + b, 0);

  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <PageTitle title="Overview" sub="Live state of Hostless. Numbers refresh on every visit." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Host heartbeat"
          value={ago(o.lastHeartbeat)}
          tone={heartbeatAge < 5 * 60_000 ? "ok" : heartbeatAge < 30 * 60_000 ? "warn" : "bad"}
          hint="Last host turn started (cron every 2 min)"
        />
        <Stat
          label="Host tokens today (Manila)"
          value={`${budgetPct}%`}
          tone={budgetPct >= 100 ? "bad" : budgetPct > 75 ? "warn" : "ok"}
          hint={`${num(o.tokensToday)} of ${num(o.budget)}`}
        />
        <Stat label="Accounts" value={num(o.humans)} hint={`${num(o.anonymous)} demo sessions · ${num(o.personas)} simulated`} />
        <Stat label="Groups" value={num(o.groups)} hint={`${num(o.demoGroups)} demo sandboxes · demo mode ${demo ? "on" : "off"}`} />
        <Stat label="Messages (24h)" value={num(o.messages24h)} />
        <Stat
          label="Host turns (24h)"
          value={num(runs)}
          hint={Object.entries(o.runs24h)
            .map(([k, v]) => `${num(v)} ${k.replace("_", " ")}`)
            .join(" · ")}
          tone={(o.runs24h.error ?? 0) > 0 ? "warn" : undefined}
        />
        <Stat label="Open safety flags" value={num(o.openFlags)} tone={o.openFlags ? "warn" : "ok"} hint={<Link href="/admin/safety" className="underline">Review</Link>} />
        <Stat label="Pending join requests" value={num(o.pendingRequests)} hint={<Link href="/admin/safety" className="underline">Open</Link>} />
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-seam" role="meter" aria-valuenow={budgetPct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily token budget used">
        <div className={`h-full rounded-full ${budgetPct >= 100 ? "bg-guard" : "bg-host"}`} style={{ width: `${budgetPct}%` }} />
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-2">
        <Section title="Recent host errors">
          <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
            <table className={table}>
              <thead>
                <tr><th>When</th><th>Community</th><th>Error</th></tr>
              </thead>
              <tbody>
                {errors.runs.length === 0 && (
                  <tr><td colSpan={3} className="text-ink-3">None</td></tr>
                )}
                {errors.runs.map((e, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap text-ink-3">{ago(e.at)}</td>
                    <td className="whitespace-nowrap">{e.community ?? "deleted"}</td>
                    <td className="max-w-md truncate" title={e.error ?? ""}>{e.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <Section title="Recent model errors">
          <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
            <table className={table}>
              <thead>
                <tr><th>When</th><th>Provider</th><th>Route</th><th>Error</th></tr>
              </thead>
              <tbody>
                {errors.calls.length === 0 && (
                  <tr><td colSpan={4} className="text-ink-3">None</td></tr>
                )}
                {errors.calls.map((e, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap text-ink-3">{ago(e.at)}</td>
                    <td>{e.provider === "meta" ? "Meta" : "Fast model"}</td>
                    <td className="tabular">{e.route}</td>
                    <td className="max-w-md truncate" title={e.error ?? ""}>{e.error}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      </div>
    </div>
  );
}
