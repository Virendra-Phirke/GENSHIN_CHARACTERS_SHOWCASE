"use client";

import Image from "next/image";
import React, { useRef, useState, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Maximize2, X } from "lucide-react";
import type { ShowcaseCharacter } from "@/lib/types";
import HalftoneReveal from "@/components/HalftoneReveal";

interface ParallaxHeroArtProps {
  character: ShowcaseCharacter;
  splashSrc: string;
  elementAccent: string;
  elementGlow: string;
  loreQuote: string;
  onImageError?: () => void;
}

// Particle definition for Elemental Burst Disintegration
interface BurstParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
}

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
  const glowLayerRef = useRef<HTMLDivElement>(null);
  const mandalaLayerRef = useRef<HTMLDivElement>(null);
  const artFrameRef = useRef<HTMLDivElement>(null);
  const particlesLayerRef = useRef<HTMLDivElement>(null);
  const sheenLayerRef = useRef<HTMLDivElement>(null);
  const tiltRafRef = useRef<number>(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [burstParticles, setBurstParticles] = useState<BurstParticle[]>([]);
  const previousCharIdRef = useRef(character.id);

  useEffect(() => {
    setMounted(true);
  }, []);

  // ---------------------------------------------------------------------------
  // FEATURE 2: Elemental Burst Particle Disintegration on Character Switch
  // ---------------------------------------------------------------------------
  const triggerBurst = useCallback(() => {
    const palette = ELEMENT_PARTICLE_COLORS[character.element || ""] ?? [
      elementAccent,
      "#ffffff",
      "#f2e2be",
    ];
    const newParticles: BurstParticle[] = Array.from({ length: 36 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.4;
      const speed = 2.5 + Math.random() * 5.5;
      return {
        id: Math.random(),
        x: 50,
        y: 50,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        life: 1,
      };
    });
    setBurstParticles(newParticles);
  }, [character.element, elementAccent]);

  useEffect(() => {
    if (previousCharIdRef.current !== character.id) {
      previousCharIdRef.current = character.id;
      triggerBurst();
    }
  }, [character.id, triggerBurst]);

  // Animate burst particles
  useEffect(() => {
    if (!burstParticles.length) return;
    let animId: number;

    const tick = () => {
      setBurstParticles((prev) =>
        prev
          .map((p) => ({
            ...p,
            x: p.x + p.vx * 0.4,
            y: p.y + p.vy * 0.4,
            alpha: p.alpha - 0.024,
            life: p.life - 0.024,
          }))
          .filter((p) => p.life > 0 && p.alpha > 0)
      );
      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [burstParticles.length]);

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
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width - 0.5;
      const y = (clientY - rect.top) / rect.height - 0.5;
      applyParallaxTransforms(x * 14, -y * 14, true);
    });
  };

  const handleMouseEnter = () => {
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

        {/* Layer 2 (Middle Layer): High-Impact Character Splash Artwork with 3D Tilt & HalftoneReveal */}
        <div
          ref={artFrameRef}
          className="character-hero-art-frame relative w-full transition-transform duration-200 ease-out cursor-pointer"
          style={{
            transformStyle: "preserve-3d",
          }}
          onDoubleClick={() => setModalOpen(true)}
        >
          {splashSrc ? (
            <HalftoneReveal
              key={splashSrc}
              src={
                splashSrc.startsWith("http")
                  ? `/api/proxy-image?url=${encodeURIComponent(splashSrc)}`
                  : splashSrc
              }
              fit="contain"
              mode="color"
              shape="dot"
              cellSize={5}
              dotScale={1.08}
              inkColor={elementAccent}
              accentColor={elementAccent}
              paperColor="transparent"
              contrast={1.12}
              brightness={0.04}
              revealRadius={185}
              softness={0.65}
              linger={1.6}
              wander={true}
              clickBurst={true}
              intro={true}
              onError={onImageError}
              className="w-full h-full"
              style={{
                filter: `drop-shadow(0 0 32px ${elementGlow}) drop-shadow(0 24px 48px rgba(0,0,0,0.65))`,
              }}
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

        {/* Layer 3 (Foreground): Floating Elemental Particles & Living Ambiance */}
        <div
          ref={particlesLayerRef}
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {/* Subtle orbiting stardust sparks */}
          <span
            className="absolute top-1/4 left-1/4 w-1.5 h-1.5 rounded-full animate-ping opacity-60"
            style={{ backgroundColor: elementAccent, animationDuration: "3.5s" }}
          />
          <span
            className="absolute bottom-1/3 right-1/4 w-2 h-2 rounded-full animate-ping opacity-50"
            style={{
              backgroundColor: elementAccent,
              animationDuration: "4.2s",
              animationDelay: "1s",
            }}
          />
          <span
            className="absolute top-1/3 right-1/3 w-1 h-1 rounded-full animate-pulse opacity-75"
            style={{ backgroundColor: "#ffffff" }}
          />

          {/* Feature 4: Elemental Living Atmosphere Overlay */}
          {character.element === "Hydro" && (
            <>
              <span className="absolute bottom-16 left-1/3 w-3 h-3 rounded-full border border-sky-300/40 bg-sky-400/20 animate-bounce opacity-70" style={{ animationDuration: "4s" }} />
              <span className="absolute bottom-28 right-1/3 w-2 h-2 rounded-full border border-blue-200/50 bg-blue-300/30 animate-bounce opacity-60" style={{ animationDuration: "3.2s", animationDelay: "1.2s" }} />
            </>
          )}
          {character.element === "Pyro" && (
            <>
              <span className="absolute bottom-10 left-1/2 w-1.5 h-3 rounded-full bg-gradient-to-t from-orange-500 to-amber-200 animate-pulse opacity-80" style={{ animationDuration: "1.8s" }} />
              <span className="absolute bottom-20 right-2/5 w-1 h-2 rounded-full bg-amber-300 animate-pulse opacity-70" style={{ animationDuration: "2.2s", animationDelay: "0.5s" }} />
            </>
          )}
          {character.element === "Cryo" && (
            <>
              <span className="absolute top-24 left-1/3 text-[10px] text-cyan-200/60 animate-spin" style={{ animationDuration: "9s" }}>❄</span>
              <span className="absolute bottom-24 right-1/3 text-xs text-white/50 animate-pulse" style={{ animationDuration: "3s" }}>✦</span>
            </>
          )}
          {character.element === "Electro" && (
            <>
              <span className="absolute top-1/3 left-1/4 w-2 h-0.5 bg-purple-300/70 rotate-45 animate-ping opacity-75" style={{ animationDuration: "2s" }} />
              <span className="absolute bottom-1/3 right-1/3 w-1.5 h-0.5 bg-violet-400/80 -rotate-12 animate-pulse opacity-85" style={{ animationDuration: "1.5s" }} />
            </>
          )}
        </div>

        {/* Feature 2: Active Disintegration Burst Particles */}
        {burstParticles.map((p) => (
          <span
            key={p.id}
            className="pointer-events-none absolute rounded-full"
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              opacity: p.alpha,
              boxShadow: `0 0 10px ${p.color}`,
              transform: "translate(-50%, -50%)",
            }}
          />
        ))}

        {/* Fullscreen Spotlight Expand Trigger Pill */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(true);
          }}
          className="absolute bottom-4 right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0b0e16]/80 hover:bg-[#141924] border border-white/10 hover:border-white/25 text-[#c8a96e] hover:text-[#f3e1bf] text-xs font-medium backdrop-blur-md transition-all duration-200 opacity-80 group-hover:opacity-100 shadow-lg cursor-pointer"
          title="Open Cinematic Fullscreen Spotlight"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-[11px] font-mono tracking-wider">
            CINEMATIC VIEW
          </span>
        </button>
      </div>

      {/* ---------------------------------------------------------------------------
          FEATURE 3: Portaled Cinematic Viewport Fullscreen Spotlight Modal
          Portaled to document.body so it is NEVER clipped or displaced by parent transforms
         --------------------------------------------------------------------------- */}
      {modalOpen && mounted && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[999999] flex flex-col items-center justify-between bg-black/95 backdrop-blur-3xl p-6 sm:p-10 select-none animate-in fade-in duration-300"
          onClick={() => setModalOpen(false)}
        >
          {/* Deep Ambient Aurora Glow */}
          <div
            className="pointer-events-none absolute inset-0 opacity-40 blur-[140px]"
            style={{
              background: `radial-gradient(circle at 50% 50%, ${elementGlow}, transparent 70%)`,
            }}
          />

          {/* Modal Header Controls */}
          <div
            className="w-full max-w-6xl flex items-center justify-between z-50 pointer-events-auto shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-3 h-3 rounded-full animate-ping"
                style={{ backgroundColor: elementAccent }}
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold tracking-[0.25em] text-[#c8a96e] uppercase">
                    ASTRA SPOTLIGHT
                  </span>
                  <span className="text-[10px] text-[#8692a3]">·</span>
                  <span className="text-[10px] font-mono text-[#a2aec1]">
                    {character.element} Archon Tier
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
