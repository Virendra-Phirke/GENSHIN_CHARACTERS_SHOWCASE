export type ConstellationLoreNote = {
  index: number;
  name: string;
  description: string;
};

export type WeaponPassiveLoreNote = {
  name: string;
  passiveName: string;
  descriptions: string[];
};

export type CharacterLoreNotes = {
  avatarId: number;
  constellations: ConstellationLoreNote[];
  weapon: WeaponPassiveLoreNote | null;
};

export type RichTextSegment = {
  text: string;
  tone: "plain" | "gold" | "highlight";
};

const clientLoreCache = new Map<string, CharacterLoreNotes>();
const clientInFlight = new Map<string, Promise<CharacterLoreNotes>>();

function makeLoreKey(avatarId: number, weaponId?: number, weaponName?: string): string {
  return `${avatarId}:${weaponId ?? ""}:${(weaponName ?? "").trim().toLowerCase()}`;
}

/**
 * Fetches cached Constellation (C1-C6) and Weapon Passive (R1-R5) notes on demand.
 */
export async function fetchCharacterLoreNotes(
  params: {
    avatarId: number;
    weaponId?: number;
    weaponName?: string;
  },
  signal?: AbortSignal,
): Promise<CharacterLoreNotes> {
  const key = makeLoreKey(params.avatarId, params.weaponId, params.weaponName);
  const cached = clientLoreCache.get(key);
  if (cached) return cached;

  let pending = clientInFlight.get(key);
  if (!pending) {
    const query = new URLSearchParams({ avatarId: String(params.avatarId) });
    if (params.weaponId) query.set("weaponId", String(params.weaponId));
    if (params.weaponName) query.set("weaponName", params.weaponName);

    pending = fetch(`/api/lore?${query.toString()}`)
      .then(async (res) => {
        if (!res.ok) {
          return { avatarId: params.avatarId, constellations: [], weapon: null };
        }
        const rawText = await res.text();
        if (!rawText.trim()) {
          return { avatarId: params.avatarId, constellations: [], weapon: null };
        }
        try {
          const data = JSON.parse(rawText) as CharacterLoreNotes;
          clientLoreCache.set(key, data);
          return data;
        } catch {
          return { avatarId: params.avatarId, constellations: [], weapon: null };
        }
      })
      .finally(() => {
        clientInFlight.delete(key);
      });

    clientInFlight.set(key, pending);
  }

  if (!signal) return pending;

  return new Promise<CharacterLoreNotes>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    pending
      .then((res) => {
        signal.removeEventListener("abort", onAbort);
        resolve(res);
      })
      .catch((err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      });
  });
}

/**
 * Converts Genshin markup (`{LINK#...}`, `<color=#FFD780FF>...</color>`, `\n`)
 * into safe paragraph lines of styled segments with zero HTML injection.
 */
export function parseGenshinRichText(raw: string): RichTextSegment[][] {
  if (!raw) return [];

  const normalized = raw
    .replace(/\{LINK#[^}]+\}/g, "")
    .replace(/\{\/LINK\}/g, "")
    .replace(/\\n/g, "\n");

  const lines = normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const colorPattern = /<color=([^>]+)>([\s\S]*?)<\/color>/gi;

  return lines.map((line) => {
    const segments: RichTextSegment[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    colorPattern.lastIndex = 0;

    while ((match = colorPattern.exec(line)) !== null) {
      if (match.index > lastIndex) {
        const plainChunk = line.slice(lastIndex, match.index).replace(/<[^>]+>/g, "");
        if (plainChunk) segments.push({ text: plainChunk, tone: "plain" });
      }

      const hex = (match[1] || "").toUpperCase();
      const inner = (match[2] || "").replace(/<[^>]+>/g, "");
      if (inner) {
        const tone: RichTextSegment["tone"] = hex.includes("FFD780") ? "gold" : "highlight";
        segments.push({ text: inner, tone });
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < line.length) {
      const tail = line.slice(lastIndex).replace(/<[^>]+>/g, "");
      if (tail) segments.push({ text: tail, tone: "plain" });
    }

    return segments.length ? segments : [{ text: line.replace(/<[^>]+>/g, ""), tone: "plain" }];
  });
}
