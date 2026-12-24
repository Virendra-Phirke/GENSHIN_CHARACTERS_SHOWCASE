"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Database,
  Download,
  RefreshCw,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
} from "lucide-react";
import { SHOWCASE_UID } from "@/lib/constants";
import {
  clearLocalArchive,
  exportArchiveJson,
  importArchiveJson,
  readArchivedShowcase,
} from "@/lib/showcase-db";
import { loadShowcaseWithArchive } from "@/lib/showcase-sync";
import { type FxMode, useFxMode } from "@/lib/fx-mode";
import {
  readCarouselConfig,
  resetCarouselConfig,
  saveCarouselConfig,
} from "@/lib/carousel-config";
import CarouselCustomizer, {
  type CarouselCustomConfig,
  DEFAULT_CAROUSEL_CONFIG,
} from "@/components/ui/carousel-customizer";
import type { PlayerShowcase } from "@/lib/types";

type Notice = {
  tone: "ok" | "error";
  text: string;
};

export default function ConfigPageClient() {
  const [summary, setSummary] = useState<PlayerShowcase | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [busyAction, setBusyAction] = useState<"import" | "export" | "sync" | "clear" | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [carouselConfig, setCarouselConfig] = useState<CarouselCustomConfig>(DEFAULT_CAROUSEL_CONFIG);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { fxMode, setFxMode } = useFxMode();

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setCarouselConfig(readCarouselConfig());
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    let active = true;
    readArchivedShowcase(SHOWCASE_UID)
      .then((archived) => {
        if (active) setSummary(archived);
      })
      .catch(() => {
        if (active) setSummary(null);
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleImportFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setBusyAction("import");
    setNotice(null);
    try {
      const text = await file.text();
      const { showcase, imported } = await importArchiveJson(text, SHOWCASE_UID);
      setSummary(showcase);
      setNotice({
        tone: "ok",
        text: `Imported ${imported} character${imported === 1 ? "" : "s"} from ${file.name}.`,
      });
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to import JSON backup.",
      });
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      await handleImportFile(file);
    },
    [handleImportFile],
  );

  const handleDrop = useCallback(
    async (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      setIsDragging(false);
      const file = event.dataTransfer.files?.[0];
      await handleImportFile(file);
    },
    [handleImportFile],
  );

  const handleExport = useCallback(async () => {
    setBusyAction("export");
    setNotice(null);
    try {
      const json = await exportArchiveJson(SHOWCASE_UID);
      if (!json) {
        setNotice({ tone: "error", text: "No local archived characters found to export." });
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
      setNotice({ tone: "ok", text: "Exported archive backup (.json)." });
    } catch {
      setNotice({ tone: "error", text: "Could not export archive backup." });
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleSync = useCallback(async () => {
    setBusyAction("sync");
    setNotice(null);
    try {
      const result = await loadShowcaseWithArchive(SHOWCASE_UID);
      setSummary(result.showcase);
      if (result.warning) {
        setNotice({ tone: "error", text: result.warning });
      } else {
        setNotice({
          tone: "ok",
          text: `Synced ${result.showcase.characters.length} characters (+${result.added} new, ${result.updated} updated).`,
        });
      }
    } catch (err) {
      setNotice({
        tone: "error",
        text: err instanceof Error ? err.message : "Sync failed.",
      });
    } finally {
      setBusyAction(null);
    }
  }, []);

  const handleClearCache = useCallback(async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setBusyAction("clear");
    setConfirmClear(false);
    setNotice(null);
    try {
      await clearLocalArchive(SHOWCASE_UID);
      setSummary(null);
      setNotice({
        tone: "ok",
        text: "Cleared local IndexedDB cache. Neon Postgres records are untouched.",
      });
    } catch {
      setNotice({ tone: "error", text: "Could not clear local cache." });
    } finally {
      setBusyAction(null);
    }
  }, [confirmClear]);

  const handleCarouselConfigChange = useCallback((nextConfig: CarouselCustomConfig) => {
    setCarouselConfig(nextConfig);
    saveCarouselConfig(nextConfig);
  }, []);

  const handleResetCarousel = useCallback(() => {
    setCarouselConfig(DEFAULT_CAROUSEL_CONFIG);
    resetCarouselConfig();
    setNotice({ tone: "ok", text: "Carousel settings reset to default." });
  }, []);

  const totalChars = summary?.characters.length ?? 0;
  const liveChars = summary?.liveCharacterIds?.length ?? 0;
  const archivedChars = Math.max(0, totalChars - liveChars);

  return (
    <div className="min-h-screen bg-[#0a0e16] text-[#e6e8ed] px-4 sm:px-8 pb-16">
      <header className="max-w-5xl mx-auto h-20 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border border-[#c8a96e] rotate-45 grid place-items-center">
            <span className="w-2 h-2 bg-[#c8a96e]" />
          </div>
          <span className="tracking-[0.25em] text-sm font-bold">
            ASTRA<span className="text-[#c8a96e]">.</span>
          </span>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#788496] ml-1">
            CONFIG
          </span>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs text-[#d8dde6] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97]"
        >
          <ArrowLeft size={14} /> Showcase
        </Link>
      </header>

      <main className="max-w-5xl mx-auto pt-8 space-y-6">
        <div>
          <span className="text-[10px] font-mono font-bold tracking-[0.2em] text-[#c8a96e] uppercase">
            UID {SHOWCASE_UID}
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-[#f3f5f9] mt-1">
            Archive & Display Config
          </h1>
          <p className="text-xs text-[#8f9bad] mt-1">
            Manage JSON backups, local IndexedDB cache, sync, and display preferences.
          </p>
        </div>

        {notice && (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={`px-4 py-3 rounded-xl border text-xs flex items-center gap-2 ${
              notice.tone === "ok"
                ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-200"
                : "bg-rose-500/10 border-rose-400/30 text-rose-200"
            }`}
          >
            {notice.tone === "ok" && <Check size={14} className="shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Section 1: JSON Upload & Export */}
        <section className="rounded-2xl border border-white/10 bg-[#101624] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-semibold text-[#f1f3f7] flex items-center gap-2">
                <Upload size={15} className="text-[#c8a96e]" /> JSON Archive Backup
              </h2>
              <p className="text-[11px] text-[#8894a4] mt-0.5">
                Import or export `.json` archive bundles (5 MB max, UID-checked).
              </p>
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-medium text-[#edf0f5] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
            >
              <Download size={13} className="text-[#c8a96e]" />
              {busyAction === "export" ? "Exporting..." : "Export JSON"}
            </button>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border border-dashed px-6 py-8 text-center transition-[background-color,border-color] duration-150 cursor-pointer ${
              isDragging
                ? "border-[#c8a96e] bg-[#c8a96e]/10"
                : "border-white/20 bg-white/[0.02] hover:border-white/35 hover:bg-white/[0.04]"
            }`}
          >
            <Upload size={22} className="mx-auto text-[#c8a96e] mb-2" />
            <p className="text-xs font-medium text-[#e6e8ed]">
              {busyAction === "import"
                ? "Importing JSON backup..."
                : "Drop a JSON backup file here, or click to browse"}
            </p>
            <p className="text-[10px] text-[#788496] mt-1">
              Accepts exported Astra archive files for UID {SHOWCASE_UID}
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </section>

        {/* Section 2: Local Cache & Sync */}
        <section className="rounded-2xl border border-white/10 bg-[#101624] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#f1f3f7] flex items-center gap-2">
              <Database size={15} className="text-[#c8a96e]" /> Local Cache & Sync
            </h2>
            <p className="text-[11px] text-[#8894a4] mt-0.5">
              IndexedDB summary for this browser. Clearing cache does not delete Neon Postgres data.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
              <span className="block text-[9px] font-mono uppercase text-[#7f8a9c]">Total</span>
              <strong className="text-base font-semibold text-white">
                {loadingSummary ? "—" : totalChars}
              </strong>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
              <span className="block text-[9px] font-mono uppercase text-[#7f8a9c]">Live</span>
              <strong className="text-base font-semibold text-emerald-300">
                {loadingSummary ? "—" : liveChars}
              </strong>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
              <span className="block text-[9px] font-mono uppercase text-[#7f8a9c]">Archived</span>
              <strong className="text-base font-semibold text-[#c8a96e]">
                {loadingSummary ? "—" : archivedChars}
              </strong>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
              <span className="block text-[9px] font-mono uppercase text-[#7f8a9c]">Last Sync</span>
              <strong className="text-xs font-mono font-semibold text-[#d8dde6] block mt-1">
                {summary?.fetchedAt ? summary.fetchedAt.slice(0, 10) : "—"}
              </strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSync}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#c8a96e]/20 hover:bg-[#c8a96e]/30 border border-[#c8a96e]/40 text-xs font-semibold text-[#f2e2be] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={13} className={busyAction === "sync" ? "animate-spin" : ""} />
              {busyAction === "sync" ? "Syncing..." : "Sync Enka Now"}
            </button>

            <button
              type="button"
              onClick={handleClearCache}
              disabled={busyAction !== null}
              onBlur={() => setConfirmClear(false)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition-[transform,background-color,border-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] disabled:opacity-50 cursor-pointer ${
                confirmClear
                  ? "bg-rose-500/20 border-rose-400/50 text-rose-200"
                  : "bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-[#b0b7c6] hover:text-white"
              }`}
            >
              <Trash2 size={13} />
              {busyAction === "clear"
                ? "Clearing..."
                : confirmClear
                  ? "Click again to confirm"
                  : "Clear Local Cache"}
            </button>
          </div>
        </section>

        {/* Section 3: Display & Carousel Preferences */}
        <section className="rounded-2xl border border-white/10 bg-[#101624] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#f1f3f7] flex items-center gap-2">
              <Sliders size={15} className="text-[#c8a96e]" /> Display Preferences
            </h2>
            <p className="text-[11px] text-[#8894a4] mt-0.5">
              Saved locally in this browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div>
              <span className="block text-xs font-medium text-[#e6e8ed]">Visual Effects Mode</span>
              <span className="block text-[10px] text-[#7f8a9c]">
                Controls ambient canvas particles and WebGL glow cursor.
              </span>
            </div>

            <div className="flex items-center p-0.5 rounded-xl bg-black/40 border border-white/10 gap-0.5">
              {(["full", "lite", "off"] as FxMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setFxMode(mode);
                    setNotice({ tone: "ok", text: `FX mode set to ${mode.toUpperCase()}.` });
                  }}
                  className={`px-3 py-1 rounded-lg text-[11px] font-mono uppercase font-semibold transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-95 cursor-pointer ${
                    fxMode === mode
                      ? "bg-[#c8a96e] text-[#0b0f16]"
                      : "text-[#8e99a8] hover:text-white"
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/[0.07]">
            <div>
              <span className="block text-xs font-medium text-[#e6e8ed]">3D Carousel Layout</span>
              <span className="block text-[10px] text-[#7f8a9c]">
                Customize orbit angle, speed, spacing, perspective, and borders.
              </span>
            </div>

            <button
              type="button"
              onClick={handleResetCarousel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs text-[#d8dde6] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw size={13} className="text-[#c8a96e]" /> Reset Carousel
            </button>
          </div>
        </section>

        {/* Section 4: Full 3D Carousel Customizer */}
        <section>
          <CarouselCustomizer
            config={carouselConfig}
            onChange={handleCarouselConfigChange}
            onReset={handleResetCarousel}
          />
        </section>
      </main>
    </div>
  );
}
