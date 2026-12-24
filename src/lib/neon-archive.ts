import { and, asc, desc, eq, inArray, notInArray } from "drizzle-orm";
import { ensureNeonSchema } from "@/db";
import {
  type ShowcaseCharacterRow,
  type ShowcaseProfileRow,
  showcaseCharacters,
  showcaseProfiles,
  showcaseSnapshots,
} from "@/db/schema";
import {
  computeCharacterBuildHash,
  sanitizeCharacterPreservingExisting,
  sortShowcaseCharacters,
} from "@/lib/build-hash";
import type { PlayerShowcase, ShowcaseCharacter } from "@/lib/types";

const MAX_SNAPSHOTS_PER_CHAR = 5;

export type NeonBuildSnapshot = {
  snapshotKey: string;
  uid: string;
  characterId: number;
  capturedAt: string;
  buildHash: string;
  character: ShowcaseCharacter;
};

function rowToShowcaseCharacter(row: ShowcaseCharacterRow): ShowcaseCharacter {
  return {
    ...row.data,
    firstSeenAt: row.firstSeenAt,
    updatedAt: row.updatedAt,
    lastSeenInEnkaAt: row.lastSeenInEnkaAt,
    inCurrentShowcase: row.inCurrentShowcase,
    showcaseSlotOrder: row.showcaseSlotOrder ?? undefined,
    buildHash: row.buildHash,
  };
}

function buildShowcasePayload(
  uid: string,
  profile: ShowcaseProfileRow | undefined,
  rows: ShowcaseCharacterRow[],
): PlayerShowcase {
  const sorted = sortShowcaseCharacters(
    rows.map((row) => ({ ...row, id: row.characterId })),
  );

  const characters = sorted.map(rowToShowcaseCharacter);
  const liveIds = sorted.filter((r) => r.inCurrentShowcase).map((r) => r.characterId);

  return {
    uid,
    nickname: profile?.nickname ?? undefined,
    adventureRank: profile?.adventureRank ?? undefined,
    worldLevel: profile?.worldLevel ?? undefined,
    signature: profile?.signature ?? undefined,
    characters,
    fetchedAt: profile?.lastFetchedAt ?? new Date().toISOString(),
    upstreamTtl: profile?.lastUpstreamTtl ?? undefined,
    metadataComplete: true,
    liveCharacterIds: liveIds,
    archivedCount: characters.length - liveIds.length,
  };
}

/** Reads the full cumulative roster stored in Neon Postgres for a UID. */
export async function readShowcaseFromNeon(uid: string): Promise<PlayerShowcase | null> {
  const bundle = await ensureNeonSchema();
  if (!bundle) return null;

  const [profiles, rows] = await Promise.all([
    bundle.db.select().from(showcaseProfiles).where(eq(showcaseProfiles.uid, uid)).limit(1),
    bundle.db
      .select()
      .from(showcaseCharacters)
      .where(eq(showcaseCharacters.uid, uid))
      .orderBy(
        desc(showcaseCharacters.inCurrentShowcase),
        asc(showcaseCharacters.showcaseSlotOrder),
        desc(showcaseCharacters.updatedAt),
      ),
  ]);

  if (!rows.length) return null;
  return buildShowcasePayload(uid, profiles[0], rows);
}

/**
 * Merges a live Enka showcase response into Neon Postgres via Drizzle ORM:
 * - Inserts brand-new characters (e.g. 12 -> 16 when 4 are swapped in)
 * - Preserves previously stored characters that are no longer in Enka's live 12
 * - Saves build snapshots when an existing character's gear/stats change
 */
