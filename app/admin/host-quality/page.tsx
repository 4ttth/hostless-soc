import { hostQuality } from "@/lib/feedback/host";
import { ago, table } from "../styles";
import { PageTitle, Section } from "../ui";

/** F8 admin: how helpful members find the host, by prompt version, and what's off. */
export default async function AdminHostQuality() {
  const q = await hostQuality();
  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <PageTitle title="Host quality" sub="Member ratings of the host's replies. Compare prompt versions before and after a change." />
      <Section title="Helpful rate by prompt version">
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className={table}>
            <thead>
              <tr>
                <th>Prompt version</th>
                <th>Ratings</th>
                <th>Helpful</th>
              </tr>
            </thead>
            <tbody>
              {q.byVersion.length === 0 && (
                <tr>
                  <td colSpan={3} className="text-subtle-foreground">No ratings yet.</td>
                </tr>
              )}
              {q.byVersion.map((v) => (
                <tr key={v.version}>
                  <td className="tabular">{v.version}</td>
                  <td className="tabular">{v.total}</td>
                  <td className="tabular">{Math.round((Number(v.helpful) / Math.max(1, Number(v.total))) * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title="Why not helpful">
        <ul className="flex flex-wrap gap-2 text-sm">
          {q.reasons.length === 0 && <li className="text-muted-foreground">Nothing yet.</li>}
          {q.reasons.map((r) => (
            <li key={r.reason ?? "none"} className="rounded-full border border-border px-3 py-1">
              {(r.reason ?? "no reason").replace("_", " ")} · <span className="tabular">{r.n}</span>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Recent not-helpful replies">
        <ul className="flex flex-col gap-3">
          {q.recent.map((r, i) => (
            <li key={i} className="rounded-2xl border border-border bg-card p-4 text-sm">
              <p>&ldquo;{r.body.slice(0, 300)}&rdquo;</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.reason ?? "no reason"}
                {r.note ? ` · ${r.note}` : ""} · {r.version} · {ago(r.at)}
              </p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
