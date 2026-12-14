import { adminDecideRequest, adminSetFlagStatus } from "@/app/actions/admin";
import { openFlags, pendingJoinRequests } from "@/lib/admin/stats";
import { ago, btnPrimary, table } from "../styles";
import { ActionButton, PageTitle, Section } from "../ui";

export default async function AdminSafety() {
  const [flags, requests] = await Promise.all([openFlags(), pendingJoinRequests()]);
  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <PageTitle title="Safety & requests" sub="Open safety flags and join requests the hosts haven't decided yet. Hosts act on their own; this is the override." />

      <Section
        title={`Open safety flags (${flags.length})`}
        actions={
          flags.length > 0 ? (
            <ActionButton action={adminSetFlagStatus.bind(null, flags.map((f) => f.id), "reviewed")} confirm={`Mark all ${flags.length} reviewed?`}>
              Mark all reviewed
            </ActionButton>
          ) : undefined
        }
      >
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr><th>When</th><th>Community</th><th>Type</th><th>Severity</th><th>Action</th><th>Evidence</th><th /></tr>
            </thead>
            <tbody>
              {flags.length === 0 && <tr><td colSpan={7} className="text-ink-3">Nothing open.</td></tr>}
              {flags.map((f) => (
                <tr key={f.id}>
                  <td className="whitespace-nowrap text-ink-3">{ago(f.created_at)}</td>
                  <td>{f.community ?? "-"}</td>
                  <td>{f.target_type} · {f.flag_type} <span className="text-xs text-ink-3">({f.source})</span></td>
                  <td className={f.severity === "high" ? "text-guard-ink" : ""}>{f.severity}</td>
                  <td>{f.action_taken}</td>
                  <td className="max-w-md">
                    <p className="line-clamp-3 text-xs text-ink-2" title={JSON.stringify(f.evidence)}>
                      {typeof f.evidence?.body === "string" ? f.evidence.body : JSON.stringify(f.evidence)}
                    </p>
                  </td>
                  <td className="whitespace-nowrap">
                    <ActionButton action={adminSetFlagStatus.bind(null, [f.id], "reviewed")}>Reviewed</ActionButton>{" "}
                    <ActionButton action={adminSetFlagStatus.bind(null, [f.id], "dismissed")}>Dismiss</ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title={`Pending join requests (${requests.length})`}>
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr><th>When</th><th>Group</th><th>Person</th><th>Note</th><th>Review tries</th><th /></tr>
            </thead>
            <tbody>
              {requests.length === 0 && <tr><td colSpan={6} className="text-ink-3">Nothing waiting.</td></tr>}
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-ink-3">{ago(r.created_at)}</td>
                  <td>{r.community}</td>
                  <td>{r.person}</td>
                  <td className="max-w-sm text-xs text-ink-2">{r.note ?? "-"}</td>
                  <td className="tabular">{r.attempts}</td>
                  <td className="whitespace-nowrap">
                    <ActionButton action={adminDecideRequest.bind(null, r.id, true)} className={btnPrimary}>Approve</ActionButton>{" "}
                    <ActionButton action={adminDecideRequest.bind(null, r.id, false)}>Decline</ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
