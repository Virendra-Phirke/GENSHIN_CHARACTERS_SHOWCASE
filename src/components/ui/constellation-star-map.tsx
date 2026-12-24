"use client";

import Image from "next/image";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Lock, Sparkles, X } from "lucide-react";
import type { ConstellationInfo } from "@/lib/types";
import type { ConstellationLoreNote } from "@/lib/genshin-notes";
import GenshinRichText from "@/components/ui/genshin-rich-text";

interface ConstellationStarMapProps {
  constellations: ConstellationInfo[];
  constellationNotes?: ConstellationLoreNote[];
  notesLoading?: boolean;
  elementColor?: string;
  elementGlow?: string;
}

// 6 Star node normalized positions (0-100% within SVG viewport) in an aesthetic Genshin star cluster shape
const STAR_COORDS = [
  { x: 14, y: 68 }, // C1
  { x: 28, y: 38 }, // C2
  { x: 48, y: 60 }, // C3
  { x: 64, y: 36 }, // C4
  { x: 78, y: 64 }, // C5
  { x: 92, y: 40 }, // C6
];

function ConstellationStarMap({
  constellations,
  constellationNotes = [],
  notesLoading = false,
  elementColor = "#c8a96e",
  elementGlow = "rgba(200,169,110,0.4)",
}: ConstellationStarMapProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(0);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const instantTooltipRef = useRef(false);

  const showTooltip = (idx: number) => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    if (instantTooltipRef.current || hoveredIndex !== null) {
      instantTooltipRef.current = true;
      setHoveredIndex(idx);
      return;
    }
    hoverTimerRef.current = setTimeout(() => {
      instantTooltipRef.current = true;
      setHoveredIndex(idx);
    }, 250);
  };

  const hideTooltip = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoveredIndex(null);
    if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    graceTimerRef.current = setTimeout(() => {
      instantTooltipRef.current = false;
    }, 200);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (graceTimerRef.current) clearTimeout(graceTimerRef.current);
    };
  }, []);

  const notesByIndex = useMemo(() => {
    const map = new Map<number, ConstellationLoreNote>();
    for (const note of constellationNotes) {
      map.set(note.index, note);
    }
    return map;
  }, [constellationNotes]);

  const selectedConstellation =
    selectedIndex != null ? constellations[selectedIndex] : undefined;
  const selectedNote = selectedConstellation
    ? notesByIndex.get(selectedConstellation.index)
    : undefined;

  return (
    <div className="space-y-3">
      <div className="constellation-star-map-container relative w-full h-[240px] sm:h-[270px] p-4 rounded border border-white/10 bg-gradient-to-br from-[#131926]/90 to-[#0b0e16]/95 select-none overflow-visible">
      {/* Background Celestial Grid & Nebula Glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${elementGlow}, transparent 70%)`,
        }}
      />

      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
        {/* Constellation Connection Lines */}
        {STAR_COORDS.map((coord, idx) => {
          if (idx === 0) return null;
          const prevCoord = STAR_COORDS[idx - 1];
          const isLineActive = constellations[idx]?.unlocked;

          return (
            <g key={idx}>
              {isLineActive && (
                <line
                  x1={prevCoord.x}
                  y1={prevCoord.y}
                  x2={coord.x}
                  y2={coord.y}
                  stroke={elementColor}
                  strokeOpacity="0.28"
                  strokeWidth="2.2"
                />
              )}
              <line
                x1={prevCoord.x}
                y1={prevCoord.y}
                x2={coord.x}
                y2={coord.y}
                stroke={isLineActive ? elementColor : "rgba(255, 255, 255, 0.15)"}
                strokeWidth={isLineActive ? "0.8" : "0.5"}
                strokeDasharray={isLineActive ? undefined : "2 2"}
                className="transition-colors duration-500"
              />
              {/* Animated starlight pulse traveling along unlocked lines */}
              {isLineActive && (
                <circle r="0.8" fill="#fff" opacity="0.8">
                  <animateMotion
                    path={`M ${prevCoord.x} ${prevCoord.y} L ${coord.x} ${coord.y}`}
                    dur="3s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
            </g>
          );
        })}
      </svg>

      {/* Interactive Constellation Star Nodes */}
      {constellations.map((c, idx) => {
        const coord = STAR_COORDS[idx] ?? { x: (idx + 1) * 15, y: 50 };
        const isHovered = hoveredIndex === idx;
        const isSelected = selectedIndex === idx;
        const note = notesByIndex.get(c.index);
        const nodeTitle = note?.name || c.name || `Constellation 0${c.index}`;

        return (
          <button
            type="button"
            key={c.index}
            className={`constellation-star-node absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer z-10 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:scale-110 active:scale-95 bg-transparent border-0 p-0 ${
              isSelected ? "scale-110" : ""
            }`}
            style={{
              left: `${coord.x}%`,
              top: `${coord.y}%`,
            }}
            aria-label={`Inspect ${nodeTitle} (C${c.index})`}
            aria-pressed={isSelected}
            onClick={() => setSelectedIndex((prev) => (prev === idx ? null : idx))}
            onMouseEnter={() => showTooltip(idx)}
            onMouseLeave={hideTooltip}
            onFocus={() => showTooltip(idx)}
            onBlur={hideTooltip}
          >
            {/* Circular Glass Star Frame (opaque dark backing, zero nested backdrop-blur) */}
            <div
              className={`relative w-9 h-9 sm:w-11 sm:h-11 rounded-full border grid place-items-center transition-[transform,border-color,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                c.unlocked
                  ? "border-current bg-[#121927]"
                  : isSelected
                    ? "border-white/50 bg-[#121825] opacity-90"
                    : "border-white/15 bg-[#0b0e16]/90 opacity-60"
              }`}
              style={{
                color: c.unlocked ? elementColor : "#788496",
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full transition-opacity duration-200"
                style={{
                  boxShadow: `0 0 ${isSelected ? "20px" : "14px"} ${elementGlow}`,
                  opacity: isSelected || c.unlocked ? 1 : 0,
                }}
              />
              {c.icon ? (
                <div className="relative w-6 h-6 sm:w-7 sm:h-7 rounded-full overflow-hidden">
                  <Image
                    src={c.icon}
                    alt={nodeTitle}
                    fill
                    unoptimized
                    loading="lazy"
                    decoding="async"
                    sizes="28px"
                    className="object-contain p-0.5"
                  />
                </div>
              ) : (
                <span className="text-xs">✦</span>
              )}

              {/* Locked Overlay Icon */}
              {!c.unlocked && (
                <div className="absolute inset-0 bg-black/55 rounded-full grid place-items-center text-[#8e99a8]">
                  <Lock size={11} />
                </div>
              )}
            </div>

            {/* Badge Indicator */}
            <span
              className={`absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-mono font-bold px-1 rounded ${
                isSelected
                  ? "text-white underline underline-offset-2"
                  : c.unlocked
                    ? "text-[#f3dfbd]"
                    : "text-[#737e8e]"
              }`}
            >
              C{c.index}
            </span>

            {/* Hover Tooltip Card */}
            {isHovered && (
              <div
                className={`absolute left-1/2 -translate-x-1/2 w-48 p-2.5 rounded bg-[#101520] border border-[#c8a96e]/40 shadow-[0_12px_30px_rgba(0,0,0,0.85)] pointer-events-none z-50 text-center animate-in fade-in zoom-in-95 duration-150 ${
                  coord.y <= 45 ? "top-14" : "bottom-14"
                }`}
              >
                <span className="block text-[8px] font-bold tracking-widest text-[#c8a96e] uppercase">
                  CONSTELLATION 0{c.index}
                </span>
                <strong className="block text-xs text-[#edf0f5] mt-0.5 leading-snug">
                  {nodeTitle}
                </strong>
                <span
                  className="inline-block mt-1 text-[8px] font-semibold px-1.5 py-0.5 rounded border"
                  style={{
                    color: c.unlocked ? elementColor : "#8894a4",
                    borderColor: c.unlocked ? elementColor : "rgba(255,255,255,0.15)",
                  }}
                >
                  {c.unlocked ? `ACTIVATED (C${c.index})` : "LOCKED"}
                </span>
                <span className="block mt-1 text-[8px] text-[#7c8899]">
                  {isSelected ? "Click to collapse" : "Click to read passive"}
                </span>
              </div>
            )}
          </button>
        );
      })}
      </div>

      {/* Interactive Constellation Selector Strip & Detail Drawer */}
      <div className="rounded-lg border border-white/10 bg-[#0d121c]/85 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.07]">
          <div className="flex items-center gap-1" role="tablist" aria-label="Select constellation note">
            {constellations.map((c, idx) => {
              const selected = selectedIndex === idx;
              return (
                <button
                  key={c.index}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setSelectedIndex(idx)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-95 cursor-pointer ${
                    selected
                      ? "text-[#0b0f16]"
                      : c.unlocked
                        ? "text-[#f2e2be] bg-white/[0.06] hover:bg-white/15"
                        : "text-[#768294] hover:text-white"
                  }`}
                  style={selected ? { backgroundColor: elementColor } : undefined}
                >
                  C{c.index}
                </button>
              );
            })}
          </div>

          {selectedConstellation ? (
            <button
              type="button"
              onClick={() => setSelectedIndex(null)}
              className="text-[#788496] hover:text-white p-0.5 cursor-pointer"
              title="Collapse constellation notes"
              aria-label="Collapse constellation notes"
            >
              <X size={13} />
            </button>
          ) : (
            <span className="text-[9px] font-mono text-[#788496]">
              Select C1–C6 to inspect effects
            </span>
          )}
        </div>

        {selectedConstellation && (
          <div className="px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles size={13} style={{ color: elementColor }} className="shrink-0" />
                <strong className="text-xs font-semibold text-[#f1f3f7] truncate">
                  C{selectedConstellation.index} ·{" "}
                  {selectedNote?.name || selectedConstellation.name || `Constellation 0${selectedConstellation.index}`}
                </strong>
              </div>
              <span
                className="text-[9px] font-mono font-bold px-2 py-0.5 rounded border shrink-0"
                style={{
                  color: selectedConstellation.unlocked ? elementColor : "#8894a4",
                  borderColor: selectedConstellation.unlocked ? elementColor : "rgba(255,255,255,0.15)",
                }}
              >
                {selectedConstellation.unlocked ? "ACTIVATED" : "LOCKED"}
              </span>
            </div>

            {selectedNote?.description || selectedConstellation.description ? (
              <GenshinRichText
                text={selectedNote?.description || selectedConstellation.description || ""}
                accentColor={elementColor}
              />
            ) : notesLoading ? (
              <p className="text-[11px] text-[#7e899b]">Loading constellation effect...</p>
            ) : (
              <p className="text-[11px] text-[#7e899b]">
                Detailed constellation description is unavailable for this entry.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default React.memo(ConstellationStarMap);
