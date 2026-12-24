"use client";

import React, { useState, useEffect, useMemo } from "react";
import CircularCarousel from "./circular-carousel";
import {
  type CarouselCustomConfig,
  DEFAULT_CAROUSEL_CONFIG,
} from "./carousel-customizer";
import { CAROUSEL_STORAGE_KEY, readCarouselConfig } from "@/lib/carousel-config";
import type { ShowcaseCharacter } from "@/lib/types";
import { DEFAULT_ELEMENT_THEME, ELEMENT_THEMES } from "@/lib/constants";

interface RotatingCharacterCarouselProps {
  characters: ShowcaseCharacter[];
  activeCharacterId: number;
  onSelectCharacter: (character: ShowcaseCharacter) => void;
}

export default function RotatingCharacterCarousel({
  characters,
  activeCharacterId,
  onSelectCharacter,
}: RotatingCharacterCarouselProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [config, setConfig] = useState<CarouselCustomConfig>(DEFAULT_CAROUSEL_CONFIG);

  // Hydrate carousel config saved on /config and sync across tabs
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setConfig(readCarouselConfig());
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key === CAROUSEL_STORAGE_KEY || event.key === null) {
        setConfig(readCarouselConfig());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const activeChar = characters.find((c) => c.id === activeCharacterId) || characters[0];
  const theme = ELEMENT_THEMES[activeChar?.element || ""] ?? DEFAULT_ELEMENT_THEME;
  const activeElement = { accent: theme.accent, bg: theme.wash, glow: theme.glow };

  // Prepare items for CircularCarousel from react-bits
  const items = useMemo(() => {
    return characters.map((char) => ({
      src: char.image || char.imageFallback || "",
      fallback: char.imageFallback || char.image || "",
      alt: char.name,
      title: char.name,
      subtitle:
        char.inCurrentShowcase === false
          ? `${char.element || "Character"} · Archived`
          : char.element || "Character",
      character: char,
      accent: ELEMENT_THEMES[char.element || ""]?.accent ?? DEFAULT_ELEMENT_THEME.accent,
      id: char.id,
    }));
  }, [characters]);

  // Responsive adjusted card width and gap
  const effectiveCardWidth = isMobile
    ? Math.min(config.cardWidth, 240)
    : config.cardWidth;
  const effectiveGap = isMobile ? Math.min(config.gap, 45) : config.gap;

  const aspectFactor =
    config.aspect === "portrait" ? 0.67 : config.aspect === "landscape" ? 1.5 : 1;
  const effectiveCardHeight = Math.round(effectiveCardWidth / aspectFactor);
  const stageHeight = Math.min(
    660,
    Math.max(360, effectiveCardHeight + (config.captions ? 128 : 72)),
  );

  return (
    <div className="rotating-carousel-container relative w-full overflow-hidden py-4 select-none">
      {/* Carousel Top Controls & Active Indicator */}
      <div className="carousel-header mb-2 flex flex-wrap items-center justify-between gap-4 px-4 sm:px-8">
        <div className="carousel-title-wrap flex items-center gap-3">
          <div className="pulse-indicator" style={{ backgroundColor: activeElement.accent }} />
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <h3 className="carousel-heading text-lg font-medium tracking-tight text-[#edf0f5]">
              Interactive 3D Showcase Deck
            </h3>
            <span className="text-[10px] font-mono text-[#788496] tracking-wider">
              {characters.length} CHARACTERS
            </span>
          </div>
        </div>
      </div>

      {/* 3D Panorama CircularCarousel Stage */}
      <div
        className="relative w-full flex items-center justify-center"
        style={{ height: `${stageHeight}px` }}
      >
        {/* Ambient Element Backdrop Glow (smooth multi-stop radial gradient, zero filter blur stall) */}
        <div
          className="carousel-ambient-stage absolute inset-x-0 top-1/2 -translate-y-1/2 w-full max-w-4xl mx-auto rounded-full pointer-events-none transition-opacity duration-500 opacity-80"
          style={{
            height: `${Math.min(380, Math.round(stageHeight * 0.85))}px`,
            background: `radial-gradient(ellipse 58% 52% at 50% 50%, ${activeElement.glow} 0%, ${activeElement.bg} 45%, transparent 72%)`,
            transform: "translateY(-50%) translateZ(0)",
          }}
        />

        <div className="w-full h-full relative z-10">
          <CircularCarousel
            items={items}
            preset={config.preset}
            intro={config.intro}
            cardWidth={effectiveCardWidth}
            aspectRatio={config.aspect}
            gap={effectiveGap}
            curve={config.curve}
            tilt={config.tilt}
            perspective={config.perspective}
            autoplay={config.autoplay}
            speed={config.speed}
            interval={config.interval}
            direction={config.direction}
            bounceInterval={config.bounceInterval ?? 8}
            draggable={config.draggable}
            momentum={config.momentum}
            snap={config.snap}
            pauseOnHover={config.pauseOnHover}
            focusOnClick={config.focusOnClick}
            parallax={config.parallax}
            stretch={config.stretch}
            depthFade={config.depthFade}
            fadeColor={config.fadeColor}
            innerShade={config.innerShade}
            cornerRadius={config.cornerRadius}
            captions={config.captions}
            onItemClick={(item) => {
              const char = item?.character as ShowcaseCharacter | undefined;
              if (char) {
                onSelectCharacter(char);
              }
            }}
            className="w-full h-full"
          />
        </div>
      </div>
    </div>
  );
}
