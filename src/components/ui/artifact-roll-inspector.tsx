"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, Star } from "lucide-react";
import type { ShowcaseArtifact } from "@/lib/types";
import { scoreArtifact } from "@/lib/artifact-scoring";

interface ArtifactRollInspectorProps {
  artifact: ShowcaseArtifact;
}

export default function ArtifactRollInspector({ artifact }: ArtifactRollInspectorProps) {
  const [showDetail, setShowDetail] = useState(false);

  const score = useMemo(() => scoreArtifact(artifact), [artifact]);

  return (
    <div className="artifact-inspector-wrapper mt-3 pt-2.5 border-t border-white/5 text-[9px] relative select-none">
      <div className="flex items-center justify-between gap-2">
        {/* Tier Badge + RV% */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-1.5 py-0.5 rounded border text-[8px] font-bold tracking-wider uppercase ${score.tierBorder} ${score.tierBg}`}
            style={{ color: score.tierColor }}
          >
            {score.tierLabel}
          </span>
          {score.rvPercent > 0 && (
            <span
              className="px-1.5 py-0.5 rounded border border-emerald-400/30 bg-emerald-400/10 text-[8px] font-mono font-bold text-emerald-300"
              title="Roll Value = sum of useful substats divided by max 5★ single roll"
            >
              {score.rvPercent}% RV
            </span>
          )}
        </div>

        {/* Substat Roll Upgrade Pips Reveal */}
        <button
          type="button"
          onClick={() => setShowDetail((prev) => !prev)}
          className="flex items-center gap-1.5 text-[#8894a4] hover:text-[#f1f3f7] transition-colors group cursor-pointer shrink-0"
          title="Click to reveal substat upgrade rolls & RV%"
        >
          <span className="text-[8px] font-mono">Rolls:</span>
          <div className="flex items-center gap-0.5">
            {score.substatDetails.slice(0, 4).map((sub, i) => {
              const isCrit = sub.label.includes("CRIT");
              return (
                <span
                  key={i}
                  className="inline-flex items-center"
                  title={`${sub.label}: ~${sub.pips} rolls (${sub.rvPercent}% RV)`}
                >
                  {Array.from({ length: sub.pips }, (_, p) => (
                    <span
                      key={p}
                      className={`inline-block w-1.5 h-1.5 rounded-full mr-0.5 transition-transform duration-150 group-hover:scale-125 ${
                        isCrit
                          ? "bg-[#e5c07b]"
                          : sub.useful
                            ? "bg-emerald-300/70"
                            : "bg-white/25"
                      }`}
                    />
                  ))}
                </span>
              );
            })}
          </div>
          <ChevronDown
            className={`w-3 h-3 text-[#788496] transition-transform duration-200 ${
              showDetail ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      {/* Expandable Substat Roll Inspector Breakdown Drawer */}
      {showDetail && (
        <div className="mt-2.5 pt-2 border-t border-white/10 space-y-1.5 animate-in fade-in zoom-in-95 duration-150 bg-black/30 p-2 rounded-lg">
          <div className="flex items-center justify-between text-[8px] font-mono text-[#8b97a8] pb-1 border-b border-white/5">
            <span>UPGRADE ROLL BREAKDOWN</span>
            <span className="text-[#c8a96e] font-bold">
              {score.rvPercent}% RV · {score.efficiency}% Max
            </span>
          </div>

          {score.substatDetails.map((sub, idx) => {
            const isCrit = sub.label.includes("CRIT");
            return (
              <div
                key={idx}
                className="flex items-center justify-between text-[9px] py-0.5 gap-2"
              >
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={
                      isCrit
                        ? "text-[#f4e0be] font-medium"
                        : sub.useful
                          ? "text-emerald-200/90 font-medium"
                          : "text-[#8390a2]"
                    }
                  >
                    {sub.label}
                  </span>
                  <span className="text-[8px] text-[#788496]">({sub.quality})</span>
                </div>

                <div className="flex items-center gap-1.5 font-mono shrink-0">
                  {sub.useful && (
                    <span className="text-[8px] text-emerald-300/80">{sub.rvPercent}%</span>
                  )}
                  <span className="text-white font-semibold">+{sub.value}</span>
                  <div className="flex items-center text-[#c8a96e]">
                    {Array.from({ length: sub.pips }, (_, starIdx) => (
                      <Star key={starIdx} className="w-2.5 h-2.5 fill-current" />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