export async function mergeShowcaseIntoNeon(liveShowcase: PlayerShowcase): Promise<PlayerShowcase> {
  const bundle = await ensureNeonSchema();
  if (!bundle) return liveShowcase;

  const { db } = bundle;
  const uid = liveShowcase.uid;
  const now = liveShowcase.fetchedAt || new Date().toISOString();
  const metadataComplete = liveShowcase.metadataComplete !== false;

  const [existingProfiles, existingRows] = await Promise.all([
    db.select().from(showcaseProfiles).where(eq(showcaseProfiles.uid, uid)).limit(1),
    db.select().from(showcaseCharacters).where(eq(showcaseCharacters.uid, uid)),
  ]);

  const existingProfile = existingProfiles[0];
  const existingById = new Map<number, ShowcaseCharacterRow>(
    existingRows.map((row) => [row.characterId, row]),
  );

  const liveIds: number[] = [];
  const unchangedLiveIds: number[] = [];

  for (let slotIndex = 0; slotIndex < liveShowcase.characters.length; slotIndex += 1) {
    const rawChar = liveShowcase.characters[slotIndex];
    liveIds.push(rawChar.id);

    const existing = existingById.get(rawChar.id);
    const sanitized = sanitizeCharacterPreservingExisting(rawChar, existing?.data, metadataComplete);
    const incomingHash = computeCharacterBuildHash(sanitized);

    if (!existing) {
      await db
        .insert(showcaseCharacters)
        .values({
          uid,
          characterId: sanitized.id,
          data: sanitized,
          buildHash: incomingHash,
          inCurrentShowcase: true,
          showcaseSlotOrder: slotIndex,
          firstSeenAt: now,
          updatedAt: now,
          lastSeenInEnkaAt: now,
        })
        .onConflictDoUpdate({
          target: [showcaseCharacters.uid, showcaseCharacters.characterId],
          set: {
            data: sanitized,
            buildHash: incomingHash,
            inCurrentShowcase: true,
            showcaseSlotOrder: slotIndex,
            updatedAt: now,
            lastSeenInEnkaAt: now,
          },
        });
    } else {
      const changed = existing.buildHash !== incomingHash;
      const metaChanged =
        !existing.inCurrentShowcase || existing.showcaseSlotOrder !== slotIndex;

      if (!changed && !metaChanged) {
        unchangedLiveIds.push(existing.characterId);
        continue;
      }

      const canSnapshotExisting = !existing.data.name.startsWith("Character #");
      if (changed && canSnapshotExisting) {
        const charSnaps = await db
          .select()
          .from(showcaseSnapshots)
          .where(
            and(
              eq(showcaseSnapshots.uid, uid),
              eq(showcaseSnapshots.characterId, existing.characterId),
            ),
          )
          .orderBy(desc(showcaseSnapshots.capturedAt));

        if (!charSnaps.some((s) => s.buildHash === existing.buildHash)) {
          const capturedAt = existing.updatedAt || existing.lastSeenInEnkaAt || now;
          const snapshotKey = `${uid}:${existing.characterId}:${capturedAt}:${existing.buildHash}`;
          await db
            .insert(showcaseSnapshots)
            .values({
              snapshotKey,
              uid,
              characterId: existing.characterId,
              capturedAt,
              buildHash: existing.buildHash,
              data: existing.data,
            })
            .onConflictDoNothing();

          const overflow = charSnaps.slice(MAX_SNAPSHOTS_PER_CHAR - 1).map((s) => s.snapshotKey);
          if (overflow.length > 0) {
            await db
              .delete(showcaseSnapshots)
              .where(inArray(showcaseSnapshots.snapshotKey, overflow));
          }
        }
      }

      await db
        .update(showcaseCharacters)
        .set({
          data: sanitized,
          buildHash: incomingHash,
          inCurrentShowcase: true,
          showcaseSlotOrder: slotIndex,
          updatedAt: changed ? now : existing.updatedAt,
          lastSeenInEnkaAt: now,
        })
        .where(
          and(
            eq(showcaseCharacters.uid, uid),
            eq(showcaseCharacters.characterId, sanitized.id),
          ),
        );
    }
  }

  // Batch timestamp refresh for unchanged live characters in one single query
  if (unchangedLiveIds.length > 0) {
    await db
      .update(showcaseCharacters)
      .set({ lastSeenInEnkaAt: now })
      .where(
        and(
          eq(showcaseCharacters.uid, uid),
          inArray(showcaseCharacters.characterId, unchangedLiveIds),
        ),
      );
  }

  // Mark characters no longer in Enka's live 12 as archived (never delete them)
  if (liveIds.length > 0) {
    await db
      .update(showcaseCharacters)
      .set({
        inCurrentShowcase: false,
        showcaseSlotOrder: null,
      })
      .where(
        and(
          eq(showcaseCharacters.uid, uid),
          notInArray(showcaseCharacters.characterId, liveIds),
        ),
      );
  }

  const nextProfileValues = {
    uid,
    nickname: liveShowcase.nickname ?? existingProfile?.nickname ?? null,
    adventureRank: liveShowcase.adventureRank ?? existingProfile?.adventureRank ?? null,
    worldLevel: liveShowcase.worldLevel ?? existingProfile?.worldLevel ?? null,
    signature: liveShowcase.signature ?? existingProfile?.signature ?? null,
    activeShowcaseIds: liveIds,
    lastFetchedAt: now,
    lastUpstreamTtl: liveShowcase.upstreamTtl ?? existingProfile?.lastUpstreamTtl ?? null,
  };

  await db
    .insert(showcaseProfiles)
    .values(nextProfileValues)
    .onConflictDoUpdate({
      target: showcaseProfiles.uid,
      set: {
        nickname: nextProfileValues.nickname,
        adventureRank: nextProfileValues.adventureRank,
        worldLevel: nextProfileValues.worldLevel,
        signature: nextProfileValues.signature,
        activeShowcaseIds: nextProfileValues.activeShowcaseIds,
        lastFetchedAt: nextProfileValues.lastFetchedAt,
        lastUpstreamTtl: nextProfileValues.lastUpstreamTtl,
      },
    });

  const mergedRows = await db
    .select()
    .from(showcaseCharacters)
    .where(eq(showcaseCharacters.uid, uid));

  return buildShowcasePayload(uid, nextProfileValues, mergedRows);
}

