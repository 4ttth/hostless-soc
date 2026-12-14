import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getRow, isTableName, listRows, PAGE_SIZE } from "@/lib/admin/tables";
import { btn, btnPrimary, field, num, table as tableCls } from "../../styles";
import { PageTitle } from "../../ui";
import { RowEditor } from "./row-editor";
import { SelectionBar } from "./selection";

type SP = Record<string, string | string[] | undefined>;

function cell(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export default async function AdminTable({ params, searchParams }: { params: Promise<{ table: string }>; searchParams: Promise<SP> }) {
  const { table } = await params;
  if (!isTableName(table)) notFound();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const page = Number(str("page") ?? 1) || 1;
  const q = str("q") ?? "";
  const dir = str("dir") === "asc" ? "asc" : "desc";
  const data = await listRows(table, { page, q, sort: str("sort"), dir });
  const editKey = str("edit");
  const editing = editKey ? await getRow(table, editKey).catch(() => null) : null;
  const creating = str("new") === "1" && !data.info.noInsert;
  const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  const href = (over: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: q || undefined, sort: data.sort, dir, page, ...over };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "") p.set(k, String(v));
    return `/admin/db/${table}?${p}`;
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title={table}
        sub={
          <>
            <Link href="/admin/db" className="underline">Database</Link> · {num(data.total)} rows · primary key {data.info.pk.join(" + ")}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <form className="flex flex-1 items-center gap-2" role="search">
          <input name="q" defaultValue={q} placeholder="Search text and id columns" className={`${field} min-w-0 flex-1`} aria-label="Search rows" />
          <input type="hidden" name="sort" value={data.sort} />
          <input type="hidden" name="dir" value={dir} />
          <button type="submit" className={btn}>Search</button>
        </form>
        {!data.info.noInsert && (
          <Link href={href({ new: 1, edit: undefined })} className={btnPrimary}>
            <Plus className="size-3.5" aria-hidden /> Add row
          </Link>
        )}
      </div>

      {(editing || creating) && (
        <RowEditor
          key={editKey ?? "new"}
          table={table}
          columns={data.info.columns}
          row={editing}
          rowKey={editing ? editKey! : null}
          closeHref={href({ edit: undefined, new: undefined })}
        />
      )}
      {editKey && !editing && <p className="text-sm text-guard-ink">That row no longer exists.</p>}

      <SelectionBar table={table} />

      <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
        <table className={tableCls}>
          <thead>
            <tr>
              <th className="w-8"><span className="sr-only">Select</span></th>
              <th className="w-8"><span className="sr-only">Edit</span></th>
              {data.info.columns.map((c) => (
                <th key={c.name} className="whitespace-nowrap">
                  <Link href={href({ sort: c.name, dir: data.sort === c.name && dir === "desc" ? "asc" : "desc", page: 1 })} className="inline-flex items-center gap-1 hover:text-ink">
                    {c.name}
                    {data.sort === c.name && (dir === "desc" ? <ArrowDown className="size-3" aria-hidden /> : <ArrowUp className="size-3" aria-hidden />)}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 && (
              <tr><td colSpan={data.info.columns.length + 2} className="text-ink-3">No rows.</td></tr>
            )}
            {data.rows.map(({ key, row }) => (
              <tr key={key} className={key === editKey ? "bg-ground" : undefined}>
                <td>
                  <input type="checkbox" form="admin-selection" name="key" value={key} aria-label="Select row" className="accent-[var(--host-ink)]" />
                </td>
                <td>
                  <Link href={href({ edit: key, new: undefined })} aria-label="Edit row" className="text-ink-3 hover:text-ink">
                    <Pencil className="size-3.5" aria-hidden />
                  </Link>
                </td>
                {data.info.columns.map((c) => (
                  <td key={c.name} className={`max-w-64 truncate ${c.kind === "integer" || c.kind === "real" ? "tabular text-right" : ""} ${row[c.name] === null ? "text-ink-3" : ""}`} title={cell(row[c.name]).slice(0, 2000)}>
                    {cell(row[c.name]).slice(0, 120)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav className="flex items-center gap-2 text-sm" aria-label="Pages">
        {page > 1 && <Link href={href({ page: page - 1 })} className={btn}>Previous</Link>}
        <span className="text-ink-3">Page {page} of {pages}</span>
        {page < pages && <Link href={href({ page: page + 1 })} className={btn}>Next</Link>}
      </nav>
    </div>
  );
}
