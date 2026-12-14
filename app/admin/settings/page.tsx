import { inArray } from "drizzle-orm";
import { app_config } from "@/db/schema";
import { adminEmails } from "@/lib/admin/auth";
import { getSetting, SETTINGS, type SettingKey } from "@/lib/config";
import { getDb } from "@/lib/db";
import { ago } from "../styles";
import { PageTitle } from "../ui";
import { SettingForm } from "./setting-form";

export default async function AdminSettings() {
  const db = await getDb();
  const keys = Object.keys(SETTINGS) as SettingKey[];
  const stored = await db.select().from(app_config).where(inArray(app_config.key, keys));
  const values = await Promise.all(keys.map((k) => getSetting(k as never)));

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageTitle title="Settings" sub="Changes apply immediately, without a deploy. Reset returns a setting to its environment default." />
      <ul className="flex flex-col gap-3">
        {keys.map((key, i) => {
          const row = stored.find((r) => r.key === key);
          const def = SETTINGS[key];
          return (
            <li key={key} className="flex flex-col gap-2 rounded-2xl border border-seam bg-raised p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="tabular font-semibold">{key}</p>
                <p className="text-xs text-ink-3">{row ? `set ${ago(row.updated_at)}` : "default"}</p>
              </div>
              <p className="text-sm text-ink-2">{def.help}</p>
              <SettingForm
                settingKey={key}
                kind={def.kind}
                value={values[i]}
                min={"min" in def ? def.min : undefined}
                max={"max" in def ? def.max : undefined}
                overridden={!!row}
              />
            </li>
          );
        })}
      </ul>
      <div className="rounded-2xl border border-seam p-4 text-sm text-ink-2">
        <p className="font-semibold text-ink">Admins</p>
        <p className="mt-1">
          {adminEmails().size} admin account{adminEmails().size === 1 ? "" : "s"}, set by the <span className="tabular">ADMIN_EMAILS</span> secret.
          Change it with the Cloudflare CLI; it can&apos;t be edited here.
        </p>
      </div>
    </div>
  );
}
