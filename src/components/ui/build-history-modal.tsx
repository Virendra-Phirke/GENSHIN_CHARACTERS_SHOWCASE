"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, History, Swords, X } from "lucide-react";
import type { ShowcaseCharacter } from "@/lib/types";
import { type BuildSnapshotRecord, readCharacterSnapshots } from "@/lib/showcase-db";
import { getCharacterTotalRV, scoreArtifact } from "@/lib/artifact-scoring";

interface BuildHistoryModalProps {
  uid: string;
  character: ShowcaseCharacter;
  elementAccent: string;
  isOpen: boolean;
  onClose: () => void;
}

const COMPARE_STAT_LABELS = [
  "HP",
  "ATK",
  "DEF",
  "CRIT Rate",
  "CRIT DMG",
  "Energy Recharge",
  "Elemental Mastery",
];

function getNumericStat(char: ShowcaseCharacter, label: string): number {
  const stat = char.stats.find((s) => s.label === label);
  if (!stat) return 0;
  if (typeof stat.rawValue === "number" && Number.isFinite(stat.rawValue)) {
    const isPercent = stat.value.includes("%");
    return isPercent && stat.rawValue < 10 ? stat.rawValue * 100 : stat.rawValue;
  }
  const parsed = parseFloat(stat.value.replace(/[%+,]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatStatDelta(delta: number, isPercent: boolean): string {
  const sign = delta > 0 ? "+" : "";
  if (isPercent) return `${sign}${delta.toFixed(1)}%`;
  return `${sign}${Math.round(delta).toLocaleString("en-US")}`;
}

export default function BuildHistoryModal({
  uid,
  character,
  elementAccent,
  isOpen,
  onClose,
}: BuildHistoryModalProps) {
  const [snapshots, setSnapshots] = useState<BuildSnapshotRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKey, setSelectedKey] = useState<string>("");

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const controller = new AbortController();

    async function loadAllSnapshots() {
      const [localList, remoteList] = await Promise.all([
        readCharacterSnapshots(uid, character.id).catch(() => [] as BuildSnapshotRecord[]),
        fetch(`/api/player/${uid}/character/${character.id}/snapshots`, {
          cache: "no-store",
          signal: controller.signal,
        })
          .then(async (res) => {
            if (!res.ok) return [] as BuildSnapshotRecord[];
            const data = (await res.json()) as { snapshots?: BuildSnapshotRecord[] };
            return Array.isArray(data.snapshots) ? data.snapshots : [];
          })
          .catch(() => [] as BuildSnapshotRecord[]),
      ]);

      if (!active) return;

      // Merge Neon + IndexedDB snapshots, deduplicating by buildHash
      const byHash = new Map<string, BuildSnapshotRecord>();
      for (const snap of [...remoteList, ...localList]) {
        if (!snap?.buildHash) continue;
        if (!byHash.has(snap.buildHash)) {
          byHash.set(snap.buildHash, snap);
        }
      }

      const merged = Array.from(byHash.values()).sort((a, b) =>
        b.capturedAt.localeCompare(a.capturedAt),
      );
      setSnapshots(merged);
      setSelectedKey(merged[0]?.snapshotKey ?? "");
      setLoading(false);
    }

    void loadAllSnapshots();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isOpen, uid, character.id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const selectedSnap = useMemo(
    () => snapshots.find((s) => s.snapshotKey === selectedKey) ?? snapshots[0],
    [snapshots, selectedKey],
  );

  const currentTotalRV = useMemo(() => getCharacterTotalRV(character), [character]);
  const prevTotalRV = useMemo(
    () => (selectedSnap ? getCharacterTotalRV(selectedSnap.character) : 0),
    [selectedSnap],
  );

  if (!isOpen || typeof document === "undefined") return null;

  const currentCV = Number(
    (
      character.critValue ??
      character.artifacts.reduce((sum, a) => sum + (a.critValue ?? 0), 0)
    ).toFixed(1),
  );
  const prevCV = selectedSnap
    ? Number(
        (
          selectedSnap.character.critValue ??
          selectedSnap.character.artifacts.reduce((sum, a) => sum + (a.critValue ?? 0), 0)
        ).toFixed(1),
      )
    : 0;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${character.name} Build History`}
      className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/85 p-4 sm:p-6 select-none animate-in fade-in duration-200 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl border border-white/10 bg-[#0b0f18] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#101624]">
          <div className="flex items-center gap-3">
            <div
              className="w-8 h-8 rounded-lg grid place-items-center border"
              style={{
                borderColor: `${elementAccent}55`,
                backgroundColor: `${elementAccent}18`,
                color: elementAccent,
              }}
            >
              <History className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#c8a96e]">
                INDEXEDDB SNAPSHOT DIFF
              </span>
              <h2 className="text-base font-semibold text-white">
                {character.name} · Build History & Comparison
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#929baa] hover:text-white bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 cursor-pointer"
            aria-label="Close build history"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 max-h-[78vh] overflow-y-auto space-y-5">
          {loading ? (
            <p className="text-xs text-[#929baa] py-8 text-center">Loading saved snapshots...</p>
          ) : !selectedSnap ? (
            <div className="py-10 px-4 text-center rounded-xl border border-white/10 bg-white/[0.02]">
              <History className="w-8 h-8 mx-auto mb-3 text-[#c8a96e]/70" />
              <h3 className="text-sm font-semibold text-white">No Previous Snapshots Yet</h3>
              <p className="text-xs text-[#929baa] max-w-md mx-auto mt-1.5 leading-relaxed">
                Whenever Enka detects an artifact, weapon, talent, constellation, or stat change for{" "}
                <strong className="text-[#e6e8ed]">{character.name}</strong>, the previous build is
                automatically saved here (up to 5 snapshots per character).
              </p>
            </div>
          ) : (
            <>
              {/* Snapshot Selector Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8c97a7] mr-1">
                  Compare Past Snapshot:
                </span>
                {snapshots.map((snap, idx) => {
                  const active = snap.snapshotKey === selectedSnap.snapshotKey;
                  const dateLabel = snap.capturedAt.slice(0, 16).replace("T", " ");
                  return (
                    <button
                      key={snap.snapshotKey}
                      type="button"
                      onClick={() => setSelectedKey(snap.snapshotKey)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                        active
                          ? "bg-[#c8a96e]/20 border-[#c8a96e] text-[#f4e2be]"
                          : "bg-white/[0.03] border-white/10 text-[#9aa5b5] hover:text-white"
                      }`}
                    >
                      #{idx + 1} · {dateLabel}
                    </button>
                  );
                })}
              </div>

              {/* Overview Banner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-white/10 bg-[#121826]">
                  <span className="text-[9px] font-mono uppercase text-[#8c97a7]">CRIT VALUE DELTA</span>
                  <div className="mt-1 flex items-baseline gap-2 font-mono">
                    <span className="text-xs text-[#9aa5b5]">{prevCV} CV</span>
                    <ArrowRight className="w-3 h-3 text-[#64748b]" />
                    <span className="text-sm font-bold text-white">{currentCV} CV</span>
                    {(() => {
                      const d = Number((currentCV - prevCV).toFixed(1));
                      if (d === 0) return <span className="text-[10px] text-[#788496]">0.0</span>;
                      return (
                        <span className={`text-xs font-bold ${d > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {d > 0 ? `+${d}` : d}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-white/10 bg-[#121826]">
                  <span className="text-[9px] font-mono uppercase text-[#8c97a7]">TOTAL ROLL VALUE (RV%)</span>
                  <div className="mt-1 flex items-baseline gap-2 font-mono">
                    <span className="text-xs text-[#9aa5b5]">{prevTotalRV}%</span>
                    <ArrowRight className="w-3 h-3 text-[#64748b]" />
                    <span className="text-sm font-bold text-white">{currentTotalRV}%</span>
                    {(() => {
                      const d = currentTotalRV - prevTotalRV;
                      if (d === 0) return <span className="text-[10px] text-[#788496]">0%</span>;
                      return (
                        <span className={`text-xs font-bold ${d > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {d > 0 ? `+${d}%` : `${d}%`}
                        </span>
                      );
                    })()}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-white/10 bg-[#121826]">
                  <span className="text-[9px] font-mono uppercase text-[#8c97a7] flex items-center gap-1">
                    <Swords className="w-3 h-3" /> WEAPON
                  </span>
                  <div className="mt-1 text-xs font-medium text-white truncate">
                    {selectedSnap.character.weapon?.name === character.weapon?.name ? (
                      <span>
                        {character.weapon?.name ?? "None"} · R{character.weapon?.refinement ?? 1} (Unchanged)
                      </span>
                    ) : (
                      <span>
                        <span className="text-[#9aa5b5]">{selectedSnap.character.weapon?.name ?? "None"}</span>
                        {" → "}
                        <strong className="text-[#c8a96e]">{character.weapon?.name ?? "None"}</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Stat-by-Stat Diff */}
              <div className="rounded-xl border border-white/10 bg-[#101522] p-4">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c8a96e] mb-3">
                  Combat Attribute Comparison
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {COMPARE_STAT_LABELS.map((label) => {
                    const prevStr = selectedSnap.character.stats.find((s) => s.label === label)?.value ?? "—";
                    const currStr = character.stats.find((s) => s.label === label)?.value ?? "—";
                    const prevNum = getNumericStat(selectedSnap.character, label);
                    const currNum = getNumericStat(character, label);
                    const isPercent = currStr.includes("%") || prevStr.includes("%");
                    const delta = currNum - prevNum;
                    const significant = Math.abs(delta) >= (isPercent ? 0.09 : 0.9);

                    return (
                      <div
                        key={label}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/[0.025] border border-white/5 text-xs"
                      >
                        <span className="text-[#9aa5b5]">{label}</span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="text-[#788496] text-[11px]">{prevStr}</span>
                          <ArrowRight className="w-3 h-3 text-[#475569]" />
                          <span className="text-white font-semibold">{currStr}</span>
                          {significant && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                delta > 0
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-rose-500/15 text-rose-300"
                              }`}
                            >
                              {formatStatDelta(delta, isPercent)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Artifact Slot Diff */}
              <div className="rounded-xl border border-white/10 bg-[#101522] p-4">
                <h3 className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#c8a96e] mb-3">
                  Artifact Slot Changes
                </h3>
                <div className="space-y-2">
                  {character.artifacts.map((currArt, idx) => {
                    const prevArt =
                      selectedSnap.character.artifacts.find((a) =>
                        currArt.slotKey ? a.slotKey === currArt.slotKey : a.slot === currArt.slot,
                      ) ?? selectedSnap.character.artifacts[idx];
                    const currScore = scoreArtifact(currArt);
                    const prevScore = prevArt ? scoreArtifact(prevArt) : undefined;
                    const rvDiff = prevScore ? currScore.rvPercent - prevScore.rvPercent : currScore.rvPercent;
                    const changedPiece =
                      !prevArt ||
                      prevArt.name !== currArt.name ||
                      prevArt.critValue !== currArt.critValue ||
                      prevArt.level !== currArt.level;

                    return (
                      <div
                        key={`${currArt.slot}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.025] border border-white/5 text-xs"
                      >
                        <div>
                          <span className="text-[10px] font-mono uppercase text-[#c8a96e] mr-2">
                            {currArt.slot}
                          </span>
                          <span className="text-white font-medium">{currArt.name ?? currArt.setName}</span>
                          {!changedPiece && (
                            <span className="ml-2 text-[10px] text-[#788496]">(Unchanged)</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          <span className="text-[#9aa5b5]">
                            {prevScore ? `${prevScore.critValue} CV · ${prevScore.rvPercent}%` : "—"}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[#475569]" />
                          <span className="text-white font-semibold">
                            {currScore.critValue} CV · {currScore.rvPercent}% RV
                          </span>
                          {rvDiff !== 0 && (
                            <span className={`text-[10px] font-bold ${rvDiff > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {rvDiff > 0 ? `+${rvDiff}%` : `${rvDiff}%`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
