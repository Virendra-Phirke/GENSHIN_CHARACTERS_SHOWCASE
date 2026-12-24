"use client";

import React, { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import type { WeaponPassiveLoreNote } from "@/lib/genshin-notes";
import GenshinRichText from "@/components/ui/genshin-rich-text";

interface WeaponPassiveNotesProps {
  equippedRefinement?: number;
  weaponNote: WeaponPassiveLoreNote | null;
  loading?: boolean;
  accentColor?: string;
}

function WeaponPassiveNotes({
  equippedRefinement = 1,
  weaponNote,
  loading = false,
  accentColor = "#c8a96e",
}: WeaponPassiveNotesProps) {
  const clampedEquipped = Math.min(Math.max(equippedRefinement, 1), 5);
  const [previewRank, setPreviewRank] = useState<number>(clampedEquipped);
  const [expanded, setExpanded] = useState(true);

  if (loading && !weaponNote) {
    return (
      <div className="mt-3 px-3.5 py-3 rounded-lg border border-white/10 bg-[#0d121c]/80 text-[11px] text-[#7e899b]">
        Loading weapon passive notes...
      </div>
    );
  }

  if (!weaponNote || !weaponNote.descriptions.length) {
    return null;
  }

  const maxRank = weaponNote.descriptions.length;
  const activeRank = Math.min(Math.max(previewRank, 1), maxRank);
  const activeDescription = weaponNote.descriptions[activeRank - 1] ?? weaponNote.descriptions[0];
  const isEquippedRank = activeRank === clampedEquipped;

  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-[#0d121c]/85 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.07]">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2 text-left min-w-0 cursor-pointer group active:scale-[0.985] transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
          aria-expanded={expanded}
        >
          <BookOpen size={13} style={{ color: accentColor }} className="shrink-0" />
          <div className="min-w-0">
            <span className="block text-[8px] font-mono font-bold uppercase tracking-[0.16em] text-[#8592a4]">
              WEAPON PASSIVE
            </span>
            <strong className="block text-xs font-semibold text-[#f1f3f7] truncate group-hover:text-white">
              {weaponNote.passiveName}
            </strong>
          </div>
          <ChevronDown
            size={14}
            className={`text-[#788496] transition-transform duration-200 shrink-0 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Interactive R1-R5 Refinement Comparator */}
        <div
          className="flex items-center gap-1 bg-black/40 p-0.5 rounded-md border border-white/10"
          role="group"
          aria-label="Compare weapon refinement passive"
        >
          {weaponNote.descriptions.map((_, idx) => {
            const rank = idx + 1;
            const selected = rank === activeRank;
            const equipped = rank === clampedEquipped;
            return (
              <button
                key={rank}
                type="button"
                onClick={() => {
                  setPreviewRank(rank);
                  if (!expanded) setExpanded(true);
                }}
                title={equipped ? `R${rank} (Equipped)` : `Preview R${rank}`}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-95 cursor-pointer ${
                  selected
                    ? "text-[#0b0f16]"
                    : equipped
                      ? "text-[#f2e2be] bg-white/[0.06] hover:bg-white/15"
                      : "text-[#7d8898] hover:text-white"
                }`}
                style={selected ? { backgroundColor: accentColor } : undefined}
              >
                R{rank}
              </button>
            );
          })}
        </div>
      </div>

      {expanded && (
        <div className="px-3.5 py-3 space-y-2">
          <div className="flex items-center justify-between text-[9px] font-mono text-[#7d8898]">
            <span>
              Viewing <strong className="text-[#edf0f5]">Refinement {activeRank}</strong>
            </span>
            <span
              className={
                isEquippedRank
                  ? "text-emerald-300 font-semibold"
                  : "text-amber-300/90 font-semibold"
              }
            >
              {isEquippedRank ? `Equipped (R${clampedEquipped})` : `Previewing (Equipped: R${clampedEquipped})`}
            </span>
          </div>
          <GenshinRichText text={activeDescription} accentColor={accentColor} />
        </div>
      )}
    </div>
  );
}

export default React.memo(WeaponPassiveNotes);
