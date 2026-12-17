import type { PlayerShowcase, ShowcaseCharacter } from "@/lib/types";

const DB_NAME = "astra_showcase_db";
const DB_VERSION = 2;
const PROFILES_STORE = "profiles";
const CHARACTERS_STORE = "characters";
const SNAPSHOTS_STORE = "snapshots";
const MAX_SNAPSHOTS_PER_CHAR = 5;

export type BuildSnapshotRecord = {
  snapshotKey: string;
  uid: string;
  characterId: number;
  capturedAt: string;
  buildHash: string;
  character: ShowcaseCharacter;
};

export type StoredProfileRecord = {
  uid: string;
  nickname?: string;
  adventureRank?: number;
  worldLevel?: number;
  signature?: string;
  activeShowcaseIds: number[];
  lastFetchedAt: string;
  lastUpstreamTtl?: number;
};

export type StoredShowcaseCharacter = ShowcaseCharacter & {
  uid: string;
  storageKey: string;
  firstSeenAt: string;
  updatedAt: string;
  lastSeenInEnkaAt: string;
  inCurrentShowcase: boolean;
  showcaseSlotOrder?: number;
  buildHash: string;
};

export type ArchiveMergeResult = {
  showcase: PlayerShowcase;
  added: number;
  updated: number;
  total: number;
};

export type ExportedArchiveBundle = {
  version: 1 | 2;
  exportedAt: string;
  profile: StoredProfileRecord;
  characters: StoredShowcaseCharacter[];
  snapshots?: BuildSnapshotRecord[];
};

