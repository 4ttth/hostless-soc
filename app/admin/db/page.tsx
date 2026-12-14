import Link from "next/link";
import { describeTable, tableCounts, TABLES, type TableName } from "@/lib/admin/tables";
import { num } from "../styles";
import { PageTitle } from "../ui";

export default async function AdminDatabase() {
  const counts = await tableCounts();
  const names = Object.keys(TABLES) as TableName[];
  const groups = [...new Set(names.map((n) => TABLES[n].group))];
  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <PageTitle title="Database" sub="Browse, search, add, edit and delete rows in every D1 table. Secrets (password hashes, tokens) stay hidden." />
      {groups.map((g) => (
        <section key={g} className="flex flex-col gap-3">
          <h2 className="font-semibold tracking-tight">{g}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {names
              .filter((n) => TABLES[n].group === g)
              .map((n) => (
                <li key={n}>
                  <Link href={`/admin/db/${n}`} className="flex flex-col gap-1 rounded-2xl border border-seam bg-raised p-4 transition-colors hover:border-seam-strong">
                    <span className="tabular font-medium">{n}</span>
                    <span className="text-xs text-ink-3">
                      {num(counts[n])} rows · {describeTable(n).columns.length} columns
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
