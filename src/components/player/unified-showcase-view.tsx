"use client";

import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import {
  Camera,
  Crown,
  Download,
  Flame,
  History,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Swords,
  Upload,
  Zap,
} from "lucide-react";
import type { PlayerShowcase, ShowcaseCharacter } from "@/lib/types";
import { SHOWCASE_UID } from "@/lib/constants";
import { exportArchiveJson, importArchiveJson } from "@/lib/showcase-db";
import { loadShowcaseWithArchive } from "@/lib/showcase-sync";
import { useFxMode } from "@/lib/fx-mode";
import { analyzeArtifactSets, getArtifactKey } from "@/lib/artifact-sets";
import { computeArchiveOverview, getCharacterTotalRV, scoreSubstatRoll } from "@/lib/artifact-scoring";
import CelestialBackground from "@/components/ui/celestial-background";
import GenshinLoader from "@/components/ui/genshin-loader";
import RotatingCharacterCarousel from "@/components/ui/rotating-character-carousel";
import TiltCard from "@/components/ui/tilt-card";
import CritRatioGauge from "@/components/ui/crit-ratio-gauge";
import StatRadarChart from "@/components/ui/stat-radar-chart";
import ConstellationStarMap from "@/components/ui/constellation-star-map";
import ArtifactRollInspector from "@/components/ui/artifact-roll-inspector";
import ParallaxHeroArt from "@/components/ui/parallax-hero-art";
import dynamic from "next/dynamic";
import Dock from "@/components/Dock";
import TechText from "@/components/TechText";
import { NumberTicker, SmartNumberTicker } from "@/components/ui/number-ticker";

const ShareBuildCardModal = dynamic(
  () => import("@/components/ui/share-build-card-modal"),
  { ssr: false }
);

const BuildHistoryModal = dynamic(
  () => import("@/components/ui/build-history-modal"),
  { ssr: false }
);

const GlowCursor = dynamic(
  () => import("@/components/GlowCursor"),
  { ssr: false }
);

// ---------------------------------------------------------------------------
// FEATURE 5: Fluid Inertia Smooth Scroll with Dynamic Velocity Tilt (Zero React Re-renders)
// ---------------------------------------------------------------------------
function useScrollVelocityTilt(targetRef: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    let lastY = window.scrollY;
    let lastTime = performance.now();
    let currentTilt = 0;
    let targetTilt = 0;
    let animId = 0;

    const tick = () => {
      animId = 0;
      targetTilt *= 0.82;
      currentTilt += (targetTilt - currentTilt) * 0.35;

      const el = targetRef.current;
      if (el) {
        if (Math.abs(currentTilt) < 0.03 && Math.abs(targetTilt) < 0.03) {
          currentTilt = 0;
          targetTilt = 0;
          if (el.style.transform) {
            el.style.transform = "";
          }
          return;
        }
        el.style.transform = `translate3d(0, ${(currentTilt * 3.5).toFixed(2)}px, 0)`;
      }

      animId = requestAnimationFrame(tick);
    };

    const handleScroll = () => {
      const now = performance.now();
      const currentY = window.scrollY;
      const dt = Math.max(now - lastTime, 8);
      const dy = currentY - lastY;
      const v = (dy / dt) * 16;

      targetTilt = Math.min(Math.max(v * -0.14, -2.0), 2.0);
      lastY = currentY;
      lastTime = now;

      if (!animId) {
        animId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (animId) cancelAnimationFrame(animId);
    };
  }, [targetRef]);
}

// ---------------------------------------------------------------------------
// FEATURE 6: Scroll-Driven Stat Counter Animation (Magic UI NumberTicker)
// ---------------------------------------------------------------------------
function CountUpStat({
  value,
  className,
}: {
  value: string | number;
  className?: string;
  duration?: number;
}) {
  return <SmartNumberTicker value={value} className={className} />;
}

interface UnifiedShowcaseViewProps {
  initialCharacterId?: number;
}

const ELEMENT_DATA: Record<
  string,
  { accent: string; wash: string; glow: string; name: string }
> = {
  Cryo: { accent: "#9ed8e9", wash: "rgba(158,216,233,.12)", glow: "rgba(158,216,233,.38)", name: "Cryo" },
  Hydro: { accent: "#78bce9", wash: "rgba(120,188,233,.12)", glow: "rgba(120,188,233,.38)", name: "Hydro" },
  Pyro: { accent: "#ef866d", wash: "rgba(239,134,109,.12)", glow: "rgba(239,134,109,.38)", name: "Pyro" },
  Electro: { accent: "#b99be9", wash: "rgba(185,155,233,.12)", glow: "rgba(185,155,233,.38)", name: "Electro" },
  Anemo: { accent: "#82d0b4", wash: "rgba(130,208,180,.12)", glow: "rgba(130,208,180,.38)", name: "Anemo" },
  Geo: { accent: "#e5bc75", wash: "rgba(229,188,117,.12)", glow: "rgba(229,188,117,.38)", name: "Geo" },
  Dendro: { accent: "#a8c878", wash: "rgba(168,200,120,.12)", glow: "rgba(168,200,120,.38)", name: "Dendro" },
};

const CHARACTER_LORE_QUOTES: Record<number, string> = {
  10000114: "In the dark depths of the abyss, time is merely a ripple in the stillness.",
  10000052: "The world remains constant over the millennia, as does the eternal lightning.",
  10000089: "The stage is set, and the spotlight shines upon the grand theater of destiny.",
  10000087: "We shall be the impartial judges of tides and the arbiters of ancient memory.",
  10000106: "A flame that never dies burns brightest in the heart of courage and passion.",
  10000125: "Hark, the choir of the slumbering stars softly hums across the cosmos.",
  10000073: "Even the smallest seed holds the wisdom to become an ancient sanctuary tree.",
  10000091: "Behind every mystery lies an answer waiting for those who dare to seek it.",
  10000122: "Through sacred dunes and starlit sands, the golden legacy endures.",
  10000133: "Clockwork precision outlives the fleeting whims and passions of mortals.",
  10000150: "Grace in every step, absolute precision and resolve in every strike.",
  10000143: "The first thaw of spring begins with a single whisper of warmth.",
};

function EquipmentArtwork({
  src,
  fallbackSrc,
  alt,
  rarity = 5,
  kind,
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
  rarity?: number;
  kind: "weapon" | "artifact";
}) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const imageSrc = sourceIndex === 0 ? (src || fallbackSrc) : sourceIndex === 1 ? fallbackSrc : undefined;

  return (
    <div className={`equipment-artwork equipment-artwork-${kind} rarity-${Math.min(Math.max(rarity, 1), 5)}`}>
      {imageSrc ? (
        <Image
          src={imageSrc}
          alt={alt}
          fill
          unoptimized
          sizes={kind === "weapon" ? "200px" : "120px"}
          quality={85}
          className="equipment-artwork-image"
          onError={() => setSourceIndex((current) => (current === 0 && src && fallbackSrc ? 1 : 2))}
        />
      ) : (
        <span className="equipment-artwork-fallback" aria-hidden="true">
          {kind === "weapon" ? "⚔" : "✧"}
        </span>
      )}
      <span className="equipment-artwork-rarity" aria-label={`${rarity}-star rarity`}>
        {"★".repeat(Math.min(Math.max(rarity, 1), 5))}
      </span>
    </div>
  );
}

