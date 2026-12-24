import {
  markLiveShowcaseEmpty,
  mergeLiveShowcase,
  readArchivedShowcase,
} from "@/lib/showcase-db";
import type { PlayerApiError, PlayerShowcase } from "@/lib/types";

export type ShowcaseSyncResult = {
  showcase: PlayerShowcase;
  source: "live" | "cache";
  added: number;
  updated: number;
  warning?: string;
};

export type LoadShowcaseOptions = {
  signal?: AbortSignal;
  onCachedData?: (cachedShowcase: PlayerShowcase) => void;
};

/**
 * Loads a UID's showcase using a cache-first + live Enka merge strategy:
 * 1. Hydrates immediately from IndexedDB if stored characters exist.
 * 2. Fetches live Enka showcase data and merges new/updated builds into IndexedDB.
 * 3. Falls back safely to the IndexedDB archive if Enka rate-limits, times out, or is cleared.
 */
export async function loadShowcaseWithArchive(
  uid: string,
  options: LoadShowcaseOptions = {},
): Promise<ShowcaseSyncResult> {
  const { signal, onCachedData } = options;

  const cached = await readArchivedShowcase(uid);
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  if (cached) {
    onCachedData?.(cached);
  }

  try {
    const response = await fetch(`/api/player/${uid}`, {
      cache: "no-store",
      signal,
    });
    const rawText = await response.text();
    let data: unknown = null;
    if (rawText.trim()) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = null;
      }
    }

    if (!data || typeof data !== "object") {
      if (cached) {
        return {
          showcase: cached,
          source: "cache",
          added: 0,
          updated: 0,
          warning: `Live sync returned an empty/invalid response (HTTP ${response.status}); showing archived builds.`,
        };
      }
      throw new Error(
        `Showcase service returned an empty or invalid response (HTTP ${response.status}). Please try again.`,
      );
    }

    if (!response.ok) {
      const failure = data as PlayerApiError;
      if (failure.code === "EMPTY_SHOWCASE" && cached) {
        const preserved = (await markLiveShowcaseEmpty(uid)) ?? cached;
        return {
          showcase: preserved,
          source: "cache",
          added: 0,
          updated: 0,
          warning: failure.error || "Live Enka showcase is currently empty; showing archived builds.",
        };
      }
      if (cached) {
        return {
          showcase: cached,
          source: "cache",
          added: 0,
          updated: 0,
          warning: failure.error || "Using archived builds while Enka is unreachable.",
        };
      }
      throw new Error(failure.error || "We couldn't load this showcase.");
    }

    const liveShowcase = data as PlayerShowcase;
    try {
      const merged = await mergeLiveShowcase(liveShowcase);
      return {
        showcase: merged.showcase,
        source: "live",
        added: merged.added,
        updated: merged.updated,
      };
    } catch {
      // If IndexedDB write fails (e.g. private browsing quota), still show live Enka data
      return {
        showcase: liveShowcase,
        source: "live",
        added: 0,
        updated: 0,
      };
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    if (cached) {
      return {
        showcase: cached,
        source: "cache",
        added: 0,
        updated: 0,
        warning: err instanceof Error ? err.message : "Showing archived builds (offline).",
      };
    }
    throw err;
  }
}
