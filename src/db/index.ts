import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";

export function isNeonConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith("postgres://") || url.startsWith("postgresql://")));
}

type NeonDbBundle = {
  db: ReturnType<typeof drizzle<typeof schema>>;
  sql: NeonQueryFunction<false, false>;
};

let cachedUrl = "";
let cachedBundle: NeonDbBundle | null = null;
let schemaReadyUrl = "";
let schemaInitPromise: Promise<void> | null = null;

export function getNeonDb(): NeonDbBundle | null {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || (!url.startsWith("postgres://") && !url.startsWith("postgresql://"))) {
    return null;
  }

  if (cachedBundle && cachedUrl === url) {
    return cachedBundle;
  }

  const sql = neon(url);
  const db = drizzle(sql, { schema });
  cachedUrl = url;
  cachedBundle = { db, sql };
  return cachedBundle;
}

/**
 * Ensures the 3 Drizzle showcase tables exist in Neon Postgres without requiring
 * a separate manual migration command after adding DATABASE_URL to .env.local.
 */
export async function ensureNeonSchema(): Promise<NeonDbBundle | null> {
  const bundle = getNeonDb();
  if (!bundle) return null;

  const url = process.env.DATABASE_URL!.trim();
  if (schemaReadyUrl === url) return bundle;

  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      await bundle.sql`
        CREATE TABLE IF NOT EXISTS showcase_profiles (
          uid TEXT PRIMARY KEY,
          nickname TEXT,
          adventure_rank INTEGER,
          world_level INTEGER,
          signature TEXT,
          active_showcase_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          last_fetched_at TIMESTAMPTZ NOT NULL,
          last_upstream_ttl INTEGER
        )
      `;
      await bundle.sql`
        CREATE TABLE IF NOT EXISTS showcase_characters (
          uid TEXT NOT NULL,
          character_id INTEGER NOT NULL,
          data JSONB NOT NULL,
          build_hash TEXT NOT NULL,
          in_current_showcase BOOLEAN NOT NULL DEFAULT true,
          showcase_slot_order INTEGER,
          first_seen_at TIMESTAMPTZ NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL,
          last_seen_in_enka_at TIMESTAMPTZ NOT NULL,
          PRIMARY KEY (uid, character_id)
        )
      `;
      await bundle.sql`
        CREATE INDEX IF NOT EXISTS idx_showcase_characters_uid
        ON showcase_characters (uid)
      `;
      await bundle.sql`
        CREATE TABLE IF NOT EXISTS showcase_snapshots (
          snapshot_key TEXT PRIMARY KEY,
          uid TEXT NOT NULL,
          character_id INTEGER NOT NULL,
          captured_at TIMESTAMPTZ NOT NULL,
          build_hash TEXT NOT NULL,
          data JSONB NOT NULL
        )
      `;
      await bundle.sql`
        CREATE INDEX IF NOT EXISTS idx_showcase_snapshots_uid
        ON showcase_snapshots (uid)
      `;
      await bundle.sql`
        CREATE INDEX IF NOT EXISTS idx_showcase_snapshots_uid_char
        ON showcase_snapshots (uid, character_id, captured_at)
      `;
      schemaReadyUrl = url;
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }

  await schemaInitPromise;
  return bundle;
}