function TalentOrConstIcon({
  src,
  fallbackSrc,
  alt,
}: {
  src?: string;
  fallbackSrc?: string;
  alt: string;
}) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const currentSrc = sourceIndex === 0 ? (src || fallbackSrc) : sourceIndex === 1 ? fallbackSrc : undefined;

  if (!currentSrc) {
    return <span className="talent-icon-fallback">✧</span>;
  }

  return (
    <Image
      src={currentSrc}
      alt={alt}
      fill
      unoptimized
      sizes="56px"
      quality={85}
      className="talent-icon-img"
      onError={() => setSourceIndex((current) => (current === 0 && src && fallbackSrc ? 1 : 2))}
    />
  );
}

const DockAvatarIcon = React.memo(function DockAvatarIcon({
  character,
  accent,
}: {
  character: ShowcaseCharacter;
  accent: string;
}) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const primary =
    character.iconUrl ||
    (character.image?.includes("UI_Gacha_AvatarImg_")
      ? character.image.replace("UI_Gacha_AvatarImg_", "UI_AvatarIcon_")
      : character.image);
  const fallback =
    character.iconFallback ||
    (primary?.startsWith("http")
      ? `/api/proxy-image?url=${encodeURIComponent(
          primary
            .replace("static.nanoka.cc/assets/gi/", "enka.network/ui/")
            .replace(/\.webp$/i, ".png"),
        )}&w=80&q=75`
      : character.imageFallback);

  const src = sourceIndex === 0 ? (primary || fallback) : sourceIndex === 1 ? fallback : undefined;

  if (!src) {
    return (
      <span className="text-xs font-bold" style={{ color: accent }}>
        {character.name.slice(0, 1)}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={character.name}
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => {
        setSourceIndex((prev) => (prev === 0 && primary && fallback && fallback !== primary ? 1 : 2));
      }}
      className="h-full w-full object-cover select-none"
    />
  );
});

