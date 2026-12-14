import { meetupOutcomes } from "@/lib/admin/meetups";
import { ago, table } from "../styles";
import { PageTitle, Section } from "../ui";

/** F9 admin: who turned up and whether it felt OK, for each past meetup. Counts only, no names. */
export default async function AdminMeetups() {
  const rows = await meetupOutcomes();
  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <PageTitle title="Meetups" sub="Attendance from check-ins and the private next-day answers. Uncomfortable answers also appear under Safety." />
      <Section title={`Past meetups (${rows.length})`}>
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr>
                <th>When</th>
                <th>Meetup</th>
                <th>Group</th>
                <th>Came</th>
                <th>Went OK</th>
                <th>Uncomfortable</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-ink-3">No meetups have happened yet.</td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="tabular">{ago(r.startsAt)}</td>
                  <td>{r.title}</td>
                  <td>{r.group}</td>
                  <td className="tabular">
                    {r.came} of {r.going}
                  </td>
                  <td className="tabular">{r.answers ? `${Math.round((r.ok / r.answers) * 100)}% (${r.answers})` : "No answers"}</td>
                  <td className={r.uncomfortable ? "tabular text-guard-ink" : "tabular"}>{r.uncomfortable}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}
