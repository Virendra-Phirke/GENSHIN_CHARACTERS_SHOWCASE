export const SHOWCASE_UID = "892583803";

export type ElementTheme = {
  name: string;
  accent: string;
  wash: string;
  glow: string;
  particles: string[];
};

export const DEFAULT_ELEMENT_THEME: ElementTheme = {
  name: "Genshin",
  accent: "#c8a96e",
  wash: "rgba(200,169,110,.12)",
  glow: "rgba(200,169,110,.35)",
  particles: ["#c8a96e", "#ffffff", "#f2e2be"],
};

export const ELEMENT_THEMES: Record<string, ElementTheme> = {
  Cryo: {
    name: "Cryo",
    accent: "#9ed8e9",
    wash: "rgba(158,216,233,.12)",
    glow: "rgba(158,216,233,.38)",
    particles: ["#c5ecf8", "#9ed8e9", "#e2f6fd", "#72b9d2"],
  },
  Hydro: {
    name: "Hydro",
    accent: "#78bce9",
    wash: "rgba(120,188,233,.12)",
    glow: "rgba(120,188,233,.38)",
    particles: ["#78bce9", "#3b82f6", "#a5d8ff", "#60a5fa"],
  },
  Pyro: {
    name: "Pyro",
    accent: "#ef866d",
    wash: "rgba(239,134,109,.12)",
    glow: "rgba(239,134,109,.38)",
    particles: ["#ef866d", "#f97316", "#fca5a5", "#ffedd5"],
  },
  Electro: {
    name: "Electro",
    accent: "#b99be9",
    wash: "rgba(185,155,233,.12)",
    glow: "rgba(185,155,233,.38)",
    particles: ["#b99be9", "#a855f7", "#e9d5ff", "#c084fc"],
  },
  Anemo: {
    name: "Anemo",
    accent: "#82d0b4",
    wash: "rgba(130,208,180,.12)",
    glow: "rgba(130,208,180,.38)",
    particles: ["#82d0b4", "#34d399", "#a7f3d0", "#6ee7b7"],
  },
  Geo: {
    name: "Geo",
    accent: "#e5bc75",
    wash: "rgba(229,188,117,.12)",
    glow: "rgba(229,188,117,.38)",
    particles: ["#e5bc75", "#f59e0b", "#fde68a", "#d97706"],
  },
  Dendro: {
    name: "Dendro",
    accent: "#a8c878",
    wash: "rgba(168,200,120,.12)",
    glow: "rgba(168,200,120,.38)",
    particles: ["#a8c878", "#84cc16", "#d9f99d", "#4ade80"],
  },
};