export default function UnifiedShowcaseView({
  initialCharacterId = 10000114,
}: UnifiedShowcaseViewProps) {
  const [profile, setProfile] = useState<PlayerShowcase | null>(null);
  const [activeCharacter, setActiveCharacter] = useState<ShowcaseCharacter | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [failedSplash, setFailedSplash] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isSyncing, setIsSyncing] = useState(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Creative UI State
  const buildDetailsGridRef = useRef<HTMLDivElement | null>(null);
  useScrollVelocityTilt(buildDetailsGridRef); // Feature 5 (ref-driven, zero re-renders)
  const [shareModalOpen, setShareModalOpen] = useState(false); // Feature 20
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [isResonanceActive, setIsResonanceActive] = useState(false); // Feature 15
  const [hoveredSetBonus, setHoveredSetBonus] = useState<string | null>(null); // Feature 10
  const { fxMode, cycleFxMode } = useFxMode();
  const preloadedSplashesRef = useRef<Set<string>>(new Set());

  // #1: Wish Summon Starburst Dissolve — character switch transition
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [prevElement, setPrevElement] = useState<string>("");
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const charactersList = profile?.characters;
  const activeCharacterId = activeCharacter?.id;
  const activeCharacterElement = activeCharacter?.element;

  // Character Dock items for React Bits Dock (macOS-style magnification dock on left)
  const dockItems = useMemo(() => {
    if (!charactersList) return [];
    return charactersList.map((char) => {
      const isActive = char.id === activeCharacterId;
      const accent = (char.element && ELEMENT_DATA[char.element]?.accent) || "#c8a96e";

      return {
        label: `${char.name} · Lv. ${char.level || 90}${char.inCurrentShowcase === false ? " · Archived" : ""}`,
        active: isActive,
        onClick: () => {
          if (char.id === activeCharacterId) return;
          setPrevElement(activeCharacterElement ?? "");
          setIsTransitioning(true);
          if (transitionTimer.current) clearTimeout(transitionTimer.current);
          transitionTimer.current = setTimeout(() => {
            setActiveCharacter(char);
            setFailedSplash(null);
            setIsTransitioning(false);
          }, 350);
        },
        icon: <DockAvatarIcon character={char} accent={accent} />,
      };
    });
  }, [charactersList, activeCharacterId, activeCharacterElement]);

  useEffect(() => {
    const controller = new AbortController();

    function pickCharacter(
      showcase: PlayerShowcase,
      currentId: number | undefined,
    ): ShowcaseCharacter | null {
      if (currentId != null) {
        const match = showcase.characters.find((c) => c.id === currentId);
        if (match) return match;
      }
      return (
        showcase.characters.find((c) => c.id === initialCharacterId) ||
        showcase.characters.find((c) => c.id === 10000114) ||
        showcase.characters[0] ||
        null
      );
    }

    async function loadShowcase() {
      setIsSyncing(true);
      try {
        const result = await loadShowcaseWithArchive(SHOWCASE_UID, {
          signal: controller.signal,
          onCachedData: (cached) => {
            setProfile(cached);
            setActiveCharacter((prev) => pickCharacter(cached, prev?.id));
            setError("");
            setLoading(false);
          },
        });

        setProfile(result.showcase);
        setActiveCharacter((prev) => pickCharacter(result.showcase, prev?.id));
        setError("");

        if (result.warning) {
          setSyncNotice(result.warning);
        } else if (result.added > 0 || result.updated > 0) {
          const parts: string[] = [];
          if (result.added > 0) parts.push(`+${result.added} archived`);
          if (result.updated > 0) parts.push(`${result.updated} updated`);
          setSyncNotice(`Enka synced · ${parts.join(", ")}`);
        } else {
          setSyncNotice(null);
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setProfile(null);
        setActiveCharacter(null);
        setError(err instanceof Error ? err.message : "Showcase connection failed.");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setIsSyncing(false);
        }
      }
    }

    void loadShowcase();
    return () => controller.abort();
  }, [initialCharacterId, attempt]);

  const handleManualSync = useCallback(() => {
    if (isSyncing) return;
    setIsSyncing(true);
    setAttempt((c) => c + 1);
  }, [isSyncing]);

  const handleExportArchive = useCallback(async () => {
    try {
      const json = await exportArchiveJson(SHOWCASE_UID);
      if (!json) {
        setSyncNotice("No archived characters available to export yet.");
        return;
      }
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `astra-showcase-${SHOWCASE_UID}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setSyncNotice("Exported character archive backup (.json).");
    } catch {
      setSyncNotice("Could not export archive backup.");
    }
  }, []);

  const handleImportArchive = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      try {
        const text = await file.text();
        const { showcase, imported } = await importArchiveJson(text, SHOWCASE_UID);
        setProfile(showcase);
        setActiveCharacter((prev) => {
          if (prev) {
            return showcase.characters.find((c) => c.id === prev.id) ?? showcase.characters[0] ?? null;
          }
          return showcase.characters[0] ?? null;
        });
        setError("");
        setSyncNotice(`Imported ${imported} character${imported === 1 ? "" : "s"} into archive.`);
      } catch (err) {
        setSyncNotice(err instanceof Error ? err.message : "Failed to import backup file.");
      }
    },
    [],
  );

  const elementTheme = useMemo(() => {
    return (
      ELEMENT_DATA[activeCharacter?.element || ""] ?? {
        accent: "#c8a96e",
        wash: "rgba(200,169,110,.12)",
        glow: "rgba(200,169,110,.35)",
        name: "Genshin",
      }
    );
  }, [activeCharacter?.element]);

  const activeArtifacts = activeCharacter?.artifacts;

  // Artifact set bonuses, descriptions, and off-piece (flex) detection
  const artifactSetAnalysis = useMemo(
    () => analyzeArtifactSets(activeArtifacts ?? []),
    [activeArtifacts],
  );

  const activeSetBonuses = artifactSetAnalysis.sets;

  const totalArtifactCV = useMemo(() => {
    if (!activeArtifacts) return "0.0";
    return activeArtifacts
      .reduce((sum, art) => sum + (art.critValue ?? 0), 0)
      .toFixed(1);
  }, [activeArtifacts]);

  const totalCharacterRV = useMemo(() => {
    return activeCharacter ? getCharacterTotalRV(activeCharacter) : 0;
  }, [activeCharacter]);

  const archiveOverview = useMemo(() => {
    return computeArchiveOverview(charactersList ?? []);
  }, [charactersList]);

  // Preload adjacent character splash images smoothly after switching
  useEffect(() => {
    if (!charactersList || charactersList.length < 2 || activeCharacterId == null) return;
    const idx = charactersList.findIndex((c) => c.id === activeCharacterId);
    if (idx < 0) return;

    const neighbors = [
      charactersList[(idx + 1) % charactersList.length],
      charactersList[(idx - 1 + charactersList.length) % charactersList.length],
    ];
    for (const neighbor of neighbors) {
      const url = neighbor?.image;
      if (!url || preloadedSplashesRef.current.has(url)) continue;
      preloadedSplashesRef.current.add(url);
      const img = new window.Image();
      img.decoding = "async";
      img.src = url;
    }
  }, [charactersList, activeCharacterId]);

  const selectCharacterById = useCallback(
    (charId: number) => {
      const target = charactersList?.find((c) => c.id === charId);
      if (!target || target.id === activeCharacterId) return;
      setPrevElement(activeCharacterElement ?? "");
      setIsTransitioning(true);
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
      transitionTimer.current = setTimeout(() => {
        setActiveCharacter(target);
        setFailedSplash(null);
        setIsTransitioning(false);
      }, 350);
    },
    [charactersList, activeCharacterId, activeCharacterElement],
  );

  // Aggregate substat roll distribution summary (all substats + RV-accurate pips)
  const buildRollSummary = useMemo(() => {
    if (!activeArtifacts) return [];
    const map: Record<string, { label: string; value: number; isPercent: boolean; pips: number }> = {};
    for (const art of activeArtifacts) {
      const rarity = art.rarity ?? 5;
      for (const sub of art.substats) {
        const isPercent = sub.value.includes("%");
        const num = parseFloat(sub.value.replace(/[%+,]/g, "")) || 0;
        const key = sub.label;
        if (!map[key]) {
          map[key] = { label: key, value: 0, isPercent, pips: 0 };
        }
        map[key].value += num;
        map[key].pips += scoreSubstatRoll(sub, rarity).pips;
      }
    }
    return Object.values(map);
  }, [activeArtifacts]);

  const critRateNumber = useMemo(() => {
    const stat = activeCharacter?.stats.find((s) => s.label === "CRIT Rate");
    if (!stat) return 5;
    return stat.rawValue ? stat.rawValue * 100 : parseFloat(stat.value);
  }, [activeCharacter?.stats]);

  const critDmgNumber = useMemo(() => {
    const stat = activeCharacter?.stats.find((s) => s.label === "CRIT DMG");
    if (!stat) return 50;
    return stat.rawValue ? stat.rawValue * 100 : parseFloat(stat.value);
  }, [activeCharacter?.stats]);

  // Feature 15: Elemental Infusion & Team Resonance Mode calculations
  const displayStats = useMemo(() => {
    if (!activeCharacter) return [];
    if (!isResonanceActive) return activeCharacter.stats;

    const element = activeCharacter.element;
    return activeCharacter.stats.map((s) => {
      if (element === "Pyro" && s.label === "ATK") {
        const current = s.rawValue ?? parseFloat(s.value.replace(/,/g, "")) ?? 2000;
        const boosted = Math.round(current * 1.25);
        return {
          ...s,
          value: boosted.toLocaleString(),
          detail: "+25% Pyro Resonance Active",
        };
      }
      if (element === "Cryo" && s.label === "CRIT Rate") {
        const current = (s.rawValue ? s.rawValue * 100 : parseFloat(s.value)) ?? 50;
        const boosted = (current + 15).toFixed(1);
        return {
          ...s,
          value: `${boosted}%`,
          detail: "+15% Cryo Resonance Active",
        };
      }
      if (element === "Hydro" && s.label === "HP") {
        const current = s.rawValue ?? parseFloat(s.value.replace(/,/g, "")) ?? 20000;
        const boosted = Math.round(current * 1.25);
        return {
          ...s,
          value: boosted.toLocaleString(),
          detail: "+25% Hydro Resonance Active",
        };
      }
      if (element === "Electro" && s.label === "Energy Recharge") {
        const current = (s.rawValue ? s.rawValue * 100 : parseFloat(s.value)) ?? 120;
        const boosted = (current + 20).toFixed(1);
        return {
          ...s,
          value: `${boosted}%`,
          detail: "+20% Electro Resonance Active",
        };
      }
      if (element === "Geo" && s.label === "DEF") {
        const current = s.rawValue ?? parseFloat(s.value.replace(/,/g, "")) ?? 900;
        const boosted = Math.round(current * 1.25);
        return {
          ...s,
          value: boosted.toLocaleString(),
          detail: "+25% Geo Resonance Active",
        };
      }
      if (element === "Dendro" && s.label === "Elemental Mastery") {
        const current = s.rawValue ?? parseFloat(s.value.replace(/,/g, "")) ?? 80;
        const boosted = Math.round(current + 80);
        return {
          ...s,
          value: boosted.toLocaleString(),
          detail: "+80 EM Dendro Resonance",
        };
      }
      return s;
    });
  }, [activeCharacter, isResonanceActive]);

  const splashSrc =
    failedSplash === activeCharacter?.imageFallback
      ? undefined
      : failedSplash === activeCharacter?.image
        ? activeCharacter?.imageFallback
        : activeCharacter?.image || activeCharacter?.imageFallback;

  const handleHeroImageError = useCallback(() => {
    setFailedSplash(splashSrc ?? null);
  }, [splashSrc]);

  const currentLoreQuote =
    activeCharacter && CHARACTER_LORE_QUOTES[activeCharacter.id]
      ? CHARACTER_LORE_QUOTES[activeCharacter.id]
      : "A journey written across the stars of Teyvat.";

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0b0f16] flex items-center justify-center p-4">
        <GenshinLoader uid={SHOWCASE_UID} />
      </main>
    );
  }

  if (error || !profile || !activeCharacter) {
    return (
      <main className="min-h-screen bg-[#0b0f16] flex items-center justify-center p-6 text-center">
        <div className="max-w-md p-8 rounded-lg border border-white/10 bg-[#121824]/90 backdrop-blur-md">
          <span className="text-[10px] font-bold tracking-[0.2em] text-[#e3a5a0] uppercase">
            SHOWCASE UNAVAILABLE
          </span>
          <h2 className="text-2xl font-semibold mt-3 mb-2 text-[#f3f5f9]">Could not open archive</h2>
          <p className="text-xs text-[#929baa] mb-6 leading-relaxed">
            {error || "No public character builds were detected for this profile."}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError("");
              setAttempt((c) => c + 1);
            }}
            className="primary-button inline-flex items-center gap-2"
          >
            Reconnect to Enka <RefreshCw size={14} />
          </button>
        </div>
      </main>
    );
  }

  return (
    <div
      className="unified-showcase-root min-h-screen relative bg-[#0a0e16] text-[#e6e8ed] overflow-x-hidden selection:bg-[#c8a96e]/30 selection:text-white"
      style={{
        ["--element-accent" as string]: elementTheme.accent,
        ["--element-wash" as string]: elementTheme.wash,
        ["--element-glow" as string]: elementTheme.glow,
      }}
    >
      {/* Dynamic Celestial Stardust Canvas (controlled by FX Mode) */}
      <CelestialBackground
        elementAccent={elementTheme.accent}
        element={activeCharacter.element}
        enabled={fxMode !== "off"}
        densityScale={fxMode === "lite" ? 0.55 : 1}
      />

      {/* #2: Liquid Elemental Ink Morph — GPU-friendly gradient aurora (no heavy fixed blur shader) */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[520px] opacity-22"
        style={{
          background: `radial-gradient(ellipse 75% 85% at 50% 0%, ${elementTheme.accent}66 0%, ${elementTheme.glow} 38%, transparent 72%)`,
          transform: "translateZ(0)",
          contain: "strict",
        }}
      />
      {/* Ink turbulence layer */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[460px] opacity-12"
        style={{
          background: `radial-gradient(ellipse 45% 70% at 30% 0%, ${elementTheme.accent}55, transparent 68%), radial-gradient(ellipse 45% 70% at 70% 0%, ${elementTheme.glow}, transparent 68%)`,
          transform: "translateZ(0)",
          willChange: "transform, opacity",
          contain: "strict",
          animation: "auroraWave 8s ease-in-out infinite alternate",
        }}
      />

      {/* Showcase Top Bar */}
      <header className="profile-topbar relative z-20 max-w-[1440px] mx-auto px-4 sm:px-8 h-20 flex items-center justify-between border-b border-white/10">
        <Link href="/" className="brand flex items-center gap-3" aria-label="Astra Home">
          <div className="brand-mark w-6 h-6 border border-[#c8a96e] rotate-45 grid place-items-center">
            <span className="w-2 h-2 bg-[#c8a96e]" />
          </div>
          <span className="brand-name tracking-[0.25em] text-sm font-bold">
            ASTRA<span className="text-[#c8a96e]">.</span>
          </span>
        </Link>

        {/* Traveler Summary Chips, Archive Sync & Share Action */}
        <div className="flex items-center gap-2 sm:gap-3 text-xs">
          <span className="hidden md:inline text-[#8894a4] tracking-wider text-[10px]">
            TRAVELER: <strong className="text-[#f1f3f7]">{profile.nickname || "Traveler"}</strong>
          </span>
          <span className="hidden md:inline w-1 h-1 rounded-full bg-white/20" />
          <span className="hidden sm:inline text-[#8894a4] tracking-wider text-[10px]">
            UID: <strong className="text-[#d8dde6] font-mono">{profile.uid}</strong>
          </span>
          <span className="hidden sm:inline w-1 h-1 rounded-full bg-white/20" />
          <span className="px-2.5 py-0.5 rounded-full border border-[#c8a96e]/30 bg-[#c8a96e]/10 text-[#f2e2be] text-[10px] font-bold">
            AR <NumberTicker value={profile.adventureRank ?? 60} /> · WL <NumberTicker value={profile.worldLevel ?? 9} />
          </span>

          {syncNotice && (
            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-white/10 bg-white/[0.04] text-[#c8d0de] text-[10px] max-w-[260px] truncate"
              title={syncNotice}
            >
              {syncNotice}
            </span>
          )}

          <button
            type="button"
            onClick={handleManualSync}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-medium text-[#d8dde6] transition-colors cursor-pointer disabled:opacity-60"
            title="Sync latest characters from Enka.Network into IndexedDB archive"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#c8a96e] ${isSyncing ? "animate-spin" : ""}`} />
            <span className="hidden md:inline">{isSyncing ? "Syncing" : "Sync"}</span>
          </button>

          <button
            type="button"
            onClick={handleExportArchive}
            className="hidden sm:flex items-center justify-center p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[#b0b7c6] hover:text-white transition-colors cursor-pointer"
            title="Export IndexedDB character archive (.json)"
            aria-label="Export character archive backup"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="hidden sm:flex items-center justify-center p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[#b0b7c6] hover:text-white transition-colors cursor-pointer"
            title="Import character archive backup (.json)"
            aria-label="Import character archive backup"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportArchive}
            className="hidden"
          />

          <button
            type="button"
            onClick={cycleFxMode}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[10px] font-mono uppercase tracking-wider text-[#c8d0de] transition-colors cursor-pointer"
            title="Cycle visual effects mode (Full / Lite / Off)"
          >
            FX: {fxMode}
          </button>

          <button
            type="button"
            onClick={() => setHistoryModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] font-medium text-[#d8dde6] transition-colors cursor-pointer"
            title="View IndexedDB build history snapshots & stat diff"
          >
            <History className="w-3.5 h-3.5 text-[#c8a96e]" />
            <span className="hidden lg:inline">History</span>
          </button>

          {/* Feature 5: 4K Showcase Card Studio Modal Trigger */}
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#c8a96e]/20 to-amber-500/10 hover:from-[#c8a96e]/30 hover:to-amber-500/20 border border-[#c8a96e]/40 text-xs font-semibold text-[#f2e2be] transition-all duration-200 shadow-[0_0_15px_rgba(200,169,110,0.15)] hover:shadow-[0_0_20px_rgba(200,169,110,0.35)] cursor-pointer"
            title="Open 4K Showcase Card Studio"
          >
            <Camera className="w-3.5 h-3.5 text-[#c8a96e]" />
            <span className="hidden sm:inline text-[11px] font-mono tracking-wider">4K STUDIO</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-8 pt-4 pb-24">
        {/* =========================================================================
            SECTION 1: 3D ROTATING CHARACTER CAROUSEL (Centerpiece Animation)
           ========================================================================= */}
        <section id="section-roster" aria-label="Showcase Roster Selection">
          <RotatingCharacterCarousel
            characters={profile.characters}
            activeCharacterId={activeCharacter.id}
            onSelectCharacter={(char) => {
              if (char.id === activeCharacter?.id) return;
              // #1: Starburst dissolve transition
              setPrevElement(activeCharacter?.element ?? "");
              setIsTransitioning(true);
              if (transitionTimer.current) clearTimeout(transitionTimer.current);
              transitionTimer.current = setTimeout(() => {
                setActiveCharacter(char);
                setFailedSplash(null);
                setIsTransitioning(false);
              }, 350);
            }}
          />
        </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* =========================================================================
            SECTION 2: FEATURED CHARACTER DOSSIER (Pure Borderless Splash Art + Bento)
           ========================================================================= */}
        {/* #1: Starburst Dissolve Overlay */}
        {isTransitioning && (
          <div
            className="pointer-events-none fixed inset-0 z-[300] flex items-center justify-center"
            aria-hidden="true"
          >
            {/* Radial starburst */}
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 50%, ${ELEMENT_DATA[prevElement]?.accent ?? "#c8a96e"
                  }33, transparent 60%)`,
                animation: "starburstOut 350ms ease-out forwards",
              }}
            />
            {/* Comet streak */}
            <div
              className="absolute w-[200vw] h-[1px] origin-center"
              style={{
                background: `linear-gradient(90deg, transparent, ${ELEMENT_DATA[prevElement]?.accent ?? "#c8a96e"
                  }cc, transparent)`,
                transform: "rotate(-25deg)",
                animation: "cometStreak 350ms ease-out forwards",
              }}
            />
          </div>
        )}

        <div
          key={activeCharacter.id}
          id="section-dossier"
          className="dossier-animate-entry mt-6"
          style={{
            opacity: isTransitioning ? 0 : 1,
            transform: isTransitioning ? "scale(0.985) translateZ(0)" : "scale(1) translateZ(0)",
            willChange: isTransitioning ? "opacity, transform" : "auto",
            transition: isTransitioning
              ? "none"
              : "opacity 360ms cubic-bezier(0.22, 1, 0.36, 1), transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        >
          {/* Hero Banner: Borderless Centered Splash Art + Metadata */}
          <section className="character-build-hero">
            {/* Feature 1, 2, 3: Mouse-Driven 3D Parallax, Disintegration Burst, Fullscreen Spotlight */}
            <ParallaxHeroArt
              character={activeCharacter}
              splashSrc={splashSrc || ""}
              elementAccent={elementTheme.accent}
              elementGlow={elementTheme.glow}
              loreQuote={currentLoreQuote}
              onImageError={handleHeroImageError}
            />

            {/* Right: Identity, Constellations, Lore, and Quick Summary Bento */}
            <div className="character-build-intro">
              {/* #4: Archon Burst Glyph Shimmer — SVG glyph expands on character entry */}
              <div className="relative">
                <div
                  key={`glyph-${activeCharacter.id}`}
                  className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
                  aria-hidden="true"
                  style={{ zIndex: 0 }}
                >
                  <svg width="0" height="0" className="absolute">
                    <defs>
                      <radialGradient id="glyphGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor={elementTheme.accent} stopOpacity="0.6" />
                        <stop offset="100%" stopColor={elementTheme.accent} stopOpacity="0" />
                      </radialGradient>
                    </defs>
                  </svg>
                  <div
                    className="absolute w-32 h-32 rounded-full border"
                    style={{
                      borderColor: elementTheme.accent + "66",
                      background: `radial-gradient(circle, ${elementTheme.accent}22, transparent 70%)`,
                      animation: "glyphExpand 800ms cubic-bezier(0.25,0,0,1) forwards",
                    }}
                  />
                </div>
                <div className="relative z-10">
                  <div className="eyebrow flex items-center gap-2 text-[9px] font-bold tracking-[0.22em] text-[#c8a96e]" style={{ animation: "fadeSlideUp 500ms 0ms both" }}>
                    <span className="eyebrow-line w-6 h-[1px] bg-[#c8a96e]" />
                    {activeCharacter.inCurrentShowcase === false
                      ? `CHARACTER DOSSIER · ARCHIVED BUILD${activeCharacter.updatedAt ? ` (${activeCharacter.updatedAt.slice(0, 10)})` : ""}`
                      : "CHARACTER DOSSIER · LIVE IN-GAME BUILD"}
                  </div>

                  <div className="character-title-row flex items-center justify-between gap-4">
                    <div className="h-[60px] sm:h-[76px] w-[320px] sm:w-[480px] max-w-full flex items-center">
                      <TechText
                        key={`tech-title-${activeCharacter.id}`}
                        text={activeCharacter.name}
                        fontSize={52}
                        fontWeight={800}
                        color="#f3f5f9"
                        accentColor={elementTheme.accent}
                        align="left"
                        lineStyle="dashed"
                        strokeWidth={1.5}
                        sweep={true}
                        clickKick={true}
                        intro="sweep"
                        introDuration={1.1}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="character-rarity" aria-label={`${activeCharacter.rarity ?? 5} stars`}>
                      {"★".repeat(activeCharacter.rarity ?? 5)}
                    </div>
                  </div>

                  {/* Character Lore Quote */}
                  <p className="character-lore-quote text-xs text-[#9aa7b9] italic my-3 pl-3 border-l border-[#c8a96e]/60 font-serif leading-relaxed" style={{ animation: "fadeSlideUp 500ms 160ms both" }}>
                    &ldquo;{currentLoreQuote}&rdquo;
                  </p>
                </div>{/* close z-10 */}
              </div>{/* close relative glyph wrapper */}

              {/* Identity Chips */}
              <div className="character-identity-chips">
                <span
                  className="element-chip !py-1 !px-2 flex items-center justify-center transition-all hover:scale-105"
                  title={`${activeCharacter.element || "Adventurer"} Element`}
                  style={{
                    borderColor: elementTheme.accent,
                    backgroundColor: elementTheme.wash,
                    boxShadow: `0 0 12px ${elementTheme.accent}35`,
                  }}
                >
                  {activeCharacter.element ? (
                    <Image
                      src={`/images/elements/${activeCharacter.element.toLowerCase()}.webp`}
                      alt={activeCharacter.element}
                      width={22}
                      height={22}
                      unoptimized
                      className="w-5 h-5 object-contain drop-shadow"
                    />
                  ) : (
                    <span style={{ color: elementTheme.accent }}>✦</span>
                  )}
                </span>
                <span className="level-chip">
                  LEVEL <NumberTicker value={activeCharacter.level ?? 90} /> / 90
                </span>
                <span className="friendship-chip">
                  {activeCharacter.friendship != null
                    ? `FRIENDSHIP ${activeCharacter.friendship}`
                    : "PUBLIC SHOWCASE"}
                </span>
              </div>

              {/* Constellation Progress Track */}
              <div className="constellation-track">
                <div className="constellation-track-info">
                  <span className="constellation-label">CONSTELLATION</span>
                  <strong style={{ color: elementTheme.accent }}>
                    C<NumberTicker value={activeCharacter.constellation ?? 0} />
                  </strong>
                </div>
                <div className="constellation-dots">
                  {Array.from({ length: 6 }, (_, index) => {
                    const isUnlocked = index < (activeCharacter.constellation ?? 0);
                    return (
                      <span
                        key={index}
                        className={`constellation-dot ${isUnlocked ? "is-unlocked" : ""}`}
                        style={
                          isUnlocked
                            ? {
                              borderColor: elementTheme.accent,
                              backgroundColor: elementTheme.wash,
                            }
                            : {}
                        }
                        title={`Constellation ${index + 1}: ${isUnlocked ? "Unlocked" : "Locked"}`}
                      >
                        <i style={isUnlocked ? { backgroundColor: elementTheme.accent } : {}} />
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Summary Bento Cards with #8 Proximity Gravity Tilt */}
              <div className="character-build-quickstats">
                <TiltCard maxTilt={5} attractRadius={120} className="quickstat-card rounded-xl">
                  <span>EQUIPPED WEAPON</span>
                  <strong>{activeCharacter.weapon?.name || "Not equipped"}</strong>
                  <small>
                    {activeCharacter.weapon?.level ? (
                      <>
                        Lv. <NumberTicker value={activeCharacter.weapon.level} /> · Refinement R<NumberTicker value={activeCharacter.weapon.refinement ?? 1} />
                      </>
                    ) : (
                      "Weapon details"
                    )}
                  </small>
                </TiltCard>

                <TiltCard maxTilt={5} attractRadius={120} className="quickstat-card rounded-xl">
                  <span>COMBAT CRIT VALUE</span>
                  <strong className="cv-highlight">
                    {activeCharacter.critValue != null ? (
                      <>
                        <NumberTicker value={activeCharacter.critValue} decimalPlaces={1} /> CV
                      </>
                    ) : (
                      "—"
                    )}
                  </strong>
                  <small>
                    <CountUpStat value={activeCharacter.stats.find((s) => s.label === "CRIT Rate")?.value ?? "—"} /> CR /{" "}
                    <CountUpStat value={activeCharacter.stats.find((s) => s.label === "CRIT DMG")?.value ?? "—"} /> CD
                  </small>
                </TiltCard>

                <TiltCard maxTilt={5} attractRadius={120} className="quickstat-card rounded-xl">
                  <span>ARTIFACT LOADOUT</span>
                  <strong>
                    <NumberTicker value={activeCharacter.artifacts.length} /> / 5 Equipped
                  </strong>
                  <small className="truncate" title={artifactSetAnalysis.headline}>
                    {artifactSetAnalysis.headline}
                  </small>
                </TiltCard>
              </div>
            </div>
          </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

          {/* =========================================================================
              SECTION 3: BENTO DETAILS GRID (Combat Stats, Radar, Weapon, Artifacts, Talents)
             ========================================================================= */}
          <section className="character-build-content mt-12">
            <div className="build-section-heading">
              <div>
                <span className="eyebrow flex items-center gap-2 text-[9px] font-bold tracking-[0.2em] text-[#c8a96e]">
                  <span className="eyebrow-line w-5 h-[1px] bg-[#c8a96e]" />
                  TECHNICAL DOSSIER
                </span>
                <h2>Build & Combat Breakdown</h2>
              </div>
            </div>

            {/* Feature 5: Fluid Inertia Scroll with Dynamic Velocity Tilt */}
            <div
              ref={buildDetailsGridRef}
              className="build-details-grid"
            >
              {/* 1. Combat Attributes & Stat Radar Panel */}
              <section id="section-combat" className="build-panel combat-panel">
                <div className="panel-header">
                  <span className="build-panel-label">
                    <Zap size={13} /> COMBAT ATTRIBUTES
                  </span>

                  {/* Feature 15: Elemental Infusion Mode Switcher (Solo Base vs Team Resonance) */}
                  <div className="flex items-center gap-2">
                    <div className="flex items-center p-0.5 rounded-lg bg-black/40 border border-white/10 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setIsResonanceActive(false)}
                        className={`px-2 py-0.5 rounded-md font-medium transition-all ${!isResonanceActive
                          ? "bg-white/15 text-white shadow-sm"
                          : "text-[#828e9f] hover:text-white"
                          }`}
                      >
                        Base / Solo
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsResonanceActive(true)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-md font-bold transition-all ${isResonanceActive
                          ? "bg-gradient-to-r from-[#d4af37] to-[#e6ca65] text-[#0d1017] shadow-[0_0_10px_rgba(212,175,55,0.4)]"
                          : "text-[#828e9f] hover:text-[#c8a96e]"
                          }`}
                      >
                        <Flame className="w-2.5 h-2.5" />
                        <span>Resonance</span>
                      </button>
                    </div>
                    <span className="panel-badge hidden sm:inline">
                      {isResonanceActive ? "BUFFED" : "LIVE"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                  {/* Left Column: Attribute Numbers with Feature 6: CountUp Animation */}
                  <div className="build-stat-grid !grid-cols-1">
                    {displayStats.length ? (
                      displayStats.map((stat) => (
                        <div className="build-stat" key={stat.label}>
                          <div className="stat-label-wrap">
                            <span className="stat-name">{stat.label}</span>
                            {stat.detail && (
                              <small className="build-stat-detail text-[#e5be78] font-semibold">
                                {stat.detail}
                              </small>
                            )}
                          </div>
                          {/* Feature 6: Scroll-Driven Stat Counter Animation (CountUp) */}
                          <strong className="stat-value">
                            <CountUpStat value={stat.value} />
                          </strong>
                        </div>
                      ))
                    ) : (
                      <p className="build-empty">Combat attributes are not available.</p>
                    )}
                  </div>

                  {/* Right Column: Feature 13: Hexagon Stat Radar Chart with Mouse Repulsion & Tooltips */}
                  <div className="flex justify-center">
                    <StatRadarChart
                      stats={displayStats}
                      elementColor={elementTheme.accent}
                      size={250}
                    />
                  </div>
                </div>

                {/* CRIT Efficiency Dual Bar Gauge */}
                <div className="mt-5">
                  <CritRatioGauge
                    critRate={critRateNumber}
                    critDmg={critDmgNumber}
                    critValue={activeCharacter.critValue}
                  />
                </div>
              </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

              {/* 2. Equipped Weapon Panel with Feature 12: Levitation & Radiant Glow */}
              <section id="section-weapon" className="build-panel weapon-panel">
                <div className="panel-header">
                  <span className="build-panel-label">
                    <Swords size={13} /> EQUIPPED WEAPON
                  </span>
                  {activeCharacter.weapon?.refinement && (
                    <span className="refinement-pill">
                      R<NumberTicker value={activeCharacter.weapon.refinement} />
                    </span>
                  )}
                </div>

                {activeCharacter.weapon ? (
                  <TiltCard maxTilt={6} attractRadius={140}>
                    <div className="weapon-showcase">
                      {/* Feature 12: 3D Weapon Perspective Levitation with Weapon Glow */}
                      <div className="relative group">
                        <div
                          className="pointer-events-none absolute -inset-2 rounded-2xl opacity-40 blur-lg transition-opacity duration-500 group-hover:opacity-80"
                          style={{
                            background: `radial-gradient(circle, #e5bc75 10%, ${elementTheme.glow} 60%, transparent 80%)`,
                          }}
                        />
                        <div className="relative z-10 transition-transform duration-500 hover:scale-105 animate-[bounce_5s_ease-in-out_infinite]">
                          <EquipmentArtwork
                            src={activeCharacter.weapon.icon}
                            fallbackSrc={activeCharacter.weapon.iconFallback}
                            alt={activeCharacter.weapon.name || "Weapon"}
                            rarity={activeCharacter.weapon.rarity}
                            kind="weapon"
                          />
                        </div>
                      </div>

                      <div className="weapon-showcase-info">
                        <span className="equipment-kicker">
                          {"★".repeat(activeCharacter.weapon.rarity ?? 4)} WEAPON
                        </span>
                        <h3>{activeCharacter.weapon.name || "Weapon"}</h3>
                        <p className="weapon-level-text">
                          Level <NumberTicker value={activeCharacter.weapon.level ?? 90} /> / 90 <span>·</span> Refinement R<NumberTicker value={activeCharacter.weapon.refinement ?? 1} />
                        </p>
                        <div className="weapon-stats">
                          {activeCharacter.weapon.baseAttack && (
                            <div className="weapon-stat-pill">
                              <span>Base ATK</span>
                              <strong><SmartNumberTicker value={activeCharacter.weapon.baseAttack} /></strong>
                            </div>
                          )}
                          {activeCharacter.weapon.substat && (
                            <div className="weapon-stat-pill">
                              <span>{activeCharacter.weapon.substat.label}</span>
                              <strong><SmartNumberTicker value={activeCharacter.weapon.substat.value} /></strong>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </TiltCard>
                ) : (
                  <p className="build-empty">No weapon equipped.</p>
                )}
              </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

              {/* 3. Artifacts Panel (Feature 9: Holographic Foil, Feature 10: Set Resonance Glow, Feature 11: Roll Pips) */}
              <section id="section-artifacts" className="build-panel artifacts-panel">
                <div className="panel-header">
                  <div className="panel-header-left">
                    <span className="build-panel-label">
                      <Sparkles size={13} /> ARTIFACTS · <NumberTicker value={activeCharacter.artifacts.length} />/5
                    </span>
                    {totalArtifactCV && (
                      <span className="artifact-total-cv-pill">
                        Total Substat CV: <NumberTicker value={parseFloat(totalArtifactCV)} decimalPlaces={1} />
                        {totalCharacterRV > 0 && (
                          <> · <span className="text-emerald-300">{totalCharacterRV}% RV</span></>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Feature 7 & 10: Interactive Artifact Set Resonance Glow on Hover */}
                  <div className="set-bonus-tags">
                    {activeSetBonuses.map((bonus) => {
                      const isHovered = hoveredSetBonus === bonus.setName;
                      return (
                        <span
                          className={`set-bonus-chip cursor-pointer transition-all duration-200 ${isHovered
                            ? "scale-105"
                            : "hover:bg-white/10"
                            }`}
                          style={{
                            border: isHovered
                              ? `1px solid ${elementTheme.accent}`
                              : "1px solid rgba(255, 255, 255, 0.12)",
                            color: isHovered ? elementTheme.accent : "#e2e8f0",
                            backgroundColor: isHovered ? `${elementTheme.accent}20` : "rgba(255, 255, 255, 0.05)",
                            boxShadow: isHovered ? `0 0 10px ${elementTheme.accent}35` : undefined,
                          }}
                          key={bonus.setName}
                          onMouseEnter={() => setHoveredSetBonus(bonus.setName)}
                          onMouseLeave={() => setHoveredSetBonus(null)}
                        >
                          {bonus.count}-Piece {bonus.setName}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Feature 7: Artifact Set Resonance Flow Conduit Banner + 2pc/4pc Bonus Descriptions */}
                {activeSetBonuses.length > 0 && (
                  <div
                    className="mb-3 px-3 py-2 rounded-lg border space-y-1.5 text-[10px]"
                    style={{
                      backgroundColor: `${elementTheme.accent}12`,
                      borderColor: `${elementTheme.accent}35`,
                      color: "#f2e2be",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-1.5 h-1.5 rounded-full animate-ping"
                          style={{ backgroundColor: elementTheme.accent }}
                        />
                        <span className="font-mono font-bold uppercase tracking-wider">
                          {artifactSetAnalysis.headline}
                        </span>
                      </div>
                      <span className="text-[9px] font-mono font-bold shrink-0" style={{ color: elementTheme.accent }}>
                        ⚡ CIRCUIT ACTIVE
                      </span>
                    </div>

                    {activeSetBonuses.some((s) => s.bonusText) && (
                      <div className="space-y-1 pt-1 border-t border-white/10 text-[10px] text-[#cfd7e3]">
                        {activeSetBonuses
                          .filter((s) => s.activeTier > 0 && (s.twoPieceText || s.bonusText))
                          .map((s) => (
                            <div key={s.setName} className="leading-snug">
                              <strong className="text-[#f2e2be]">{s.activeTier}pc {s.setName}:</strong>{" "}
                              {s.activeTier === 4 && s.twoPieceText ? `${s.twoPieceText} ` : ""}
                              {s.bonusText}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="artifact-build-list">
                  {activeCharacter.artifacts.map((artifact, index) => {
                    const isSetResonant = Boolean(
                      hoveredSetBonus &&
                      ((artifact.setName && artifact.setName === hoveredSetBonus) ||
                        (!artifact.setName && hoveredSetBonus === artifact.slot))
                    );
                    const isFlexPiece = artifactSetAnalysis.flexArtifactKeys.has(getArtifactKey(artifact, index));

                    return (
                      <TiltCard
                        maxTilt={5}
                        attractRadius={120}
                        holographic={true}
                        key={`${artifact.slot}-${index}`}
                        onMouseEnter={() => setHoveredSetBonus(artifact.setName || artifact.slot)}
                        onMouseLeave={() => setHoveredSetBonus(null)}
                        className="transition-all duration-200 rounded-xl overflow-hidden"
                        style={{
                          border: isSetResonant
                            ? `1px solid ${elementTheme.accent}`
                            : "1px solid rgba(255, 255, 255, 0.08)",
                          boxShadow: isSetResonant
                            ? `0 0 10px ${elementTheme.accent}35`
                            : "none",
                          backgroundColor: isSetResonant
                            ? `${elementTheme.accent}0d`
                            : "rgba(16, 21, 31, 0.55)",
                          opacity: hoveredSetBonus ? (isSetResonant ? 1 : 0.65) : 1,
                        }}
                      >
                        <article className="artifact-build-item h-full flex flex-col justify-between !border-0 !bg-transparent !p-3">
                          <div>
                            <div className="artifact-visual-row">
                              <EquipmentArtwork
                                src={artifact.icon}
                                fallbackSrc={artifact.iconFallback}
                                alt={artifact.name || `${artifact.slot} artifact`}
                                rarity={artifact.rarity}
                                kind="artifact"
                              />
                              <div className="artifact-build-top">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <div className="artifact-slot-badge">{artifact.slot}</div>
                                  {isFlexPiece && (
                                    <span
                                      className="px-1.5 py-0.2 rounded border border-amber-400/40 bg-amber-400/10 text-[8px] font-mono font-bold uppercase text-amber-300"
                                      title="Off-piece (Flex slot)"
                                    >
                                      FLEX
                                    </span>
                                  )}
                                </div>
                                <h3>{artifact.name || `${artifact.setName || "Artifact"} · ${artifact.slot}`}</h3>
                                <p className="artifact-set-name">{artifact.setName || "Artifact Set"}</p>
                              </div>
                              <div className="artifact-level-badge">
                                +<NumberTicker value={artifact.level ?? 0} />
                              </div>
                            </div>

                            {/* Main Stat */}
                            {artifact.mainStat && (
                              <div className="artifact-main-stat">
                                <span className="main-stat-label">{artifact.mainStat.label}</span>
                                <strong className="main-stat-value"><SmartNumberTicker value={artifact.mainStat.value} /></strong>
                              </div>
                            )}

                            {/* Substats Header with individual piece CV */}
                            <div className="artifact-roll-heading">
                              <span>SUBSTATS (<NumberTicker value={artifact.substats.length} />)</span>
                              {artifact.critValue != null && (
                                <span className="piece-cv-badge">
                                  <NumberTicker value={artifact.critValue} decimalPlaces={1} /> CV
                                </span>
                              )}
                            </div>

                            {/* 4 Substats */}
                            <div className="artifact-substats">
                              {artifact.substats.map((stat, statIndex) => (
                                <div
                                  className={`artifact-substat-row ${stat.label.includes("CRIT") ? "is-crit-stat" : ""
                                    }`}
                                  key={`${stat.label}-${statIndex}`}
                                >
                                  <span className="substat-label">{stat.label}</span>
                                  <strong className="substat-value">
                                    +<SmartNumberTicker value={stat.value} />
                                  </strong>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Feature 11: Substat Roll Upgrade Pips Reveal & Breakdown */}
                          <ArtifactRollInspector artifact={artifact} />
                        </article>
                      </TiltCard>
                    );
                  })}
                  {!activeCharacter.artifacts.length && (
                    <p className="build-empty">No equipped artifacts found.</p>
                  )}
                </div>

                {/* Akasha / Enka-Style Total Substat Roll Value Distribution Bar (matching reference Image 3) */}
                {buildRollSummary.length > 0 && (
                  <div className="mt-3 px-3 py-2 rounded-xl bg-black/40 border border-white/10 flex flex-wrap items-center justify-around gap-2 text-[10px] font-mono text-[#a2aec1]">
                    {buildRollSummary.map((stat, sIdx) => {
                      const isCrit = stat.label.includes("CRIT");
                      return (
                        <div key={sIdx} className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/[0.03]">
                          <span className="text-[9px] text-[#6c7686]">
                            <NumberTicker value={stat.pips} />✦
                          </span>
                          <span className={isCrit ? "text-[#f5d070] font-semibold" : "text-[#edf0f5]"}>
                            {stat.label.replace("Elemental ", "E.")}:
                          </span>
                          <strong className={isCrit ? "text-[#f2e2be]" : "text-white"}>
                            +<NumberTicker value={stat.value} decimalPlaces={1} suffix={stat.isPercent ? "%" : ""} />
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

              {/* 4. Talents & Constellations Section */}
              <section id="section-talents" className="contents">
                {/* Talents Panel */}
                <div className="build-panel talent-panel">
                  <div className="panel-header">
                    <span className="build-panel-label">
                      <Crown size={13} /> TALENT LEVELS
                    </span>
                    <span className="panel-badge">COMBAT TALENTS</span>
                  </div>

                  <div className="talent-cards-grid">
                    {activeCharacter.talents.length ? (
                      activeCharacter.talents.map((talent, idx) => (
                        <TiltCard
                          maxTilt={4}
                          attractRadius={100}
                          className={`talent-card rounded-xl ${talent.isCrowned ? "is-crowned" : ""}`}
                          key={`${talent.name}-${idx}`}
                        >
                          <div className="talent-icon-box">
                            <TalentOrConstIcon
                              src={talent.icon}
                              fallbackSrc={talent.iconFallback}
                              alt={talent.name}
                            />
                          </div>
                          <div className="talent-details">
                            <span className="talent-type-label">
                              TALENT 0<NumberTicker value={idx + 1} />
                            </span>
                            <h4 className="talent-name">{talent.name}</h4>
                            <div className="talent-level-wrap">
                              <span className="talent-level-number">
                                Lv. <NumberTicker value={talent.level} />
                              </span>
                              {talent.isCrowned && (
                                <span className="crowned-badge">
                                  <Crown size={11} /> CROWNED
                                </span>
                              )}
                            </div>
                          </div>
                        </TiltCard>
                      ))
                    ) : (
                      <p className="build-empty">Talent data is not available.</p>
                    )}
                  </div>
                </div>

                {/* 5. Constellations Panel with Interactive Star Map */}
                <div className="build-panel constellation-panel">
                  <div className="panel-header">
                    <span className="build-panel-label">
                      <Sparkles size={13} /> CONSTELLATIONS
                    </span>
                    <span className="panel-badge">
                      <NumberTicker value={activeCharacter.constellation ?? 0} /> / 6 ACTIVATED
                    </span>
                  </div>

                  {/* Celestial Star Map Sky Atlas */}
                  <ConstellationStarMap
                    constellations={activeCharacter.constellations}
                    elementColor={elementTheme.accent}
                    elementGlow={elementTheme.glow}
                  />
                </div>
              </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
            </div>
          </section>

        {/* Archive Account Overview Strip */}
        {archiveOverview.totalCharacters > 0 && (
          <section
            aria-label="Account Archive Summary"
            className="mt-2 mb-2 px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#101522]/85 flex flex-wrap items-center justify-between gap-3 text-[11px]"
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#9aa5b5]">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#c8a96e] font-bold">
                ARCHIVE OVERVIEW
              </span>
              <span>
                Roster: <strong className="text-white">{archiveOverview.totalCharacters}</strong>{" "}
                <span className="text-[10px] text-[#788496]">
                  ({archiveOverview.liveCharacters} live · {archiveOverview.archivedCharacters} archived)
                </span>
              </span>
              <span>
                Crowned Talents: <strong className="text-[#f5d070]">{archiveOverview.totalCrownedTalents}</strong>
              </span>
              {archiveOverview.highestCvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestCvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest CRIT Value build"
                >
                  Peak CV:{" "}
                  <strong className="text-[#f2e2be]">
                    {archiveOverview.highestCvCharacter.name} ({archiveOverview.highestCvCharacter.value} CV)
                  </strong>
                </button>
              )}
              {archiveOverview.highestRvCharacter && (
                <button
                  type="button"
                  onClick={() => selectCharacterById(archiveOverview.highestRvCharacter!.id)}
                  className="hover:text-white transition-colors cursor-pointer"
                  title="Jump to highest Roll Value build"
                >
                  Peak RV:{" "}
                  <strong className="text-emerald-300">
                    {archiveOverview.highestRvCharacter.name} ({archiveOverview.highestRvCharacter.value}%)
                  </strong>
                </button>
              )}
            </div>

            {archiveOverview.topArtifactSets.length > 0 && (
              <div className="hidden xl:flex items-center gap-2 text-[10px] font-mono text-[#8b97a8]">
                <span>Top Sets:</span>
                {archiveOverview.topArtifactSets.map((entry) => (
                  <span
                    key={entry.setName}
                    className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-[#d8dde6]"
                  >
                    {entry.setName} ({entry.characterCount})
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
        </div>
      </main>

      {/* Feature 20: One-Click Share Build Card Snapshot Modal (Lazy-loaded on open) */}
      {shareModalOpen && (
        <ShareBuildCardModal
          character={activeCharacter}
          profile={profile}
          elementAccent={elementTheme.accent}
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {/* IndexedDB Build History & Snapshot Diff Modal (Lazy-loaded on open) */}
      {historyModalOpen && (
        <BuildHistoryModal
          uid={profile.uid}
          character={activeCharacter}
          elementAccent={elementTheme.accent}
          isOpen={historyModalOpen}
          onClose={() => setHistoryModalOpen(false)}
        />
      )}

      {/* Lazy-Loaded React Bits Glow Cursor (active in Full FX mode only) */}
      {fxMode === "full" && (
        <GlowCursor
          color={elementTheme.accent}
          secondaryColor={elementTheme.glow}
          trailWidth={4}
          intensity={1.3}
          linger={1.4}
          glow={1.1}
          hotspot={0.8}
          clickBurst={true}
          quality="low"
          maxDevicePixelRatio={1}
          className="pointer-events-none fixed inset-0 z-[9999] w-screen h-screen overflow-hidden"
        />
      )}

      {/* Lightweight Static Character Switcher Rail on Left Edge */}
      <Dock
        items={dockItems}
        position="left"
        baseItemSize={40}
        gap={6}
        accentColor={elementTheme.accent}
        className="!fixed !left-2.5 !top-1/2 !-translate-y-1/2 !z-[300] select-none"
      />

      {/* Showcase Footer */}
      <footer className="profile-footer max-w-[1440px] mx-auto px-4 sm:px-8 py-6 border-t border-white/10 flex flex-wrap items-center justify-between text-[9px] text-[#788496] tracking-wider">
        <span className="flex items-center gap-2">
          <ShieldCheck size={14} className="text-[#c8a96e]" /> Authenticated Public Showcase Data Only
        </span>
        <span>ASTRA ARCHIVE · UNOFFICIAL FAN SHOWCASE · NOT AFFILIATED WITH HOYOVERSE</span>
      </footer>
    </div>
  );
}