/** Preserves archived Neon characters when Enka temporarily reports an empty showcase. */
export async function markNeonShowcaseEmpty(uid: string): Promise<PlayerShowcase | null> {
  const bundle = await ensureNeonSchema();
  if (!bundle) return null;

  const { db } = bundle;
  const rows = await db.select().from(showcaseCharacters).where(eq(showcaseCharacters.uid, uid));
  if (!rows.length) return null;

  await db
    .update(showcaseCharacters)
    .set({ inCurrentShowcase: false, showcaseSlotOrder: null })
    .where(eq(showcaseCharacters.uid, uid));

  await db
    .update(showcaseProfiles)
    .set({ activeShowcaseIds: [] })
    .where(eq(showcaseProfiles.uid, uid));

  return readShowcaseFromNeon(uid);
}

/** Reads historical build snapshots for a character from Neon Postgres (newest first). */
export async function readCharacterSnapshotsFromNeon(
  uid: string,
  characterId: number,
): Promise<NeonBuildSnapshot[]> {
  const bundle = await ensureNeonSchema();
  if (!bundle) return [];

  const rows = await bundle.db
    .select()
    .from(showcaseSnapshots)
    .where(
      and(
        eq(showcaseSnapshots.uid, uid),
        eq(showcaseSnapshots.characterId, characterId),
      ),
    )
    .orderBy(desc(showcaseSnapshots.capturedAt))
    .limit(MAX_SNAPSHOTS_PER_CHAR);

  return rows.map((row) => ({
    snapshotKey: row.snapshotKey,
    uid: row.uid,
    characterId: row.characterId,
    capturedAt: row.capturedAt,
    buildHash: row.buildHash,
    character: row.data,
  }));
}
