import { NextRequest, NextResponse } from "next/server";
import type {
  CharacterLoreNotes,
  ConstellationLoreNote,
  WeaponPassiveLoreNote,
} from "@/lib/genshin-notes";

export const runtime = "nodejs";

type YattaConstellationItem = {
  id?: number;
  name?: string;
  description?: string;
};

type YattaAvatarResponse = {
  response?: number;
  data?: {
    constellation?: Record<string, YattaConstellationItem>;
  };
};

type YattaWeaponListResponse = {
  response?: number;
  data?: {
    items?: Record<string, { id?: number; name?: string }>;
  };
};

type YattaWeaponDetailResponse = {
  response?: number;
  data?: {
    name?: string;
    affix?: Record<
      string,
      {
        name?: string;
        upgrade?: Record<string, string>;
      }
    >;
  };
};

const LORE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_LORE_CACHE_ENTRIES = 300;

function setBoundedCache<K, V>(map: Map<K, V>, key: K, value: V) {
  if (map.size >= MAX_LORE_CACHE_ENTRIES && !map.has(key)) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

const avatarConstellationCache = new Map<
  number,
  { expiresAt: number; data: ConstellationLoreNote[] }
>();
const weaponLoreCache = new Map<
  number,
  { expiresAt: number; data: WeaponPassiveLoreNote | null }
>();

let weaponNameIndexPromise: Promise<Map<string, number>> | null = null;
let weaponNameIndexExpiresAt = 0;

function normalizeWeaponName(value: string): string {
  return value.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'");
}

async function getWeaponNameIndex(): Promise<Map<string, number>> {
  if (weaponNameIndexPromise && Date.now() < weaponNameIndexExpiresAt) {
    return weaponNameIndexPromise;
  }

  weaponNameIndexExpiresAt = Date.now() + LORE_TTL_MS;
  weaponNameIndexPromise = fetch("https://gi.yatta.top/api/v2/en/weapon", {
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(7000),
  })
    .then(async (res) => {
      if (!res.ok) throw new Error("Weapon index unavailable");
      const parsed = (await res.json()) as YattaWeaponListResponse;
      const map = new Map<string, number>();
      for (const [rawId, entry] of Object.entries(parsed.data?.items ?? {})) {
        const id = Number(entry.id ?? rawId);
        if (Number.isSafeInteger(id) && entry.name) {
          map.set(normalizeWeaponName(entry.name), id);
        }
      }
      return map;
    })
    .catch((err) => {
      weaponNameIndexPromise = null;
      weaponNameIndexExpiresAt = 0;
      throw err;
    });

  return weaponNameIndexPromise;
}

async function fetchAvatarConstellations(avatarId: number): Promise<ConstellationLoreNote[]> {
  const cached = avatarConstellationCache.get(avatarId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const res = await fetch(`https://gi.yatta.top/api/v2/en/avatar/${avatarId}`, {
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return [];

  const json = (await res.json()) as YattaAvatarResponse;
  const entries = Object.entries(json.data?.constellation ?? {})
    .sort(([a], [b]) => Number(a) - Number(b))
    .slice(0, 6)
    .map(([key, item], idx) => ({
      index: (Number.isFinite(Number(key)) ? Number(key) : idx) + 1,
      name: item.name || `Constellation ${idx + 1}`,
      description: item.description || "",
    }));

  setBoundedCache(avatarConstellationCache, avatarId, {
    expiresAt: Date.now() + LORE_TTL_MS,
    data: entries,
  });

  return entries;
}

async function fetchWeaponPassive(
  weaponId: number | undefined,
  weaponName: string | undefined,
): Promise<WeaponPassiveLoreNote | null> {
  let resolvedId = weaponId;
  if (!resolvedId && weaponName) {
    try {
      const index = await getWeaponNameIndex();
      resolvedId = index.get(normalizeWeaponName(weaponName));
    } catch {
      return null;
    }
  }

  if (!resolvedId) return null;

  const cached = weaponLoreCache.get(resolvedId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const res = await fetch(`https://gi.yatta.top/api/v2/en/weapon/${resolvedId}`, {
    next: { revalidate: 86400 },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) return null;

  const json = (await res.json()) as YattaWeaponDetailResponse;
  const firstAffix = Object.values(json.data?.affix ?? {})[0];
  if (!firstAffix?.name || !firstAffix.upgrade) {
    setBoundedCache(weaponLoreCache, resolvedId, { expiresAt: Date.now() + LORE_TTL_MS, data: null });
    return null;
  }

  const descriptions = ["0", "1", "2", "3", "4"]
    .map((rankKey) => firstAffix.upgrade?.[rankKey] ?? "")
    .filter(Boolean);

  const note: WeaponPassiveLoreNote = {
    name: json.data?.name || weaponName || "Weapon",
    passiveName: firstAffix.name,
    descriptions,
  };

  setBoundedCache(weaponLoreCache, resolvedId, {
    expiresAt: Date.now() + LORE_TTL_MS,
    data: note,
  });

  return note;
}

export async function GET(req: NextRequest) {
  const avatarIdRaw = req.nextUrl.searchParams.get("avatarId");
  const avatarId = Number(avatarIdRaw);
  if (
    !avatarIdRaw ||
    !/^\d{8}$/.test(avatarIdRaw) ||
    !Number.isSafeInteger(avatarId) ||
    avatarId < 10000000 ||
    avatarId > 19999999
  ) {
    return NextResponse.json({ error: "Invalid avatarId" }, { status: 400 });
  }

  const weaponIdRaw = req.nextUrl.searchParams.get("weaponId");
  const parsedWeaponId = weaponIdRaw ? Number(weaponIdRaw) : NaN;
  const weaponId =
    weaponIdRaw &&
    /^\d{4,7}$/.test(weaponIdRaw) &&
    Number.isSafeInteger(parsedWeaponId) &&
    parsedWeaponId >= 10000 &&
    parsedWeaponId <= 999999
      ? parsedWeaponId
      : undefined;
  const weaponNameRaw =
    req.nextUrl.searchParams
      .get("weaponName")
      ?.replace(/[\u0000-\u001F\u007F]/g, "")
      .trim()
      .slice(0, 120) || undefined;

  const [constellations, weapon] = await Promise.all([
    fetchAvatarConstellations(avatarId).catch(() => [] as ConstellationLoreNote[]),
    fetchWeaponPassive(weaponId, weaponNameRaw).catch(() => null),
  ]);

  const payload: CharacterLoreNotes = {
    avatarId,
    constellations,
    weapon,
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=86400, max-age=3600, stale-while-revalidate=604800",
    },
  });
}
