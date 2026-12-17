"use client";

import { useCallback, useSyncExternalStore } from "react";

export type FxMode = "full" | "lite" | "off";

const STORAGE_KEY = "astra_fx_mode_v1";
const listeners = new Set<() => void>();

function getDefaultFxMode(): FxMode {
  if (typeof window === "undefined") return "lite";
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reducedMotion) return "off";
  const finePointer = window.matchMedia?.("(pointer: fine)").matches;
  return finePointer ? "full" : "lite";
}

function readStoredFxMode(): FxMode {
  if (typeof window === "undefined") return "lite";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "full" || raw === "lite" || raw === "off") return raw;
  } catch {
    // ignore storage errors
  }
  return getDefaultFxMode();
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function setGlobalFxMode(mode: FxMode): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }
  listeners.forEach((cb) => cb());
}

export function useFxMode(): { fxMode: FxMode; cycleFxMode: () => void; setFxMode: (m: FxMode) => void } {
  const fxMode = useSyncExternalStore(subscribe, readStoredFxMode, () => "lite" as FxMode);

  const cycleFxMode = useCallback(() => {
    const next: FxMode = fxMode === "full" ? "lite" : fxMode === "lite" ? "off" : "full";
    setGlobalFxMode(next);
  }, [fxMode]);

  return { fxMode, cycleFxMode, setFxMode: setGlobalFxMode };
}
