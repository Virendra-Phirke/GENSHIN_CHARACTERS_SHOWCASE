import type { BuildStat, ShowcaseArtifact, ShowcaseCharacter } from "@/lib/types";
import { analyzeArtifactSets } from "@/lib/artifact-sets";

type SubstatRollSpec = {
  max5Star: number;
  avg5Star: number;
  max4Star: number;
  useful: boolean;
  scaleFactor?: number; // Enka equipment substats are already % numbers (e.g. 10.5)
};

const SUBSTAT_SPECS: Record<string, SubstatRollSpec> = {
  "CRIT Rate": { max5Star: 3.89, avg5Star: 3.3, max4Star: 3.11, useful: true },
  "CRIT DMG": { max5Star: 7.77, avg5Star: 6.6, max4Star: 6.22, useful: true },
  "ATK%": { max5Star: 5.83, avg5Star: 4.96, max4Star: 4.66, useful: true },
  "HP%": { max5Star: 5.83, avg5Star: 4.96, max4Star: 4.66, useful: true },
  "DEF%": { max5Star: 7.29, avg5Star: 6.2, max4Star: 5.83, useful: true },
  "Energy Recharge": { max5Star: 6.48, avg5Star: 5.51, max4Star: 5.18, useful: true },
  "Elemental Mastery": { max5Star: 23.31, avg5Star: 19.81, max4Star: 18.65, useful: true },
  ATK: { max5Star: 19.45, avg5Star: 16.54, max4Star: 15.56, useful: false },
  HP: { max5Star: 298.75, avg5Star: 253.94, max4Star: 239.0, useful: false },
  DEF: { max5Star: 23.15, avg5Star: 19.68, max4Star: 18.52, useful: false },
};

export type SubstatRollDetail = {
  label: string;
  value: string;
  pips: number;
  quality: "Max Roll" | "High Roll" | "Mid Roll" | "Low Roll";
  rvPercent: number;
  useful: boolean;
};

export type ArtifactScoreSummary = {
  critValue: number;
  rvPercent: number;
  totalPips: number;
  usefulPips: number;
  efficiency: number;
  tierLabel: string;
  tierColor: string;
  tierBorder: string;
  tierBg: string;
  substatDetails: SubstatRollDetail[];
};

