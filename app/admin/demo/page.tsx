import { and, count, desc, eq, max } from "drizzle-orm";
import { adminCleanup, adminDeleteCommunities, adminSetCommunityFlag, adminSetSetting } from "@/app/actions/admin";
import { communities, memberships, messages, profiles } from "@/db/schema";
import { getSetting } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ago, btnDanger, btnPrimary, table } from "../styles";
import { ActionButton, PageTitle, Section, Stat } from "../ui";
import { WipeForm } from "./wipe-form";

export default async function AdminDemo() {
  const db = await getDb();
  const [demo, sandboxes, [{ personas }]] = await Promise.all([
    getSetting("demo_mode"),
    db
      .select({
        id: communities.id,
        name: communities.name,
        city: communities.city,
        owner: profiles.display_name,
        simulation_enabled: communities.simulation_enabled,
        created_at: communities.created_at,
      })
      .from(communities)
      .leftJoin(profiles, eq(profiles.id, communities.sandbox_owner))
      .where(eq(communities.is_demo, true))
      .orderBy(desc(communities.created_at))
      .limit(200),
    db.select({ personas: count() }).from(profiles).where(eq(profiles.is_persona, true)),
  ]);
  const ids = sandboxes.map((s) => s.id);
  const activity = ids.length
    ? await db
        .select({ id: messages.community_id, n: count(), last: max(messages.created_at) })
        .from(messages)
        .groupBy(messages.community_id)
    : [];
  const act = new Map(activity.map((a) => [a.id, a]));
  const [{ inDemo }] = await db
    .select({ inDemo: count() })
    .from(memberships)
    .innerJoin(communities, and(eq(communities.id, memberships.community_id), eq(communities.is_demo, true)));

  return (
    <div className="flex max-w-6xl flex-col gap-8">
      <PageTitle
        title="Demo"
        sub="Demo mode turns on simulated members, the 'Try the demo' button and the demo director controls. Off means no demo anywhere."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Demo mode" value={demo ? "On" : "Off"} tone={demo ? "warn" : "ok"} />
        <Stat label="Demo sandboxes" value={sandboxes.length} hint={`${inDemo} memberships`} />
        <Stat label="Simulated members" value={personas} hint="Re-seed with npm run seed:personas" />
      </div>
      <div>
        <ActionButton action={adminSetSetting.bind(null, "demo_mode", JSON.stringify(!demo))} className={demo ? btnDanger : btnPrimary}>
          {demo ? "Turn demo mode off" : "Turn demo mode on"}
        </ActionButton>
      </div>

      <Section title="Ongoing demos">
        <div className="overflow-x-auto rounded-2xl border border-seam bg-raised">
          <table className={table}>
            <thead>
              <tr><th>Sandbox</th><th>Owner</th><th>City</th><th className="text-right">Messages</th><th>Last activity</th><th>Simulation</th><th /></tr>
            </thead>
            <tbody>
              {sandboxes.length === 0 && <tr><td colSpan={7} className="text-ink-3">No demo sandboxes.</td></tr>}
              {sandboxes.map((s) => (
                <tr key={s.id}>
                  <td className="font-medium">{s.name}</td>
                  <td>{s.owner ?? "?"}</td>
                  <td>{s.city}</td>
                  <td className="tabular text-right">{act.get(s.id)?.n ?? 0}</td>
                  <td className="text-ink-2">{ago(act.get(s.id)?.last ?? s.created_at)}</td>
                  <td>
                    <ActionButton action={adminSetCommunityFlag.bind(null, s.id, "simulation_enabled", !s.simulation_enabled)}>
                      {s.simulation_enabled ? "Stop" : "Start"}
                    </ActionButton>
                  </td>
                  <td>
                    <ActionButton action={adminDeleteCommunities.bind(null, [s.id])} className={btnDanger} confirm="Delete this sandbox?">
                      End
                    </ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Clean up">
        <div className="flex flex-col gap-3 rounded-2xl border border-seam bg-raised p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>Delete every demo sandbox and its data.</p>
            <ActionButton action={adminCleanup.bind(null, "demo_communities", "")} className={btnDanger} confirm="Delete all demo sandboxes?">
              Delete demo sandboxes
            </ActionButton>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seam pt-3">
            <p>Delete all simulated members and everything they posted.</p>
            <ActionButton action={adminCleanup.bind(null, "personas", "")} className={btnDanger} confirm="Delete all simulated members?">
              Delete simulated members
            </ActionButton>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-seam pt-3">
            <p>Delete all &ldquo;Try the demo&rdquo; accounts.</p>
            <ActionButton action={adminCleanup.bind(null, "anonymous", "")} className={btnDanger} confirm="Delete all demo accounts?">
              Delete demo accounts
            </ActionButton>
          </div>
          <div className="border-t border-seam pt-3">
            <WipeForm />
          </div>
        </div>
      </Section>
    </div>
  );
}
