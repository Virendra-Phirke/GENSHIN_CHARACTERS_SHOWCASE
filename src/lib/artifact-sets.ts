import type { ShowcaseArtifact } from "@/lib/types";

export type ArtifactSetBonusMeta = {
  twoPiece: string;
  fourPiece: string;
};

const SET_BONUS_DESCRIPTIONS: Record<string, ArtifactSetBonusMeta> = {
  "Obsidian Codex": {
    twoPiece: "While on-field in Nightsoul's Blessing, DMG dealt +15%.",
    fourPiece: "After consuming 1 Nightsoul point on-field, CRIT Rate +40% for 6s.",
  },
  "Scroll of the Hero of Cinder City": {
    twoPiece: "Triggers Nightsoul Burst to regenerate 6 Elemental Energy.",
    fourPiece: "Triggering Elemental Reactions grants +12% (+28% in Nightsoul) Elemental DMG Bonus.",
  },
  "Finale of the Deep Galleries": {
    twoPiece: "Cryo DMG Bonus +15%.",
    fourPiece: "At 0 Energy, Normal Attack & Burst DMG +60% (conditional switch).",
  },
  "Long Night's Oath": {
    twoPiece: "Plunging Attack DMG +25%.",
    fourPiece: "Gain stacks on Plunging/Charged/Skill hits for up to +100% Plunging DMG.",
  },
  "Marechaussee Hunter": {
    twoPiece: "Normal and Charged Attack DMG +15%.",
    fourPiece: "When HP increases or decreases, CRIT Rate +12% for 5s (max 3 stacks).",
  },
  "Golden Troupe": {
    twoPiece: "Elemental Skill DMG +20%.",
    fourPiece: "Elemental Skill DMG +25%, plus +25% while off-field.",
  },
  "Fragment of Harmonic Whimsy": {
    twoPiece: "ATK +18%.",
    fourPiece: "When Bond of Life changes, DMG +18% for 6s (max 3 stacks).",
  },
  "Unfinished Reverie": {
    twoPiece: "ATK +18%.",
    fourPiece: "Out of combat or near Burning targets, DMG +50%.",
  },
  "Emblem of Severed Fate": {
    twoPiece: "Energy Recharge +20%.",
    fourPiece: "Increases Elemental Burst DMG by 25% of Energy Recharge (max 75%).",
  },
  "Deepwood Memories": {
    twoPiece: "Dendro DMG Bonus +15%.",
    fourPiece: "Skill or Burst hits decrease target Dendro RES by 30% for 8s.",
  },
  "Gilded Dreams": {
    twoPiece: "Elemental Mastery +80.",
    fourPiece: "Triggering reactions grants +14% ATK (same element) or +50 EM (different) per ally.",
  },
  "Tenacity of the Millelith": {
    twoPiece: "HP +20%.",
    fourPiece: "Skill hits grant party +20% ATK and +30% Shield Strength for 3s.",
  },
  "Noblesse Oblige": {
    twoPiece: "Elemental Burst DMG +20%.",
    fourPiece: "Using an Elemental Burst increases all party ATK by 20% for 12s.",
  },
  "Viridescent Venerer": {
    twoPiece: "Anemo DMG Bonus +15%.",
    fourPiece: "Swirl DMG +60%; decreases opponent Elemental RES to Swirled element by 40%.",
  },
  "Crimson Witch of Flames": {
    twoPiece: "Pyro DMG Bonus +15%.",
    fourPiece: "Overloaded/Burning/Burgeon DMG +40%, Vaporize/Melt +15%; Skill stacks 2pc.",
  },
  "Blizzard Strayer": {
    twoPiece: "Cryo DMG Bonus +15%.",
    fourPiece: "CRIT Rate +20% vs Cryo-affected enemies (+20% extra if Frozen).",
  },
  "Heart of Depth": {
    twoPiece: "Hydro DMG Bonus +15%.",
    fourPiece: "After Skill, Normal & Charged Attack DMG +30% for 15s.",
  },
  "Nymph's Dream": {
    twoPiece: "Hydro DMG Bonus +15%.",
    fourPiece: "Stacks from Normal/Charged/Plunge/Skill/Burst grant up to +25% ATK & +15% Hydro DMG.",
  },
  "Shimenawa's Reminiscence": {
    twoPiece: "ATK +18%.",
    fourPiece: "Casting Skill consumes 15 Energy to boost Normal/Charged/Plunge DMG by 50%.",
  },
  "Gladiator's Finale": {
    twoPiece: "ATK +18%.",
    fourPiece: "If Sword/Claymore/Polearm user, Normal Attack DMG +35%.",
  },
  "Wanderer's Troupe": {
    twoPiece: "Elemental Mastery +80.",
    fourPiece: "Charged Attack DMG +35% for Catalyst and Bow users.",
  },
  "Husk of Opulent Dreams": {
    twoPiece: "DEF +30%.",
    fourPiece: "Curiosity stacks grant up to +24% DEF & +24% Geo DMG Bonus.",
  },
  "Nighttime Whispers in the Echoing Woods": {
    twoPiece: "ATK +18%.",
    fourPiece: "After Skill (+20% Geo DMG), Crystallize shields boost it by another 150%.",
  },
  "Desert Pavilion Chronicle": {
    twoPiece: "Anemo DMG Bonus +15%.",
    fourPiece: "Charged Attack hits boost Normal Attack SPD +10% and Normal/Charged/Plunge DMG +40%.",
  },
  "Vourukasha's Glow": {
    twoPiece: "HP +20%.",
    fourPiece: "Skill/Burst DMG +10%, boosted by +80% per stack after taking DMG.",
  },
  "Song of Days Past": {
    twoPiece: "Healing Bonus +15%.",
    fourPiece: "Records healing over 6s to add flat DMG bonus on active character hits.",
  },
  "Flower of Paradise Lost": {
    twoPiece: "Elemental Mastery +80.",
    fourPiece: "Bloom/Hyperbloom/Burgeon DMG +40%, stacking +25% per reaction trigger.",
  },
};