function parseSubstatNumeric(sub: BuildStat): number {
  if (typeof sub.rawValue === "number" && Number.isFinite(sub.rawValue)) {
    return sub.rawValue;
  }
  const parsed = parseFloat(sub.value.replace(/[%+,]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function scoreSubstatRoll(sub: BuildStat, rarity = 5): SubstatRollDetail {
  const val = parseSubstatNumeric(sub);
  const spec = SUBSTAT_SPECS[sub.label];
  if (!spec || val <= 0) {
    return {
      label: sub.label,
      value: sub.value,
      pips: 1,
      quality: "Mid Roll",
      rvPercent: 0,
      useful: false,
    };
  }

  const maxRoll = rarity < 5 ? spec.max4Star : spec.max5Star;
  const avgRoll = rarity < 5 ? spec.max4Star * 0.85 : spec.avg5Star;
  const maxPossibleRolls = rarity < 5 ? 4 : 6;
  const pips = Math.min(Math.max(Math.round(val / avgRoll), 1), maxPossibleRolls);
  const perRoll = val / pips;
  const ratio = perRoll / maxRoll;

  let quality: SubstatRollDetail["quality"] = "Mid Roll";
  if (ratio >= 0.94) quality = "Max Roll";
  else if (ratio >= 0.84) quality = "High Roll";
  else if (ratio < 0.74) quality = "Low Roll";

  const rvPercent = Math.round((val / maxRoll) * 100);

  return {
    label: sub.label,
    value: sub.value,
    pips,
    quality,
    rvPercent,
    useful: spec.useful,
  };
}

export function scoreArtifact(artifact: ShowcaseArtifact): ArtifactScoreSummary {
  const rarity = artifact.rarity ?? 5;
  const cv = artifact.critValue ?? 0;
  const substatDetails = artifact.substats.map((sub) => scoreSubstatRoll(sub, rarity));

  const rvPercent = substatDetails
    .filter((d) => d.useful)
    .reduce((sum, d) => sum + d.rvPercent, 0);

  const totalPips = substatDetails.reduce((sum, d) => sum + d.pips, 0);
  const usefulPips = substatDetails.filter((d) => d.useful).reduce((sum, d) => sum + d.pips, 0);
  const maxRollBudget = rarity < 5 ? 7 : 9;
  const efficiency = Math.min(Math.round((rvPercent / (maxRollBudget * 100)) * 100), 100);

  let tierLabel = "Solid Piece";
  let tierColor = "#78bce9";
  let tierBorder = "border-[#78bce9]/40";
  let tierBg = "bg-[#78bce9]/10";

  if (cv >= 42 || rvPercent >= 680) {
    tierLabel = "God Roll (Unicorn)";
    tierColor = "#ff7be5";
    tierBorder = "border-[#ff7be5]/60 shadow-[0_0_12px_rgba(255,123,229,0.35)]";
    tierBg = "bg-[#ff7be5]/15";
  } else if (cv >= 35 || rvPercent >= 560) {
    tierLabel = "Outstanding (S-Tier)";
    tierColor = "#f5d070";
    tierBorder = "border-[#f5d070]/60 shadow-[0_0_10px_rgba(245,208,112,0.3)]";
    tierBg = "bg-[#f5d070]/15";
  } else if (cv >= 28 || rvPercent >= 440) {
    tierLabel = "Great Roll (A-Tier)";
    tierColor = "#b99be9";
    tierBorder = "border-[#b99be9]/50 shadow-[0_0_8px_rgba(185,155,233,0.25)]";
    tierBg = "bg-[#b99be9]/12";
  }

  return {
    critValue: cv,
    rvPercent,
    totalPips,
    usefulPips,
    efficiency,
    tierLabel,
    tierColor,
    tierBorder,
    tierBg,
    substatDetails,
  };
}

export function getCharacterTotalRV(character: ShowcaseCharacter): number {
  return character.artifacts.reduce((sum, art) => sum + scoreArtifact(art).rvPercent, 0);
}

export type ArchiveOverviewSummary = {
  totalCharacters: number;
  liveCharacters: number;
  archivedCharacters: number;
  totalCrownedTalents: number;
  highestCvCharacter?: { name: string; value: number; id: number };
  highestRvCharacter?: { name: string; value: number; id: number };
  topArtifactSets: Array<{ setName: string; characterCount: number }>;
};

export function computeArchiveOverview(characters: ShowcaseCharacter[]): ArchiveOverviewSummary {
  let liveCharacters = 0;
  let totalCrownedTalents = 0;
  let highestCvCharacter: ArchiveOverviewSummary["highestCvCharacter"];
  let highestRvCharacter: ArchiveOverviewSummary["highestRvCharacter"];
  const setUsage = new Map<string, number>();

  for (const char of characters) {
    if (char.inCurrentShowcase !== false) liveCharacters += 1;

    for (const talent of char.talents ?? []) {
      if (talent.isCrowned || talent.level >= 10) totalCrownedTalents += 1;
    }

    const totalArtCv = char.artifacts.reduce((sum, a) => sum + (a.critValue ?? 0), 0);
    const cvScore = Number((char.critValue ?? totalArtCv).toFixed(1));
    if (cvScore > 0 && (!highestCvCharacter || cvScore > highestCvCharacter.value)) {
      highestCvCharacter = { name: char.name, value: cvScore, id: char.id };
    }

    const rvScore = getCharacterTotalRV(char);
    if (rvScore > 0 && (!highestRvCharacter || rvScore > highestRvCharacter.value)) {
      highestRvCharacter = { name: char.name, value: rvScore, id: char.id };
    }

    const setAnalysis = analyzeArtifactSets(char.artifacts);
    for (const s of setAnalysis.sets) {
      if (s.activeTier > 0) {
        setUsage.set(s.setName, (setUsage.get(s.setName) ?? 0) + 1);
      }
    }
  }

  const topArtifactSets = Array.from(setUsage.entries())
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)
    .map(([setName, characterCount]) => ({ setName, characterCount }));

  return {
    totalCharacters: characters.length,
    liveCharacters,
    archivedCharacters: Math.max(0, characters.length - liveCharacters),
    totalCrownedTalents,
    highestCvCharacter,
    highestRvCharacter,
    topArtifactSets,
  };
}
