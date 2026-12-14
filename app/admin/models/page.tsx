import Link from "next/link";
import { hostStats, modelStats, type Range } from "@/lib/admin/stats";
import { num, table } from "../styles";
import { PageTitle, Section, Stat } from "../ui";

const RANGES: Range[] = ["24h", "7d", "30d"];
const PROVIDER = { meta: "Meta (Muse Spark, Muse Image, SAM 3.1)", fast: "Fast model", mock: "Mock" } as const;

export default async function AdminModels({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const range: Range = RANGES.includes(sp.range as Range) ? (sp.range as Range) : "24h";
  const [stats, host] = await Promise.all([modelStats(range), hostStats(range)]);

  const days = [...new Set(stats.daily.map((d) => d.day))];
  const peak = Math.max(1, ...days.map((d) => stats.daily.filter((x) => x.day === d).reduce((a, x) => a + x.tokens, 0)));
  const errRate = (t: { calls: number; errors: number }) => (t.calls ? `${((t.errors / t.calls) * 100).toFixed(1)}% errors` : "no calls");

  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <PageTitle
        title="Models & usage"
        sub="Every model call is logged with its route, tokens, latency and outcome (model_calls)."
      />
      <nav className="flex gap-1" aria-label="Range">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/admin/models?range=${r}`}
            aria-current={r === range ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-sm ${r === range ? "bg-host font-medium text-on-host" : "border border-seam text-ink-2"}`}
          >
            {r}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Meta calls" value={num(stats.meta.calls)} hint={errRate(stats.meta)} tone={stats.meta.errors ? "warn" : undefined} />
        <Stat label="Meta tokens" value={num(stats.meta.input + stats.meta.output)} hint={`${num(stats.meta.input)} in · ${num(stats.meta.output)} out`} />
        <Stat label="Fast model calls" value={num(stats.fast.calls)} hint={errRate(stats.fast)} tone={stats.fast.errors ? "warn" : undefined} />
        <Stat label="Fast model tokens" value={num(stats.fast.input + stats.fast.output)} hint={`${num(stats.fast.input)} in · ${num(stats.fast.output)} out`} />
      </div>

      {days.length > 1 && (
        <Section title="Tokens per day">
          <div className="flex h-40 items-end gap-1.5 rounded-2xl border border-seam bg-raised p-4" role="img" aria-label="Tokens per day by provider">
            {days.map((d) => {
              const meta = stats.daily.find((x) => x.day === d && x.provider === "meta")?.tokens ?? 0;
              const fast = stats.daily.find((x) => x.day === d && x.provider === "fast")?.tokens ?? 0;
              return (
                <div key={d} className="flex h-full flex-1 flex-col justify-end gap-px" title={`${d}: ${num(meta)} Meta · ${num(fast)} fast`}>
                  <div className="rounded-t-sm bg-[var(--ff-teal)]" style={{ height: `${(fast / peak) * 100}%` }} />
                  <div className="rounded-b-sm bg-host" style={{ height: `${(meta / peak) * 100}%` }} />
                </div>
              );
            })}
          </div>
          <p className="flex gap-4 text-xs text-ink-3">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-host" /> Meta</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[var(--ff-teal)]" /> Fast model</span>
          </p>
        </Section>
      )}

      <Section title="By route">
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr>
                <th>Provider</th><th>Model</th><th>Op</th><th>Route</th>
                <th className="text-right">Calls</th><th className="text-right">Errors</th>
                <th className="text-right">Tokens in</th><th className="text-right">Tokens out</th>
                <th className="text-right">Avg ms</th><th className="text-right">Max ms</th>
              </tr>
            </thead>
            <tbody>
              {stats.rows.length === 0 && <tr><td colSpan={10} className="text-ink-3">No calls in this range.</td></tr>}
              {stats.rows.map((r, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap">{PROVIDER[r.provider]}</td>
                  <td className="tabular text-xs">{r.model}</td>
                  <td>{r.op}</td>
                  <td className="tabular">{r.route}</td>
                  <td className="tabular text-right">{num(r.calls)}</td>
                  <td className={`tabular text-right ${r.errors ? "text-guard-ink" : ""}`}>{num(r.errors)}</td>
                  <td className="tabular text-right">{num(r.input)}</td>
                  <td className="tabular text-right">{num(r.output)}</td>
                  <td className="tabular text-right">{num(r.avgMs)}</td>
                  <td className="tabular text-right">{num(r.maxMs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Host agent by community">
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr>
                <th>Community</th><th className="text-right">Turns</th><th className="text-right">Acted</th>
                <th className="text-right">Rate limited</th><th className="text-right">Errors</th><th className="text-right">Tokens</th>
              </tr>
            </thead>
            <tbody>
              {host.length === 0 && <tr><td colSpan={6} className="text-ink-3">No host turns in this range.</td></tr>}
              {host.map((h) => (
                <tr key={h.community_id}>
                  <td>{h.name ?? "deleted"}</td>
                  <td className="tabular text-right">{num(h.runs)}</td>
                  <td className="tabular text-right">{num(Number(h.acted ?? 0))}</td>
                  <td className="tabular text-right">{num(Number(h.limited ?? 0))}</td>
                  <td className="tabular text-right">{num(Number(h.errors ?? 0))}</td>
                  <td className="tabular text-right">{num(Number(h.tokens ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
