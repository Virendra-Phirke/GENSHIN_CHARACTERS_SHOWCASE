"use client";

import React, { useRef, useEffect, useCallback } from "react";

interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  holographic?: boolean;
  attractRadius?: number; // px proximity gravity distance
}

type ProximityEntry = {
  getElement: () => HTMLDivElement | null;
  isHovering: () => boolean;
  isActiveTilt: () => boolean;
  attractRadius: number;
  maxTilt: number;
  applyTilt: (rx: number, ry: number, px?: number, py?: number, hovered?: boolean) => void;
};

const proximityRegistry = new Set<ProximityEntry>();
let sharedMoveFrame = 0;
let lastMouseX = 0;
let lastMouseY = 0;
let listeningGlobalMouse = false;

function handleSharedMouseMove(e: MouseEvent) {
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;
  if (sharedMoveFrame) return;

  sharedMoveFrame = requestAnimationFrame(() => {
    sharedMoveFrame = 0;
    const x = lastMouseX;
    const y = lastMouseY;

    // Batch all DOM reads first to avoid layout thrashing across cards
    const measurements: Array<{
      entry: ProximityEntry;
      rect: DOMRect | null;
    }> = [];

    for (const entry of proximityRegistry) {
      const el = entry.getElement();
      if (!el || entry.isHovering()) continue;
      measurements.push({ entry, rect: el.getBoundingClientRect() });
    }

    for (const { entry, rect } of measurements) {
      if (!rect) continue;
      const radius = entry.attractRadius;
      if (
        x < rect.left - radius ||
        x > rect.right + radius ||
        y < rect.top - radius ||
        y > rect.bottom + radius
      ) {
        if (entry.isActiveTilt()) entry.applyTilt(0, 0, undefined, undefined, false);
        continue;
      }

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < radius && dist > 0) {
        const strength = (1 - dist / radius) * 0.4;
        const rotateX = (-dy / radius) * entry.maxTilt * strength;
        const rotateY = (dx / radius) * entry.maxTilt * strength;
        entry.applyTilt(rotateX, rotateY, undefined, undefined, false);
      } else if (entry.isActiveTilt()) {
        entry.applyTilt(0, 0, undefined, undefined, false);
      }
    }
  });
}

function registerProximityEntry(entry: ProximityEntry): () => void {
  proximityRegistry.add(entry);
  if (!listeningGlobalMouse && typeof window !== "undefined") {
    window.addEventListener("mousemove", handleSharedMouseMove, { passive: true });
    listeningGlobalMouse = true;
  }

  return () => {
    proximityRegistry.delete(entry);
    if (proximityRegistry.size === 0 && listeningGlobalMouse && typeof window !== "undefined") {
      window.removeEventListener("mousemove", handleSharedMouseMove);
      listeningGlobalMouse = false;
      if (sharedMoveFrame) {
        cancelAnimationFrame(sharedMoveFrame);
        sharedMoveFrame = 0;
      }
    }
  };
}

