import { spendingSummary } from "@/lib/ai/budget";
import { COMMUNITY_DAILY_CAP, SAFETY_DAILY_RESERVE } from "@/lib/ai/budget-core";
import { cn } from "@/lib/utils";
import { ago } from "../styles";
import { PageTitle } from "../ui";
import { AiHostsSwitch, IncidentActions } from "./controls";

const k = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n % 1_000_000 ? 1 : 0)}M` : `${Math.round(n / 1000)}k`);

const INCIDENT_TITLE: Record<string, string> = {
  cap: "host paused at its cap",
  loop: "host paused",
  spike: "Spend spike",
  global: "All AI hosts paused",
  manual: "Paused by an admin",
};

/** F4 admin: one big number, what needs attention, per-group bars, one switch. */
export default async function AdminSpending() {
  const s = await spendingSummary();
  const pct = Math.min(100, Math.round((s.used / s.budget) * 100));
  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <PageTitle title="AI spending" sub="Today, across every group. Each group has a daily cap; the global switch trips on its own at 80%." />

      <section aria-labelledby="spend-today">
        <p id="spend-today" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Today&apos;s AI spend</p>
        <p className="mt-1 flex items-baseline gap-3">
          <span className="tabular text-5xl font-semibold tracking-tight">{pct}%</span>
          <span className="tabular text-sm text-muted-foreground">
            {k(s.used)} of {k(s.budget)} tokens
          </span>
        </p>
        <div className="relative mt-3 h-2 rounded-full bg-muted" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily budget used">
          <div className={cn("h-full rounded-full", pct >= 80 ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
          <div className="absolute top-[-4px] h-4 w-0.5 bg-destructive" style={{ left: "80%" }} aria-hidden />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>Resets at midnight</span>
          <span>Auto-pause at 80%</span>
        </div>
        <p className="tabular mt-2 text-xs text-subtle-foreground">
          Safety reserve: {k(s.safetyUsed)} of {k(SAFETY_DAILY_RESERVE)} used
        </p>
      </section>

      <section aria-labelledby="attention">
        <h2 id="attention" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Needs attention</h2>
        {s.incidents.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Nothing right now. Every host is within budget.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {s.incidents.map((i) => {
              const detail = i.detail as { note?: string; reason?: string };
              return (
                <li key={i.id} className="border-l-2 border-destructive py-1 pl-4">
                  <p className="font-semibold">
                    {i.communityName ? `${i.communityName} ` : ""}
                    {INCIDENT_TITLE[i.kind] ?? i.kind}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {detail.note ?? detail.reason ?? ""} {ago(i.opened_at)}
                  </p>
                  {i.community_id && <IncidentActions communityId={i.community_id} cap={s.groups.find((g) => g.id === i.community_id)?.cap ?? COMMUNITY_DAILY_CAP} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="groups-today">
        <h2 id="groups-today" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Groups today</h2>
        {s.groups.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No group has used the AI today.</p>
        ) : (
          <ul className="mt-2">
            {s.groups.map((g) => {
              const full = g.used >= g.cap;
              return (
                <li key={g.id} className="border-b border-border py-3">
                  <div className="flex justify-between text-sm">
                    <span>{g.name}</span>
                    <span className={cn("tabular", full ? "text-destructive-foreground" : "text-muted-foreground")}>{k(g.used)}</span>
                  </div>
                  <div className="mt-2 h-1 rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", full ? "bg-destructive" : "bg-subtle-foreground")} style={{ width: `${Math.min(100, (g.used / g.cap) * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex-1">
          <p className="font-semibold">AI hosts</p>
          <p className="text-sm text-muted-foreground">Turning off pauses every host. Safety checks keep running.</p>
        </div>
        <AiHostsSwitch on={!s.killOn} />
      </section>
    </div>
  );
}
