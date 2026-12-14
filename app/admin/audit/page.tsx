import { desc } from "drizzle-orm";
import { admin_audit } from "@/db/schema";
import { getDb } from "@/lib/db";
import { ago, table } from "../styles";
import { PageTitle } from "../ui";

export default async function AdminAudit() {
  const db = await getDb();
  const rows = await db.select().from(admin_audit).orderBy(desc(admin_audit.created_at)).limit(200);
  return (
    <div className="flex max-w-6xl flex-col gap-4">
      <PageTitle title="Audit log" sub="Every change made from this console, newest first (last 200)." />
      <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
        <table className={table}>
          <thead>
            <tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th><th>Detail</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="text-ink-3">No changes yet.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-ink-3" title={r.created_at}>{ago(r.created_at)}</td>
                <td>{r.admin_email}</td>
                <td className="tabular">{r.action}</td>
                <td className="tabular max-w-60 truncate text-xs" title={r.target ?? ""}>{r.target ?? "-"}</td>
                <td className="max-w-md truncate text-xs text-ink-2" title={JSON.stringify(r.detail)}>{r.detail ? JSON.stringify(r.detail) : "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