function isIndexedDbSupported(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function makeStorageKey(uid: string, characterId: number): string {
  return `${uid}:${characterId}`;
}

/** Deterministic 32-bit FNV-1a hash of build-defining character properties. */
export function computeCharacterBuildHash(character: ShowcaseCharacter): string {
  const canonical = {
    level: character.level ?? null,
    friendship: character.friendship ?? null,
    constellation: character.constellation ?? null,
    rarity: character.rarity ?? null,
    critValue: character.critValue ?? null,
    weapon: character.weapon
      ? {
          name: character.weapon.name ?? null,
          level: character.weapon.level ?? null,
          refinement: character.weapon.refinement ?? null,
          baseAttack: character.weapon.baseAttack ?? null,
          substat: character.weapon.substat
            ? { label: character.weapon.substat.label, value: character.weapon.substat.value }
            : null,
        }
      : null,
    artifacts: (character.artifacts ?? []).map((art) => ({
      slotKey: art.slotKey ?? art.slot,
      name: art.name ?? null,
      setName: art.setName ?? null,
      level: art.level ?? null,
      rarity: art.rarity ?? null,
      mainStat: art.mainStat ? { label: art.mainStat.label, value: art.mainStat.value } : null,
      substats: (art.substats ?? []).map((s) => ({ label: s.label, value: s.value })),
    })),
    stats: (character.stats ?? []).map((s) => ({
      label: s.label,
      value: s.value,
      detail: s.detail ?? null,
    })),
    talents: (character.talents ?? []).map((t) => ({
      name: t.name,
      level: t.level,
    })),
    constellations: (character.constellations ?? []).map((c) => ({
      index: c.index,
      unlocked: c.unlocked,
    })),
  };

  const json = JSON.stringify(canonical);
  let hash = 0x811c9dc5;
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function sortStoredCharacters(characters: StoredShowcaseCharacter[]): StoredShowcaseCharacter[] {
  return [...characters].sort((a, b) => {
    const aLive = Boolean(a.inCurrentShowcase);
    const bLive = Boolean(b.inCurrentShowcase);
    if (aLive !== bLive) return aLive ? -1 : 1;

    if (aLive && bLive) {
      const slotA = a.showcaseSlotOrder ?? Number.MAX_SAFE_INTEGER;
      const slotB = b.showcaseSlotOrder ?? Number.MAX_SAFE_INTEGER;
      if (slotA !== slotB) return slotA - slotB;
    }

    const timeCompare = (b.updatedAt || "").localeCompare(a.updatedAt || "");
    if (timeCompare !== 0) return timeCompare;
    return a.id - b.id;
  });
}

function toPublicShowcase(
  uid: string,
  profile: StoredProfileRecord | undefined,
  records: StoredShowcaseCharacter[],
): PlayerShowcase {
  const sorted = sortStoredCharacters(records);
  const liveIds = sorted.filter((c) => c.inCurrentShowcase).map((c) => c.id);
  return {
    uid,
    nickname: profile?.nickname,
    adventureRank: profile?.adventureRank,
    worldLevel: profile?.worldLevel,
    signature: profile?.signature,
    characters: sorted,
    fetchedAt: profile?.lastFetchedAt ?? new Date().toISOString(),
    upstreamTtl: profile?.lastUpstreamTtl,
    metadataComplete: true,
    liveCharacterIds: liveIds,
    archivedCount: sorted.length - liveIds.length,
  };
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

let dbOpenPromise: Promise<IDBDatabase> | null = null;

function openShowcaseDb(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error("IndexedDB is unavailable in this environment."));
  }
  if (dbOpenPromise) return dbOpenPromise;

  dbOpenPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROFILES_STORE)) {
        db.createObjectStore(PROFILES_STORE, { keyPath: "uid" });
      }
      if (!db.objectStoreNames.contains(CHARACTERS_STORE)) {
        const store = db.createObjectStore(CHARACTERS_STORE, { keyPath: "storageKey" });
        store.createIndex("by_uid", "uid", { unique: false });
        store.createIndex("by_uid_updatedAt", ["uid", "updatedAt"], { unique: false });
      }
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        const snapStore = db.createObjectStore(SNAPSHOTS_STORE, { keyPath: "snapshotKey" });
        snapStore.createIndex("by_uid", "uid", { unique: false });
        snapStore.createIndex("by_uid_character", ["uid", "characterId"], { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbOpenPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbOpenPromise = null;
      reject(request.error ?? new Error("Could not open IndexedDB"));
    };

    request.onblocked = () => {
      dbOpenPromise = null;
      reject(new Error("IndexedDB upgrade blocked by another open tab"));
    };
  });

  return dbOpenPromise;
}

/** Hydrates the full accumulated showcase archive for a UID from IndexedDB. */
export async function readArchivedShowcase(uid: string): Promise<PlayerShowcase | null> {
  if (!isIndexedDbSupported()) return null;

  try {
    const db = await openShowcaseDb();
    const tx = db.transaction([PROFILES_STORE, CHARACTERS_STORE], "readonly");
    const profileReq = tx.objectStore(PROFILES_STORE).get(uid) as IDBRequest<StoredProfileRecord | undefined>;
    const charsReq = tx.objectStore(CHARACTERS_STORE).index("by_uid").getAll(uid) as IDBRequest<
      StoredShowcaseCharacter[]
    >;

    const [profile, chars] = await Promise.all([requestToPromise(profileReq), requestToPromise(charsReq)]);
    await transactionDone(tx);

    if (!chars.length) return null;
    return toPublicShowcase(uid, profile, chars);
  } catch {
    return null;
  }
}

