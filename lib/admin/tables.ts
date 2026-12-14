import "server-only";
import { and, asc, count, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { getTableConfig, type SQLiteColumn, type SQLiteTable } from "drizzle-orm/sqlite-core";
import * as s from "@/db/schema";
import { getDb } from "@/lib/db";

// A generic, typed view of every table for the admin database browser. Column types come from the
// Drizzle schema, so values are converted and validated per column before they reach D1. Secrets
// (password hashes, session tokens) are never sent to the browser and can't be edited.

type TableDef = {
  table: SQLiteTable;
  group: "Auth" | "Community" | "Host agent" | "Safety" | "Operations";
  /** Columns shown masked and never editable. */
  secret?: string[];
  /** No inserts from the console (rows are created by their own flows, e.g. sign-up). */
  noInsert?: boolean;
  /** Default sort column (descending). */
  sort?: string;
};

export const TABLES = {
  user: { table: s.user, group: "Auth", noInsert: true, sort: "created_at" },
  session: { table: s.session, group: "Auth", secret: ["token"], noInsert: true, sort: "created_at" },
  account: {
    table: s.account,
    group: "Auth",
    secret: ["password", "access_token", "refresh_token", "id_token"],
    noInsert: true,
    sort: "created_at",
  },
  verification: { table: s.verification, group: "Auth", secret: ["value"], noInsert: true },
  profiles: { table: s.profiles, group: "Community", sort: "created_at" },
  communities: { table: s.communities, group: "Community", sort: "created_at" },
  memberships: { table: s.memberships, group: "Community", sort: "joined_at" },
  join_requests: { table: s.join_requests, group: "Community", sort: "created_at" },
  invites: { table: s.invites, group: "Community", sort: "created_at" },
  messages: { table: s.messages, group: "Community", sort: "created_at" },
  polls: { table: s.polls, group: "Community", sort: "created_at" },
  poll_votes: { table: s.poll_votes, group: "Community", sort: "created_at" },
  events: { table: s.events, group: "Community", sort: "created_at" },
  event_rsvps: { table: s.event_rsvps, group: "Community", sort: "updated_at" },
  photos: { table: s.photos, group: "Community", sort: "created_at" },
  photo_faces: { table: s.photo_faces, group: "Community" },
  community_memory: { table: s.community_memory, group: "Host agent", sort: "updated_at" },
  agent_runs: { table: s.agent_runs, group: "Host agent", sort: "started_at" },
  agent_actions: { table: s.agent_actions, group: "Host agent", sort: "created_at" },
  safety_flags: { table: s.safety_flags, group: "Safety", sort: "created_at" },
  interest_tags: { table: s.interest_tags, group: "Safety", sort: "created_at" },
  interest_submissions: { table: s.interest_submissions, group: "Safety", sort: "created_at" },
  app_config: { table: s.app_config, group: "Operations", sort: "updated_at" },
  model_calls: { table: s.model_calls, group: "Operations", sort: "created_at" },
  push_subscriptions: { table: s.push_subscriptions, group: "Operations", secret: ["endpoint", "p256dh", "auth"], noInsert: true, sort: "created_at" },
  notify_state: { table: s.notify_state, group: "Operations", sort: "last_message_push_at" },
  admin_audit: { table: s.admin_audit, group: "Operations", sort: "created_at", noInsert: true },
} satisfies Record<string, TableDef>;

export type TableName = keyof typeof TABLES;

export const isTableName = (name: string): name is TableName => Object.hasOwn(TABLES, name);

export type ColumnKind = "text" | "integer" | "real" | "boolean" | "json" | "timestamp";

export type ColumnInfo = {
  name: string;
  kind: ColumnKind;
  notNull: boolean;
  hasDefault: boolean;
  primary: boolean;
  enumValues: string[] | null;
  secret: boolean;
};

const def = (name: TableName): TableDef => TABLES[name];

function kindOf(c: SQLiteColumn): ColumnKind {
  switch (c.columnType) {
    case "SQLiteBoolean":
      return "boolean";
    case "SQLiteTextJson":
      return "json";
    case "SQLiteTimestamp":
      return "timestamp";
    case "SQLiteInteger":
      return "integer";
    case "SQLiteReal":
      return "real";
    default:
      return "text";
  }
}

export function describeTable(name: TableName) {
  const d = def(name);
  const cfg = getTableConfig(d.table);
  const pkNames = cfg.primaryKeys.length
    ? cfg.primaryKeys[0].columns.map((c) => c.name)
    : cfg.columns.filter((c) => c.primary).map((c) => c.name);
  const columns: ColumnInfo[] = cfg.columns.map((c) => ({
    name: c.name,
    kind: kindOf(c),
    notNull: c.notNull,
    hasDefault: c.hasDefault,
    primary: pkNames.includes(c.name),
    enumValues: (c as { enumValues?: string[] }).enumValues?.length ? [...(c as { enumValues: string[] }).enumValues] : null,
    secret: d.secret?.includes(c.name) ?? false,
  }));
  return { name, group: d.group, columns, pk: pkNames, noInsert: !!d.noInsert };
}

export type TableInfo = ReturnType<typeof describeTable>;

/** Drizzle column objects by SQL name (the schema's JS keys differ for Better Auth tables). */
function columnsBySqlName(name: TableName): Map<string, SQLiteColumn> {
  const cfg = getTableConfig(def(name).table);
  return new Map(cfg.columns.map((c) => [c.name, c]));
}

/** JS property names keyed by SQL column name, for building insert/update objects. */
function propNames(name: TableName): Map<string, string> {
  const table = def(name).table as unknown as Record<string, unknown>;
  const map = new Map<string, string>();
  for (const [prop, col] of Object.entries(table)) {
    if (col && typeof col === "object" && "columnType" in col && "name" in col) map.set((col as SQLiteColumn).name, prop);
  }
  return map;
}

export class AdminInputError extends Error {}

/** Converts a form value to the column's type. Empty → null (or "leave default" on insert). */
export function convert(col: ColumnInfo, raw: string | null): unknown {
  if (raw === null || raw === "") {
    if (col.kind === "boolean") return false;
    if (col.notNull && !col.hasDefault) throw new AdminInputError(`${col.name} is required`);
    return null;
  }
  switch (col.kind) {
    case "boolean":
      return raw === "true" || raw === "on" || raw === "1";
    case "integer": {
      const n = Number(raw);
      if (!Number.isInteger(n)) throw new AdminInputError(`${col.name} must be a whole number`);
      return n;
    }
    case "real": {
      const n = Number(raw);
      if (!Number.isFinite(n)) throw new AdminInputError(`${col.name} must be a number`);
      return n;
    }
    case "json":
      try {
        return JSON.parse(raw);
      } catch {
        throw new AdminInputError(`${col.name} must be valid JSON`);
      }
    case "timestamp": {
      const t = /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
      if (Number.isNaN(t)) throw new AdminInputError(`${col.name} must be a date`);
      return new Date(t);
    }
    default:
      if (col.enumValues && !col.enumValues.includes(raw)) {
        throw new AdminInputError(`${col.name} must be one of ${col.enumValues.join(", ")}`);
      }
      return raw;
  }
}

/** A row's primary key as a string for URLs (JSON for composite keys). */
export function encodePk(info: TableInfo, row: Record<string, unknown>): string {
  const values = info.pk.map((k) => row[k]);
  return JSON.stringify(values);
}

function pkWhere(name: TableName, info: TableInfo, encoded: string): SQL {
  let values: unknown;
  try {
    values = JSON.parse(encoded);
  } catch {
    throw new AdminInputError("bad row key");
  }
  if (!Array.isArray(values) || values.length !== info.pk.length) throw new AdminInputError("bad row key");
  const cols = columnsBySqlName(name);
  const parts = info.pk.map((k, i) => {
    const v = values[i];
    if (typeof v !== "string" && typeof v !== "number") throw new AdminInputError("bad row key");
    return eq(cols.get(k)!, v);
  });
  return and(...parts)!;
}

/** Plain JSON-safe row keyed by SQL column names, with secrets masked. */
function present(name: TableName, info: TableInfo, row: Record<string, unknown>): Record<string, unknown> {
  const props = propNames(name);
  const out: Record<string, unknown> = {};
  for (const c of info.columns) {
    const v = row[props.get(c.name) ?? c.name];
    if (c.secret) out[c.name] = v == null ? null : "••••••";
    else if (v instanceof Date) out[c.name] = v.toISOString();
    else out[c.name] = v ?? null;
  }
  return out;
}

export const PAGE_SIZE = 50;

export async function listRows(name: TableName, opts: { page?: number; q?: string; sort?: string; dir?: "asc" | "desc" }) {
  const db = await getDb();
  const info = describeTable(name);
  const table = def(name).table;
  const cols = columnsBySqlName(name);
  const conditions: SQL[] = [];
  const q = opts.q?.trim().slice(0, 100);
  if (q) {
    const like = `%${q.toLowerCase()}%`;
    const searchable = info.columns.filter((c) => !c.secret && (c.kind === "text" || c.kind === "json")).map((c) => cols.get(c.name)!);
    const idMatch = info.columns.filter((c) => !c.secret && (c.kind === "integer") && /^\d+$/.test(q)).map((c) => eq(cols.get(c.name)!, Number(q)));
    const terms = [...searchable.map((c) => sql`lower(${c}) like ${like}`), ...idMatch];
    if (terms.length) conditions.push(or(...terms)!);
  }
  const sortName = opts.sort && cols.has(opts.sort) ? opts.sort : (def(name).sort ?? info.pk[0]);
  const sortCol = cols.get(sortName)!;
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const where = conditions.length ? and(...conditions) : undefined;
  const [rows, [{ n }]] = await Promise.all([
    db
      .select()
      .from(table)
      .where(where)
      .orderBy(opts.dir === "asc" ? asc(sortCol) : desc(sortCol))
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db.select({ n: count() }).from(table).where(where),
  ]);
  return {
    info,
    total: n,
    page,
    sort: sortName,
    rows: (rows as Record<string, unknown>[]).map((r) => ({ key: encodePk(info, present(name, info, r)), row: present(name, info, r) })),
  };
}

export async function getRow(name: TableName, key: string) {
  const db = await getDb();
  const info = describeTable(name);
  const [row] = await db.select().from(def(name).table).where(pkWhere(name, info, key)).limit(1);
  return row ? present(name, info, row as Record<string, unknown>) : null;
}

export async function tableCounts(): Promise<Record<TableName, number>> {
  const db = await getDb();
  const names = Object.keys(TABLES) as TableName[];
  const counts = await Promise.all(names.map((n) => db.select({ n: count() }).from(def(n).table)));
  return Object.fromEntries(names.map((n, i) => [n, counts[i][0].n])) as Record<TableName, number>;
}

/** Builds an insert/update object from form fields, skipping secrets and untouched columns. */
function valuesFrom(name: TableName, info: TableInfo, form: Map<string, string | null>, mode: "insert" | "update") {
  const props = propNames(name);
  const out: Record<string, unknown> = {};
  for (const c of info.columns) {
    if (c.secret || !form.has(c.name)) continue;
    if (mode === "update" && c.primary) continue; // keys are immutable; delete and re-create instead
    const raw = form.get(c.name) ?? null;
    if (mode === "insert" && (raw === null || raw === "") && c.hasDefault) continue;
    out[props.get(c.name) ?? c.name] = convert(c, raw);
  }
  return out;
}

export async function insertRow(name: TableName, form: Map<string, string | null>) {
  const info = describeTable(name);
  if (info.noInsert) throw new AdminInputError("rows in this table are created by the app, not the console");
  const db = await getDb();
  const values = valuesFrom(name, info, form, "insert");
  await db.insert(def(name).table).values(values as never);
}

export async function updateRow(name: TableName, key: string, form: Map<string, string | null>) {
  const info = describeTable(name);
  const db = await getDb();
  const values = valuesFrom(name, info, form, "update");
  if (Object.keys(values).length === 0) return;
  await db.update(def(name).table).set(values as never).where(pkWhere(name, info, key));
}

export async function deleteRows(name: TableName, keys: string[]) {
  const info = describeTable(name);
  const db = await getDb();
  for (const key of keys.slice(0, 200)) {
    if (name === "user") {
      // Accounts and their profile go together (profiles have no foreign key to the auth table).
      const [id] = JSON.parse(key) as [string];
      await db.delete(s.profiles).where(eq(s.profiles.id, id));
    }
    await db.delete(def(name).table).where(pkWhere(name, info, key));
  }
}

/** For the community admin page: ids → names. */
export async function profileNames(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const db = await getDb();
  const rows = await db.select({ id: s.profiles.id, name: s.profiles.display_name }).from(s.profiles).where(inArray(s.profiles.id, ids));
  return new Map(rows.map((r) => [r.id, r.name]));
}
