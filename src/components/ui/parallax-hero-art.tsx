"use client";

import Image from "next/image";
import React, { useRef, useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import type { ShowcaseCharacter } from "@/lib/types";

interface ParallaxHeroArtProps {
  character: ShowcaseCharacter;
  splashSrc: string;
  elementAccent: string;
  elementGlow: string;
  loreQuote: string;
  onImageError?: () => void;
}

const BURST_POOL_COUNT = 24;

const ELEMENT_PARTICLE_COLORS: Record<string, string[]> = {
  Cryo: ["#c5ecf8", "#9ed8e9", "#e2f6fd", "#72b9d2"],
  Hydro: ["#78bce9", "#3b82f6", "#a5d8ff", "#60a5fa"],
  Pyro: ["#ef866d", "#f97316", "#fca5a5", "#ffedd5"],
  Electro: ["#b99be9", "#a855f7", "#e9d5ff", "#c084fc"],
  Anemo: ["#82d0b4", "#34d399", "#a7f3d0", "#6ee7b7"],
  Geo: ["#e5bc75", "#f59e0b", "#fde68a", "#d97706"],
  Dendro: ["#a8c878", "#84cc16", "#d9f99d", "#4ade80"],
};

function ParallaxHeroArt({
  character,
  splashSrc,
  elementAccent,
  elementGlow,
  loreQuote,
  onImageError,
}: ParallaxHeroArtProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const glowLayerRef = useRef<HTMLDivElement>(null);
  const mandalaLayerRef = useRef<HTMLDivElement>(null);
  const artFrameRef = useRef<HTMLDivElement>(null);
  const particlesLayerRef = useRef<HTMLDivElement>(null);
  const sheenLayerRef = useRef<HTMLDivElement>(null);
  const burstNodeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const tiltRafRef = useRef<number>(0);
  const [modalOpen, setModalOpen] = useState(false);
  const previousCharIdRef = useRef(character.id);

  // ---------------------------------------------------------------------------
  // FEATURE 2: GPU-Composited Elemental Burst on Character Switch (Zero React Re-renders)
  // ---------------------------------------------------------------------------
  const triggerBurst = useCallback(() => {
    const palette = ELEMENT_PARTICLE_COLORS[character.element || ""] ?? [
      elementAccent,
      "#ffffff",
      "#f2e2be",
    ];

    burstNodeRefs.current.forEach((node, i) => {
      if (!node || typeof node.animate !== "function") return;
      const angle = (Math.PI * 2 * i) / BURST_POOL_COUNT + (Math.random() - 0.5) * 0.45;
      const dist = 70 + Math.random() * 150;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const size = 3 + Math.random() * 4.5;
      const color = palette[i % palette.length];

      node.style.width = `${size}px`;
      node.style.height = `${size}px`;
      node.style.backgroundColor = color;
      node.style.boxShadow = `0 0 8px ${color}`;

      node.animate(
        [
          { transform: "translate3d(-50%, -50%, 0) scale(1.1)", opacity: 0.95 },
          {
            transform: `translate3d(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px), 0) scale(0.25)`,
            opacity: 0,
          },
        ],
        {
          duration: 620 + Math.random() * 180,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards",
        },
      );
    });
  }, [character.element, elementAccent]);

  useEffect(() => {
    if (previousCharIdRef.current !== character.id) {
      previousCharIdRef.current = character.id;
      triggerBurst();
    }
  }, [character.id, triggerBurst]);

  // Cache stage bounds on resize/scroll instead of calling getBoundingClientRect per mousemove
  const refreshBounds = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    rectRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  }, []);

  useEffect(() => {
    refreshBounds();
    const ro = containerRef.current ? new ResizeObserver(refreshBounds) : null;
    if (containerRef.current && ro) ro.observe(containerRef.current);
    window.addEventListener("scroll", refreshBounds, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("scroll", refreshBounds);
    };
  }, [refreshBounds]);

  // ---------------------------------------------------------------------------
  // FEATURE 1: Mouse-Driven 3D Multi-Layer Parallax Artwork (Zero React Re-renders)
  // ---------------------------------------------------------------------------
  const applyParallaxTransforms = useCallback((tx: number, ty: number, hovered: boolean) => {
    if (glowLayerRef.current) {
      glowLayerRef.current.style.transform = `translate3d(${(tx * -0.8).toFixed(2)}px, ${(ty * 0.8).toFixed(2)}px, -60px) scale(1.12)`;
    }
    if (mandalaLayerRef.current) {
      mandalaLayerRef.current.style.transform = `translate3d(${(tx * -0.5).toFixed(2)}px, ${(ty * 0.5).toFixed(2)}px, -30px) rotate(${(tx * 2).toFixed(2)}deg)`;
    }
    if (artFrameRef.current) {
      artFrameRef.current.style.transform = tx === 0 && ty === 0
        ? ""
        : `perspective(1200px) rotateY(${tx.toFixed(2)}deg) rotateX(${ty.toFixed(2)}deg) translateZ(25px)`;
    }
    if (particlesLayerRef.current) {
      particlesLayerRef.current.style.transform = tx === 0 && ty === 0
        ? ""
        : `translate3d(${(tx * 1.6).toFixed(2)}px, ${(ty * -1.6).toFixed(2)}px, 50px)`;
    }
    if (sheenLayerRef.current) {
      if (hovered) {
        sheenLayerRef.current.style.opacity = "0.22";
        sheenLayerRef.current.style.background = `radial-gradient(circle at ${(50 + tx * 2).toFixed(1)}% ${(50 - ty * 2).toFixed(1)}%, rgba(255,255,255,0.7) 0%, transparent 60%)`;
      } else {
        sheenLayerRef.current.style.opacity = "0";
      }
    }
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || tiltRafRef.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    tiltRafRef.current = requestAnimationFrame(() => {
      tiltRafRef.current = 0;
      const rect = rectRef.current ?? containerRef.current?.getBoundingClientRect();
      if (!rect || !rect.width || !rect.height) return;
      const x = (clientX - rect.left) / rect.width - 0.5;
      const y = (clientY - rect.top) / rect.height - 0.5;
      applyParallaxTransforms(x * 14, -y * 14, true);
    });
  };

  const handleMouseEnter = () => {
    refreshBounds();
    if (sheenLayerRef.current) sheenLayerRef.current.style.opacity = "0.22";
  };

  const handleMouseLeave = () => {
    if (tiltRafRef.current) {
      cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = 0;
    }
    applyParallaxTransforms(0, 0, false);
  };

  useEffect(() => {
    return () => {
      if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  // Keyboard shortcut to close modal
  useEffect(() => {
    if (!modalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [modalOpen]);

  // Lock body scroll when spotlight modal is open
  useEffect(() => {
    if (modalOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [modalOpen]);

  return (
    <>
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className="character-hero-art-stage group relative w-full flex items-center justify-center select-none overflow-visible cursor-pointer"
        style={{ perspective: "1200px", height: "clamp(520px, 58vh, 720px)" }}
      >
        {/* Layer 1 (Deep Background): Elemental Ambient Mandala & Radiant Aurora (zero blur filter) */}
        <div
          ref={glowLayerRef}
          className="character-hero-ambient-glow pointer-events-none absolute inset-0 rounded-full transition-transform duration-500 ease-out opacity-55"
          style={{
            background: `radial-gradient(circle, ${elementGlow} 0%, transparent 66%)`,
            transform: "translate3d(0px, 0px, -60px) scale(1.12)",
          }}
          aria-hidden="true"
        />

        {/* Ethereal Sacred Ring Mandala in background */}
        <div
          ref={mandalaLayerRef}
          className="pointer-events-none absolute w-[380px] h-[380px] rounded-full border border-white/10 opacity-30 transition-transform duration-700 ease-out"
          style={{
            transform: "translate3d(0px, 0px, -30px) rotate(0deg)",
            borderColor: `${elementAccent}40`,
          }}
        >
          <div className="absolute inset-4 rounded-full border border-dashed border-white/15" />
        </div>

        {/* Layer 2 (Middle Layer): Clean High-Impact Character Splash Artwork with 3D Tilt */}
        <div
          ref={artFrameRef}
          className="character-hero-art-frame relative w-full transition-transform duration-200 ease-out cursor-pointer"
          style={{
            transformStyle: "preserve-3d",
            willChange: "transform",
          }}
          onDoubleClick={() => setModalOpen(true)}
        >
          {splashSrc ? (
            <Image
              key={splashSrc}
              src={splashSrc}
              alt={character.name}
              fill
              priority
              unoptimized
              sizes="(max-width: 900px) 100vw, 55vw"
              quality={95}
              onError={onImageError}
              className="character-hero-splash-image object-contain select-none"
            />
          ) : (
            <span className="character-tile-placeholder" aria-hidden="true">
              ✦
            </span>
          )}

          {/* Hover Glint Sheen across character */}
          <div
            ref={sheenLayerRef}
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: 0,
              mixBlendMode: "overlay",
            }}
          />
        </div>

        {/* Subtle Foreground Parallax Layer */}
        <div
          ref={particlesLayerRef}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        />

        {/* Character Switch Burst Pool */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {Array.from({ length: BURST_POOL_COUNT }, (_, idx) => (
            <span
              key={idx}
              ref={(el) => {
                burstNodeRefs.current[idx] = el;
              }}
              className="pointer-events-none absolute left-1/2 top-1/2 rounded-full opacity-0"
            />
          ))}
        </div>

        {/* Fullscreen Spotlight Trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(true);
          }}
          className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0b0e16]/90 hover:bg-[#141924] border border-white/10 hover:border-white/25 text-[#c8a96e] hover:text-[#f3e1bf] text-xs font-medium transition-[background-color,border-color,color,opacity] duration-200 opacity-85 group-hover:opacity-100 shadow-lg cursor-pointer"
          title="Open Fullscreen Spotlight"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-[11px] font-mono tracking-wider">
            SPOTLIGHT
          </span>
        </button>
      </div>

      {/* ---------------------------------------------------------------------------
          FEATURE 3: Portaled Cinematic Viewport Fullscreen Spotlight Modal
          Portaled to document.body so it is NEVER clipped or displaced by parent transforms
         --------------------------------------------------------------------------- */}
      {modalOpen && typeof document !== "undefined" && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[999999] flex flex-col items-center justify-between bg-black/95 p-6 sm:p-10 select-none animate-in fade-in duration-300"
          onClick={() => setModalOpen(false)}
        >
          {/* Deep Ambient Aurora Glow (multi-stop radial gradient, no heavy full-screen blur) */}
          <div
            className="pointer-events-none absolute inset-0 opacity-65"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${elementGlow} 0%, transparent 62%)`,
            }}
          />

          {/* Modal Header Controls */}
          <div
            className="w-full max-w-6xl flex items-center justify-between z-50 pointer-events-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: elementAccent }}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold tracking-[0.25em] text-[#c8a96e] uppercase">
                    ASTRA SPOTLIGHT
                  </span>
                  <span className="text-[10px] text-[#8692a3]">·</span>
                  <span className="text-[10px] font-mono text-[#a2aec1]">
                    {character.element || "Character"} · Lv. {character.level ?? 90}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                  {character.name}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white/90 hover:text-white transition-colors cursor-pointer shadow-lg"
              title="Close Spotlight (ESC)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Fullscreen High-Resolution Artwork Stage */}
          <div
            className="relative w-full h-[68vh] sm:h-[75vh] max-w-5xl z-10 flex items-center justify-center pointer-events-auto my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {splashSrc && (
              <Image
                src={splashSrc}
                alt={character.name}
                fill
                priority
                unoptimized
                sizes="100vw"
                quality={95}
                className="object-contain drop-shadow-[0_25px_60px_rgba(0,0,0,0.95)]"
                onError={onImageError}
              />
            )}
          </div>

          {/* Lore Quote & Close Helper at Bottom */}
          <div
            className="w-full max-w-xl flex flex-col items-center justify-center text-center z-50 pointer-events-none shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {loreQuote && (
              <p className="text-xs sm:text-sm text-[#b8c3d4] italic font-serif leading-relaxed px-4 py-2 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 shadow-lg">
                &ldquo;{loreQuote}&rdquo;
              </p>
            )}
            <span className="text-[9px] font-mono text-[#8692a3] mt-2 tracking-widest uppercase">
              CLICK ANYWHERE OR PRESS ESC TO RETURN
            </span>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

export default React.memo(ParallaxHeroArt);