function sanitizeIncomingWithExisting(
  incoming: ShowcaseCharacter,
  existing: StoredShowcaseCharacter | undefined,
  metadataComplete: boolean,
): ShowcaseCharacter {
  if (!existing || metadataComplete) {
    return incoming;
  }

  // Preserve valid previously-cached localized strings/assets if GitHub metadata partially failed
  const preservedName = incoming.name.startsWith("Character #") ? existing.name : incoming.name;
  const preservedWeapon = incoming.weapon
    ? {
        ...incoming.weapon,
        name: incoming.weapon.name || existing.weapon?.name,
        icon: incoming.weapon.icon || existing.weapon?.icon,
        iconFallback: incoming.weapon.iconFallback || existing.weapon?.iconFallback,
      }
    : incoming.weapon;

  const preservedArtifacts = incoming.artifacts.map((art, index) => {
    const oldArt = existing.artifacts.find((prev) =>
      art.slotKey ? prev.slotKey === art.slotKey : prev.slot === art.slot,
    ) ?? existing.artifacts[index];

    return {
      ...art,
      name: art.name || oldArt?.name,
      setName: art.setName || oldArt?.setName,
      icon: art.icon || oldArt?.icon,
      iconFallback: art.iconFallback || oldArt?.iconFallback,
    };
  });

  return {
    ...incoming,
    name: preservedName,
    element: incoming.element || existing.element,
    image: incoming.image || existing.image,
    imageFallback: incoming.imageFallback || existing.imageFallback,
    weapon: preservedWeapon,
    artifacts: preservedArtifacts,
    talents: incoming.talents.map((t, i) => ({
      ...t,
      icon: t.icon || existing.talents[i]?.icon,
      iconFallback: t.iconFallback || existing.talents[i]?.iconFallback,
    })),
    constellations: incoming.constellations.map((c, i) => ({
      ...c,
      icon: c.icon || existing.constellations[i]?.icon,
      iconFallback: c.iconFallback || existing.constellations[i]?.iconFallback,
    })),
  };
}

/**
 * Merges a live Enka showcase payload into IndexedDB:
 * - Inserts brand-new characters
 * - Updates builds only when stats/gear changed (based on buildHash)
 * - Preserves previously archived characters that are no longer in Enka's 12 slots
 */