export type ActiveSetEntry = {
  setName: string;
  count: number;
  activeTier: 4 | 2 | 0;
  bonusText?: string;
  twoPieceText?: string;
  fourPieceText?: string;
};

export type ArtifactSetAnalysis = {
  sets: ActiveSetEntry[];
  headline: string;
  flexArtifactKeys: Set<string>;
};

export function getArtifactKey(artifact: ShowcaseArtifact, index: number): string {
  return `${artifact.slotKey || artifact.slot}-${index}`;
}

export function analyzeArtifactSets(artifacts: ShowcaseArtifact[]): ArtifactSetAnalysis {
  const counts = new Map<string, number>();
  for (const art of artifacts) {
    if (!art.setName) continue;
    counts.set(art.setName, (counts.get(art.setName) ?? 0) + 1);
  }

  const sets: ActiveSetEntry[] = Array.from(counts.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([setName, count]) => {
      const activeTier: 4 | 2 | 0 = count >= 4 ? 4 : count >= 2 ? 2 : 0;
      const meta = SET_BONUS_DESCRIPTIONS[setName];
      const bonusText =
        activeTier === 4 ? meta?.fourPiece : activeTier === 2 ? meta?.twoPiece : undefined;
      return {
        setName,
        count,
        activeTier,
        bonusText,
        twoPieceText: meta?.twoPiece,
        fourPieceText: meta?.fourPiece,
      };
    });

  const activeOnly = sets.filter((s) => s.activeTier > 0);
  const headline = activeOnly.length
    ? activeOnly.map((s) => `${s.activeTier}pc ${s.setName}`).join(" + ")
    : sets.length
      ? sets.map((s) => `${s.count}pc ${s.setName}`).join(" · ")
      : "No Active Set Bonus";

  // Identify "Flex / Off-piece" slots (pieces with count === 1 when an active set bonus exists)
  const flexArtifactKeys = new Set<string>();
  if (activeOnly.length > 0) {
    artifacts.forEach((art, idx) => {
      const count = art.setName ? (counts.get(art.setName) ?? 0) : 0;
      if (count <= 1) {
        flexArtifactKeys.add(getArtifactKey(art, idx));
      }
    });
  }

  return { sets, headline, flexArtifactKeys };
}
