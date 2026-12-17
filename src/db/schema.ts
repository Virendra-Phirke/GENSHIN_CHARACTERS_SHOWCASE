import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { ShowcaseCharacter } from "@/lib/types";

export const showcaseProfiles = pgTable("showcase_profiles", {
  uid: text("uid").primaryKey(),
  nickname: text("nickname"),
  adventureRank: integer("adventure_rank"),
  worldLevel: integer("world_level"),
  signature: text("signature"),
  activeShowcaseIds: jsonb("active_showcase_ids").$type<number[]>().notNull().default([]),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true, mode: "string" }).notNull(),
  lastUpstreamTtl: integer("last_upstream_ttl"),
});

export const showcaseCharacters = pgTable(
  "showcase_characters",
  {
    uid: text("uid").notNull(),
    characterId: integer("character_id").notNull(),
    data: jsonb("data").$type<ShowcaseCharacter>().notNull(),
    buildHash: text("build_hash").notNull(),
    inCurrentShowcase: boolean("in_current_showcase").notNull().default(true),
    showcaseSlotOrder: integer("showcase_slot_order"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true, mode: "string" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }).notNull(),
    lastSeenInEnkaAt: timestamp("last_seen_in_enka_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.uid, table.characterId] }),
    index("idx_showcase_characters_uid").on(table.uid),
  ],
);

export const showcaseSnapshots = pgTable(
  "showcase_snapshots",
  {
    snapshotKey: text("snapshot_key").primaryKey(),
    uid: text("uid").notNull(),
    characterId: integer("character_id").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true, mode: "string" }).notNull(),
    buildHash: text("build_hash").notNull(),
    data: jsonb("data").$type<ShowcaseCharacter>().notNull(),
  },
  (table) => [
    index("idx_showcase_snapshots_uid").on(table.uid),
    index("idx_showcase_snapshots_uid_char").on(table.uid, table.characterId, table.capturedAt),
  ],
);

export type ShowcaseProfileRow = typeof showcaseProfiles.$inferSelect;
export type ShowcaseCharacterRow = typeof showcaseCharacters.$inferSelect;
export type ShowcaseSnapshotRow = typeof showcaseSnapshots.$inferSelect;