export async function mergeLiveShowcase(liveShowcase: PlayerShowcase): Promise<ArchiveMergeResult> {
  if (!isIndexedDbSupported()) {
    return {
      showcase: liveShowcase,
      added: 0,
      updated: 0,
      total: liveShowcase.characters.length,
    };
  }

  const db = await openShowcaseDb();
  const tx = db.transaction([PROFILES_STORE, CHARACTERS_STORE, SNAPSHOTS_STORE], "readwrite");
  const profileStore = tx.objectStore(PROFILES_STORE);
  const charStore = tx.objectStore(CHARACTERS_STORE);
  const snapStore = tx.objectStore(SNAPSHOTS_STORE);

  const [existingProfile, existingChars, existingSnaps] = await Promise.all([
    requestToPromise(profileStore.get(liveShowcase.uid) as IDBRequest<StoredProfileRecord | undefined>),
    requestToPromise(
      charStore.index("by_uid").getAll(liveShowcase.uid) as IDBRequest<StoredShowcaseCharacter[]>,
    ),
    requestToPromise(
      snapStore.index("by_uid").getAll(liveShowcase.uid) as IDBRequest<BuildSnapshotRecord[]>,
    ),
  ]);

  const snapsByChar = new Map<number, BuildSnapshotRecord[]>();
  for (const snap of existingSnaps) {
    const list = snapsByChar.get(snap.characterId) ?? [];
    list.push(snap);
    snapsByChar.set(snap.characterId, list);
  }

  const now = liveShowcase.fetchedAt || new Date().toISOString();
  const metadataComplete = liveShowcase.metadataComplete !== false;
  const existingById = new Map<number, StoredShowcaseCharacter>(
    existingChars.map((record) => [record.id, record]),
  );
  const liveIds = new Set<number>();
  const finalRecords: StoredShowcaseCharacter[] = [];

  let added = 0;
  let updated = 0;

  liveShowcase.characters.forEach((rawChar, slotIndex) => {
    liveIds.add(rawChar.id);
    const existing = existingById.get(rawChar.id);
    const sanitized = sanitizeIncomingWithExisting(rawChar, existing, metadataComplete);
    const incomingHash = computeCharacterBuildHash(sanitized);

    let nextRecord: StoredShowcaseCharacter;
    if (!existing) {
      added += 1;
      nextRecord = {
        ...sanitized,
        uid: liveShowcase.uid,
        storageKey: makeStorageKey(liveShowcase.uid, sanitized.id),
        firstSeenAt: now,
        updatedAt: now,
        lastSeenInEnkaAt: now,
        inCurrentShowcase: true,
        showcaseSlotOrder: slotIndex,
        buildHash: incomingHash,
      };
    } else {
      const changed = existing.buildHash !== incomingHash;
      if (changed) {
        updated += 1;
        const charSnaps = (snapsByChar.get(existing.id) ?? []).sort((a, b) =>
          b.capturedAt.localeCompare(a.capturedAt),
        );
        const alreadySaved = charSnaps.some((s) => s.buildHash === existing.buildHash);
        if (!alreadySaved) {
          const capturedAt = existing.updatedAt || existing.lastSeenInEnkaAt || now;
          const cleanCopy: ShowcaseCharacter = { ...existing };
          const snapRecord: BuildSnapshotRecord = {
            snapshotKey: `${liveShowcase.uid}:${existing.id}:${capturedAt}:${existing.buildHash}`,
            uid: liveShowcase.uid,
            characterId: existing.id,
            capturedAt,
            buildHash: existing.buildHash,
            character: cleanCopy,
          };
          snapStore.put(snapRecord);
          charSnaps.unshift(snapRecord);
          while (charSnaps.length > MAX_SNAPSHOTS_PER_CHAR) {
            const oldest = charSnaps.pop();
            if (oldest) snapStore.delete(oldest.snapshotKey);
          }
          snapsByChar.set(existing.id, charSnaps);
        }
      }
      nextRecord = {
        ...sanitized,
        uid: liveShowcase.uid,
        storageKey: existing.storageKey,
        firstSeenAt: existing.firstSeenAt || now,
        updatedAt: changed ? now : existing.updatedAt || now,
        lastSeenInEnkaAt: now,
        inCurrentShowcase: true,
        showcaseSlotOrder: slotIndex,
        buildHash: incomingHash,
      };
    }

    charStore.put(nextRecord);
    finalRecords.push(nextRecord);
  });

  // Preserve every historical character swapped out of Enka's live 12 slots
  for (const existing of existingChars) {
    if (liveIds.has(existing.id)) continue;

    const archivedRecord: StoredShowcaseCharacter = existing.inCurrentShowcase || existing.showcaseSlotOrder != null
      ? {
          ...existing,
          inCurrentShowcase: false,
          showcaseSlotOrder: undefined,
        }
      : existing;

    if (archivedRecord !== existing) {
      charStore.put(archivedRecord);
    }
    finalRecords.push(archivedRecord);
  }

  const nextProfile: StoredProfileRecord = {
    uid: liveShowcase.uid,
    nickname: liveShowcase.nickname ?? existingProfile?.nickname,
    adventureRank: liveShowcase.adventureRank ?? existingProfile?.adventureRank,
    worldLevel: liveShowcase.worldLevel ?? existingProfile?.worldLevel,
    signature: liveShowcase.signature ?? existingProfile?.signature,
    activeShowcaseIds: liveShowcase.characters.map((c) => c.id),
    lastFetchedAt: now,
    lastUpstreamTtl: liveShowcase.upstreamTtl ?? existingProfile?.lastUpstreamTtl,
  };

  profileStore.put(nextProfile);
  await transactionDone(tx);

  const mergedShowcase = toPublicShowcase(liveShowcase.uid, nextProfile, finalRecords);
  return {
    showcase: mergedShowcase,
    added,
    updated,
    total: mergedShowcase.characters.length,
  };
}

