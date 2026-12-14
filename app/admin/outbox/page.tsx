import { desc } from "drizzle-orm";
import { outbox } from "@/db/schema";
import { getDb } from "@/lib/db";
import { ago, table } from "../styles";
import { PageTitle } from "../ui";

/** Every email the app queued or sent. 'preview' rows were not sent (no Email Sending binding). */
export default async function AdminOutbox() {
  const db = await getDb();
  const rows = await db.select().from(outbox).orderBy(desc(outbox.created_at)).limit(200);
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageTitle title="Outbox" sub="Emails, newest first. Transport 'preview' means kept here only (EMAIL_FROM or the SEND_EMAIL binding isn't set)." />
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className={table}>
          <thead>
            <tr>
              <th>Kind</th>
              <th>Subject</th>
              <th>Status</th>
              <th>Transport</th>
              <th>Send after</th>
              <th>Queued</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-subtle-foreground">No email yet. Reminders appear here when people RSVP.</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="tabular">{r.kind}</td>
                <td>{r.subject ?? "—"}</td>
                <td>{r.status}{r.last_error ? ` (${r.last_error})` : ""}</td>
                <td>{r.transport ?? "—"}</td>
                <td className="tabular">{r.send_after.slice(0, 16).replace("T", " ")}</td>
                <td>{ago(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
