import { moderationQueue } from "@/lib/safety/moderation";
import { ago } from "../styles";
import { PageTitle, Section } from "../ui";
import { AppealButtons, ReportButtons } from "./decide";

const SLA_HOURS = 24;

const REVIEWER = { haiku: "Claude Haiku", ember: "Muse Ember", spark: "Muse Spark" } as const;

function hoursSince(at: string) {
  return (Date.now() - Date.parse(at)) / 3600_000;
}

function Sla({ at }: { at: string }) {
  const hours = hoursSince(at);
  const late = hours > SLA_HOURS;
  return <span className={`tabular text-xs ${late ? "font-semibold text-destructive-foreground" : "text-muted-foreground"}`}>{late ? `Over SLA · ${ago(at)}` : `${Math.max(0, Math.round(SLA_HOURS - hours))}h left`}</span>;
}

/** F3 admin queue: open reports and appeals waiting for a person, oldest first, with a 24h SLA. */
export default async function AdminReports() {
  const q = await moderationQueue();
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageTitle title="Reports & appeals" sub="Oldest first. Aim to decide each within 24 hours." />
      <Section title={`Appeals (${q.pendingAppeals.length})`}>
        {q.pendingAppeals.length === 0 ? (
          <p className="text-sm text-muted-foreground">No appeals waiting.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {q.pendingAppeals.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4">
                <div className="flex justify-between gap-2">
                  <p className="text-sm">&ldquo;{q.bodies.get(a.message_id) ?? "(message gone)"}&rdquo;</p>
                  <Sla at={a.created_at} />
                </div>
                <p className="text-xs text-muted-foreground">AI: {String((a.ai_verdict as { reason?: string } | null)?.reason ?? "no verdict")}</p>
                <AppealButtons id={a.id} />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title={`Open reports (${q.openReports.length})`}>
        {q.openReports.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open reports.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {q.openReports.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-2xl border border-l-2 border-border border-l-destructive bg-card p-4">
                <div className="flex justify-between gap-2">
                  <p className="text-sm font-semibold">{r.reason.replace("_", " ")}</p>
                  <Sla at={r.created_at} />
                </div>
                {r.message_id != null && <p className="text-sm">&ldquo;{q.bodies.get(r.message_id) ?? "(message gone)"}&rdquo;</p>}
                {r.note && <p className="text-sm text-muted-foreground">Note: {r.note}</p>}
                {r.ai_review ? (
                  <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                    {r.ai_review.steps.map((s) => (
                      <li key={s.engine}>
                        <span className="font-semibold">{REVIEWER[s.engine]}</span>: {s.verdict} · {s.reason}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">AI review in progress</p>
                )}
                <p className="tabular text-xs text-subtle-foreground">target {r.target_user_id.slice(0, 8)} · group {r.community_id.slice(0, 8)}</p>
                <ReportButtons id={r.id} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