/** Marks all currently stored characters as archived without deleting them when Enka reports an empty showcase. */
export async function markLiveShowcaseEmpty(uid: string): Promise<PlayerShowcase | null> {
  if (!isIndexedDbSupported()) return null;

  try {
    const db = await openShowcaseDb();
    const tx = db.transaction([PROFILES_STORE, CHARACTERS_STORE], "readwrite");
    const profileStore = tx.objectStore(PROFILES_STORE);
    const charStore = tx.objectStore(CHARACTERS_STORE);

    const [profile, chars] = await Promise.all([
      requestToPromise(profileStore.get(uid) as IDBRequest<StoredProfileRecord | undefined>),
      requestToPromise(charStore.index("by_uid").getAll(uid) as IDBRequest<StoredShowcaseCharacter[]>),
    ]);

    if (!chars.length) {
      await transactionDone(tx);
      return null;
    }

    const updatedChars = chars.map((char) => {
      if (!char.inCurrentShowcase && char.showcaseSlotOrder == null) return char;
      const copy: StoredShowcaseCharacter = {
        ...char,
        inCurrentShowcase: false,
        showcaseSlotOrder: undefined,
      };
      charStore.put(copy);
      return copy;
    });

    if (profile) {
      profileStore.put({ ...profile, activeShowcaseIds: [] });
    }

    await transactionDone(tx);
    return toPublicShowcase(uid, profile, updatedChars);
  } catch {
    return null;
  }
}

