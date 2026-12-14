import { Database, ExternalLink } from "lucide-react";
import Link from "next/link";
import { adminDeleteCommunities, adminRunHostTurn, adminSetCommunityFlag } from "@/app/actions/admin";
import { communityRows } from "@/lib/admin/stats";
import { ago, btnDanger, table, until } from "../styles";
import { ActionButton, PageTitle } from "../ui";

export default async function AdminCommunities() {
  const rows = await communityRows();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Communities" sub={`${rows.length} groups. Pause a host, run a turn now, or delete a group with everything in it.`} />
      <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
        <table className={table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>City</th>
              <th>Kind</th>
              <th className="text-right">Members</th>
              <th className="text-right">Messages</th>
              <th>Last message</th>
              <th>Host</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={8} className="text-ink-3">No communities.</td></tr>
            )}
            {rows.map((c) => (
              <tr key={c.id}>
                <td className="max-w-60">
                  <p className="truncate font-medium" title={c.name}>{c.name}</p>
                  <p className="tabular text-xs text-ink-3">{c.id.slice(0, 8)}</p>
                </td>
                <td>{c.city}</td>
                <td className="text-xs">
                  {c.is_demo ? "demo sandbox" : c.origin} · {c.visibility}
                </td>
                <td className="tabular text-right">{c.members}</td>
                <td className="tabular text-right">{c.messages}</td>
                <td className="whitespace-nowrap text-ink-2">{ago(c.lastMessage)}</td>
                <td className="whitespace-nowrap text-xs">
                  {c.agent_paused ? <span className="text-guard-ink">paused</span> : <span className="text-ok-ink">running</span>}
                  <span className="block text-ink-3">next turn {until(c.host_next_at)}</span>
                </td>
                <td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ActionButton action={adminSetCommunityFlag.bind(null, c.id, "agent_paused", !c.agent_paused)}>
                      {c.agent_paused ? "Resume host" : "Pause host"}
                    </ActionButton>
                    <ActionButton action={adminRunHostTurn.bind(null, c.id)}>Host turn now</ActionButton>
                    {c.is_demo && (
                      <ActionButton action={adminSetCommunityFlag.bind(null, c.id, "simulation_enabled", !c.simulation_enabled)}>
                        {c.simulation_enabled ? "Stop simulation" : "Start simulation"}
                      </ActionButton>
                    )}
                    <Link href={`/admin/db/messages?q=${c.id}`} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs text-ink-2 hover:text-ink" title="Messages in the database browser">
                      <Database className="size-3.5" aria-hidden /> Data
                    </Link>
                    <Link href={`/c/${c.id}`} className="inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs text-ink-2 hover:text-ink" title="Open (members only)">
                      <ExternalLink className="size-3.5" aria-hidden />
                    </Link>
                    <ActionButton action={adminDeleteCommunities.bind(null, [c.id])} className={btnDanger} confirm={`Delete "${c.name}" and all its data?`}>
                      Delete
                    </ActionButton>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
