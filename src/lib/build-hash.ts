import type { ShowcaseCharacter } from "@/lib/types";

/** Orders live showcase slots first, then archived builds by most recent update. */
export function sortShowcaseCharacters<
  T extends {
    id: number;
    inCurrentShowcase?: boolean;
    showcaseSlotOrder?: number | null;
    updatedAt?: string;
  },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aLive = Boolean(a.inCurrentShowcase);
    const bLive = Boolean(b.inCurrentShowcase);
    if (aLive !== bLive) return aLive ? -1 : 1;

    if (aLive && bLive) {
      const slotA = a.showcaseSlotOrder ?? Number.MAX_SAFE_INTEGER;
      const slotB = b.showcaseSlotOrder ?? Number.MAX_SAFE_INTEGER;
      if (slotA !== slotB) return slotA - slotB;
    }

    const timeCmp = (b.updatedAt || "").localeCompare(a.updatedAt || "");
    if (timeCmp !== 0) return timeCmp;
    return a.id - b.id;
  });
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

/**
 * Preserves valid localized strings & assets from an existing archived character
 * when an Enka fetch came back with incomplete GitHub metadata.
 */
export function sanitizeCharacterPreservingExisting(
  incoming: ShowcaseCharacter,
  existing: ShowcaseCharacter | undefined,
  metadataComplete: boolean,
): ShowcaseCharacter {
  if (!existing || metadataComplete) {
    return incoming;
  }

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
    const oldArt =
      existing.artifacts.find((prev) =>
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
    iconUrl: incoming.iconUrl || existing.iconUrl,
    iconFallback: incoming.iconFallback || existing.iconFallback,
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