/** Reads stored historical build snapshots for a single character (newest first). */
export async function readCharacterSnapshots(
  uid: string,
  characterId: number,
): Promise<BuildSnapshotRecord[]> {
  if (!isIndexedDbSupported()) return [];

  try {
    const db = await openShowcaseDb();
    const tx = db.transaction([SNAPSHOTS_STORE], "readonly");
    const req = tx
      .objectStore(SNAPSHOTS_STORE)
      .index("by_uid_character")
      .getAll(IDBKeyRange.only([uid, characterId])) as IDBRequest<BuildSnapshotRecord[]>;
    const snaps = await requestToPromise(req);
    await transactionDone(tx);
    return [...snaps].sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch {
    return [];
  }
}

/** Exports the entire stored archive for a UID as formatted JSON for portable backups. */
export async function exportArchiveJson(uid: string): Promise<string | null> {
  if (!isIndexedDbSupported()) return null;

  const db = await openShowcaseDb();
  const tx = db.transaction([PROFILES_STORE, CHARACTERS_STORE, SNAPSHOTS_STORE], "readonly");
  const [profile, chars, snaps] = await Promise.all([
    requestToPromise(tx.objectStore(PROFILES_STORE).get(uid) as IDBRequest<StoredProfileRecord | undefined>),
    requestToPromise(
      tx.objectStore(CHARACTERS_STORE).index("by_uid").getAll(uid) as IDBRequest<StoredShowcaseCharacter[]>,
    ),
    requestToPromise(
      tx.objectStore(SNAPSHOTS_STORE).index("by_uid").getAll(uid) as IDBRequest<BuildSnapshotRecord[]>,
    ),
  ]);
  await transactionDone(tx);

  if (!chars.length) return null;

  const bundle: ExportedArchiveBundle = {
    version: 2,
    exportedAt: new Date().toISOString(),
    profile: profile ?? {
      uid,
      activeShowcaseIds: chars.filter((c) => c.inCurrentShowcase).map((c) => c.id),
      lastFetchedAt: new Date().toISOString(),
    },
    characters: sortStoredCharacters(chars),
    snapshots: snaps,
  };

  return JSON.stringify(bundle, null, 2);
}

/** Imports an exported JSON archive into IndexedDB, merging without losing newer local builds. */
export async function importArchiveJson(
  rawJson: string,
  targetUid: string,
): Promise<{ showcase: PlayerShowcase; imported: number }> {
  if (!isIndexedDbSupported()) {
    throw new Error("IndexedDB is unavailable in this browser.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("Invalid archive JSON file.");
  }

  const bundle = parsed as Partial<ExportedArchiveBundle>;
  if (
    !bundle ||
    typeof bundle !== "object" ||
    !Array.isArray(bundle.characters) ||
    (bundle.profile?.uid && bundle.profile.uid !== targetUid)
  ) {
    throw new Error("This backup file does not match the current showcase UID.");
  }

  const db = await openShowcaseDb();
  const tx = db.transaction([PROFILES_STORE, CHARACTERS_STORE, SNAPSHOTS_STORE], "readwrite");
  const profileStore = tx.objectStore(PROFILES_STORE);
  const charStore = tx.objectStore(CHARACTERS_STORE);
  const snapStore = tx.objectStore(SNAPSHOTS_STORE);

  const [existingProfile, existingChars] = await Promise.all([
    requestToPromise(profileStore.get(targetUid) as IDBRequest<StoredProfileRecord | undefined>),
    requestToPromise(
      charStore.index("by_uid").getAll(targetUid) as IDBRequest<StoredShowcaseCharacter[]>,
    ),
  ]);

  if (Array.isArray(bundle.snapshots)) {
    for (const snap of bundle.snapshots) {
      if (!snap || !snap.snapshotKey || !snap.character) continue;
      snapStore.put({ ...snap, uid: targetUid });
    }
  }

  const byId = new Map<number, StoredShowcaseCharacter>(existingChars.map((c) => [c.id, c]));
  let imported = 0;

  for (const rawChar of bundle.characters) {
    if (!rawChar || typeof rawChar.id !== "number" || !rawChar.name) continue;
    const existing = byId.get(rawChar.id);
    const incomingUpdatedAt = rawChar.updatedAt || bundle.exportedAt || new Date().toISOString();

    if (!existing) {
      const normalized: StoredShowcaseCharacter = {
        ...rawChar,
        uid: targetUid,
        storageKey: makeStorageKey(targetUid, rawChar.id),
        firstSeenAt: rawChar.firstSeenAt || incomingUpdatedAt,
        updatedAt: incomingUpdatedAt,
        lastSeenInEnkaAt: rawChar.lastSeenInEnkaAt || incomingUpdatedAt,
        inCurrentShowcase: false,
        showcaseSlotOrder: undefined,
        buildHash: rawChar.buildHash || computeCharacterBuildHash(rawChar),
      };
      charStore.put(normalized);
      byId.set(rawChar.id, normalized);
      imported += 1;
    } else if (incomingUpdatedAt.localeCompare(existing.updatedAt || "") > 0) {
      const merged: StoredShowcaseCharacter = {
        ...rawChar,
        uid: targetUid,
        storageKey: existing.storageKey,
        firstSeenAt: existing.firstSeenAt || rawChar.firstSeenAt || incomingUpdatedAt,
        updatedAt: incomingUpdatedAt,
        lastSeenInEnkaAt: existing.lastSeenInEnkaAt,
        inCurrentShowcase: existing.inCurrentShowcase,
        showcaseSlotOrder: existing.showcaseSlotOrder,
        buildHash: rawChar.buildHash || computeCharacterBuildHash(rawChar),
      };
      charStore.put(merged);
      byId.set(rawChar.id, merged);
      imported += 1;
    }
  }

  const finalProfile: StoredProfileRecord = existingProfile ?? {
    uid: targetUid,
    nickname: bundle.profile?.nickname,
    adventureRank: bundle.profile?.adventureRank,
    worldLevel: bundle.profile?.worldLevel,
    signature: bundle.profile?.signature,
    activeShowcaseIds: [],
    lastFetchedAt: bundle.profile?.lastFetchedAt || new Date().toISOString(),
  };

  if (!existingProfile) {
    profileStore.put(finalProfile);
  }

  await transactionDone(tx);
  const showcase = toPublicShowcase(targetUid, finalProfile, Array.from(byId.values()));
  return { showcase, imported };
}