export default function TiltCard({
  children,
  className = "",
  maxTilt = 8,
  holographic = false,
  attractRadius = 0,
  style,
  ...props
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glintRef = useRef<HTMLDivElement | null>(null);
  const foil1Ref = useRef<HTMLDivElement | null>(null);
  const foil2Ref = useRef<HTMLDivElement | null>(null);
  const foil3Ref = useRef<HTMLDivElement | null>(null);
  const hoveringRef = useRef(false);
  const activeTiltRef = useRef(false);
  const hoverFrameRef = useRef<number>(0);
  const cachedRectRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);

  const applyTilt = useCallback((rx: number, ry: number, px?: number, py?: number, hovered?: boolean) => {
    const el = cardRef.current;
    if (!el) return;

    if (rx === 0 && ry === 0 && !hovered) {
      if (activeTiltRef.current) {
        el.style.transform = "";
        activeTiltRef.current = false;
      }
    } else {
      el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      activeTiltRef.current = true;
    }

    if (glintRef.current) {
      if (hovered && px !== undefined && py !== undefined) {
        glintRef.current.style.opacity = "0.18";
        glintRef.current.style.background = `radial-gradient(circle at ${px.toFixed(1)}% ${py.toFixed(1)}%, rgba(255, 255, 255, 0.45), transparent 60%)`;
      } else {
        glintRef.current.style.opacity = "0";
      }
    }

    if (holographic && foil1Ref.current && foil2Ref.current && foil3Ref.current) {
      if (hovered && px !== undefined && py !== undefined) {
        const hueRotate = ry * 18;
        const foilAngle = 115 + ry * 4 + rx * 2;
        foil1Ref.current.style.opacity = "0.42";
        foil1Ref.current.style.background = `linear-gradient(${foilAngle.toFixed(1)}deg,
          transparent 10%,
          rgba(255, 0, 128, 0.25) 25%,
          rgba(0, 230, 255, 0.28) 42%,
          rgba(140, 255, 100, 0.22) 58%,
          rgba(255, 200, 0, 0.25) 74%,
          transparent 90%)`;
        foil1Ref.current.style.filter = `hue-rotate(${hueRotate.toFixed(1)}deg) saturate(2)`;

        foil2Ref.current.style.opacity = "0.3";
        foil2Ref.current.style.background = `radial-gradient(ellipse at ${px.toFixed(1)}% ${py.toFixed(1)}%,
          rgba(255,255,255,0.18) 0%,
          rgba(100,200,255,0.15) 20%,
          rgba(255,100,200,0.12) 40%,
          transparent 65%)`;

        foil3Ref.current.style.opacity = "0.18";
        foil3Ref.current.style.background = `conic-gradient(from ${foilAngle.toFixed(1)}deg at ${px.toFixed(1)}% ${py.toFixed(1)}%,
          transparent 0deg,
          rgba(255,255,255,0.3) 30deg,
          transparent 60deg,
          rgba(100,200,255,0.2) 120deg,
          transparent 150deg,
          rgba(255,100,200,0.2) 210deg,
          transparent 240deg,
          rgba(255,220,100,0.2) 300deg,
          transparent 330deg)`;
      } else {
        foil1Ref.current.style.opacity = "0";
        foil2Ref.current.style.opacity = "0";
        foil3Ref.current.style.opacity = "0";
      }
    }
  }, [holographic]);

  const handleMouseEnter = () => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cachedRectRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current || hoverFrameRef.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    hoverFrameRef.current = requestAnimationFrame(() => {
      hoverFrameRef.current = 0;
      const el = cardRef.current;
      if (!el) return;
      const rect = cachedRectRef.current ?? el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const centerX = rect.width / 2;
      const centerY = rect.height / 2;
      const rotateX = ((y - centerY) / centerY) * -maxTilt;
      const rotateY = ((x - centerX) / centerX) * maxTilt;
      hoveringRef.current = true;
      applyTilt(rotateX, rotateY, (x / rect.width) * 100, (y / rect.height) * 100, true);
    });
  };

  const handleMouseLeave = () => {
    if (hoverFrameRef.current) {
      cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = 0;
    }
    hoveringRef.current = false;
    cachedRectRef.current = null;
    applyTilt(0, 0, undefined, undefined, false);
  };

  // #8: Proximity gravity tilt — shared single-listener RAF registry
  useEffect(() => {
    if (attractRadius <= 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    return registerProximityEntry({
      getElement: () => cardRef.current,
      isHovering: () => hoveringRef.current,
      isActiveTilt: () => activeTiltRef.current,
      attractRadius,
      maxTilt,
      applyTilt,
    });
  }, [attractRadius, maxTilt, applyTilt]);

  useEffect(() => {
    return () => {
      if (hoverFrameRef.current) cancelAnimationFrame(hoverFrameRef.current);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`tilt-card-wrapper relative transition-transform duration-200 ease-out ${className}`}
      style={{
        contain: "layout style",
        ...style,
      }}
      {...props}
    >
      {children}

      {/* Dynamic Cursor Light Glint Sheen */}
      <div
        ref={glintRef}
        className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] transition-opacity duration-300"
        style={{ opacity: 0 }}
      />

      {/* #9: Akasha Holographic Foil Shader — multi-layer, hue-reactive */}
      {holographic && (
        <>
          <div
            ref={foil1Ref}
            className="pointer-events-none absolute inset-0 z-20 rounded-[inherit] overflow-hidden"
            style={{ opacity: 0, transition: "opacity 300ms ease", mixBlendMode: "color-dodge" }}
          />
          <div
            ref={foil2Ref}
            className="pointer-events-none absolute inset-0 z-21 rounded-[inherit] overflow-hidden"
            style={{ opacity: 0, transition: "opacity 300ms ease", mixBlendMode: "screen" }}
          />
          <div
            ref={foil3Ref}
            className="pointer-events-none absolute inset-0 z-22 rounded-[inherit] overflow-hidden"
            style={{ opacity: 0, transition: "opacity 400ms ease", mixBlendMode: "screen" }}
          />
        </>
      )}
    </div>
  );
}
