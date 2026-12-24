import {
  type CarouselCustomConfig,
  DEFAULT_CAROUSEL_CONFIG,
} from "@/components/ui/carousel-customizer";

export const CAROUSEL_STORAGE_KEY = "genshin_carousel_custom_config_v10";

const LEGACY_KEYS = [
  "genshin_carousel_custom_config_v1",
  "genshin_carousel_custom_config_v2",
  "genshin_carousel_custom_config_v3",
  "genshin_carousel_custom_config_v4",
  "genshin_carousel_custom_config_v5",
  "genshin_carousel_custom_config_v6",
  "genshin_carousel_custom_config_v7",
  "genshin_carousel_custom_config_v8",
  "genshin_carousel_custom_config_v9",
];

export function readCarouselConfig(): CarouselCustomConfig {
  if (typeof window === "undefined") return DEFAULT_CAROUSEL_CONFIG;
  try {
    for (const oldKey of LEGACY_KEYS) {
      window.localStorage.removeItem(oldKey);
    }
    const saved = window.localStorage.getItem(CAROUSEL_STORAGE_KEY);
    if (!saved) return DEFAULT_CAROUSEL_CONFIG;

    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return DEFAULT_CAROUSEL_CONFIG;
    }

    const record = parsed as Record<string, unknown>;
    const merged: CarouselCustomConfig = { ...DEFAULT_CAROUSEL_CONFIG };
    for (const key of Object.keys(DEFAULT_CAROUSEL_CONFIG) as Array<keyof CarouselCustomConfig>) {
      const val = record[key];
      if (typeof val === typeof DEFAULT_CAROUSEL_CONFIG[key]) {
        (merged as unknown as Record<string, unknown>)[key] = val;
      }
    }
    if (merged.autoplay === "none") merged.autoplay = "drift";
    if (typeof merged.speed !== "number" || merged.speed < 1) merged.speed = DEFAULT_CAROUSEL_CONFIG.speed;
    return merged;
  } catch {
    return DEFAULT_CAROUSEL_CONFIG;
  }
}

export function saveCarouselConfig(config: CarouselCustomConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function resetCarouselConfig(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(CAROUSEL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
