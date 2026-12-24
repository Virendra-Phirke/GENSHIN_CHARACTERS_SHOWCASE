import assert from "node:assert/strict";
import { test } from "node:test";
import { getArtifactTotalCV, scoreArtifact, scoreSubstatRoll } from "../src/lib/artifact-scoring.ts";
import { computeCharacterBuildHash, sortShowcaseCharacters } from "../src/lib/build-hash.ts";
import { parseGenshinRichText } from "../src/lib/genshin-notes.ts";
import { isAllowedImageUrl } from "../src/lib/image-url.ts";
import type { ShowcaseArtifact, ShowcaseCharacter } from "../src/lib/types.ts";

test("scoreSubstatRoll & getArtifactTotalCV handle percent rolls and flat stats", () => {
  const critDmg = scoreSubstatRoll({ label: "CRIT DMG", value: "21.0%", rawValue: 21.0 }, 5);
  assert.equal(critDmg.useful, true);
  assert.equal(critDmg.pips, 3);
  assert.equal(critDmg.rvPercent, 270);

  const flatHp = scoreSubstatRoll({ label: "HP", value: "299", rawValue: 299 }, 5);
  assert.equal(flatHp.useful, false);

  const flower: ShowcaseArtifact = {
    slot: "Flower of Life",
    critValue: 28.4,
    substats: [
      { label: "CRIT Rate", value: "7.0%", rawValue: 7.0 },
      { label: "CRIT DMG", value: "14.4%", rawValue: 14.4 },
    ],
  };
  const plume: ShowcaseArtifact = {
    slot: "Plume of Death",
    critValue: 14.2,
    substats: [{ label: "CRIT DMG", value: "14.2%", rawValue: 14.2 }],
  };
  assert.equal(getArtifactTotalCV([flower, plume]), 42.6);
  assert.equal(scoreArtifact(flower).rvPercent > 0, true);
});

test("computeCharacterBuildHash changes when build changes and stays deterministic", () => {
  const base: ShowcaseCharacter = {
    id: 10000114,
    name: "Skirk",
    level: 90,
    artifacts: [],
    stats: [{ label: "ATK", value: "2,200" }],
    talents: [{ name: "Normal Attack", level: 9 }],
    constellations: [{ index: 1, unlocked: true }],
  };
  const hashA = computeCharacterBuildHash(base);
  const hashB = computeCharacterBuildHash({ ...base });
  const hashC = computeCharacterBuildHash({
    ...base,
    talents: [{ name: "Normal Attack", level: 10 }],
  });
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
});

test("sortShowcaseCharacters puts live slots in order ahead of archived builds", () => {
  const sorted = sortShowcaseCharacters([
    { id: 3, inCurrentShowcase: false, updatedAt: "2026-12-01T00:00:00Z" },
    { id: 2, inCurrentShowcase: true, showcaseSlotOrder: 1, updatedAt: "2026-11-01T00:00:00Z" },
    { id: 1, inCurrentShowcase: true, showcaseSlotOrder: 0, updatedAt: "2026-10-01T00:00:00Z" },
    { id: 4, inCurrentShowcase: false, updatedAt: "2026-12-10T00:00:00Z" },
  ]);
  assert.deepEqual(
    sorted.map((c) => c.id),
    [1, 2, 4, 3],
  );
});

test("parseGenshinRichText strips link tags and keeps safe styled segments", () => {
  const lines = parseGenshinRichText(
    "Boosts {LINK#N1}<color=#FFD780FF>Burst</color>{/LINK} by <color=#99FFFFFF>20%</color>.\\nSecond line.",
  );
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0], [
    { text: "Boosts ", tone: "plain" },
    { text: "Burst", tone: "gold" },
    { text: " by ", tone: "plain" },
    { text: "20%", tone: "highlight" },
    { text: ".", tone: "plain" },
  ]);
  assert.deepEqual(lines[1], [{ text: "Second line.", tone: "plain" }]);
});

test("isAllowedImageUrl blocks SSRF bypasses and allows official asset CDNs", () => {
  assert.equal(isAllowedImageUrl(new URL("https://static.nanoka.cc/assets/gi/a.webp")), true);
  assert.equal(isAllowedImageUrl(new URL("https://enka.network/ui/a.png")), true);
  assert.equal(isAllowedImageUrl(new URL("https://sub.enka.network/ui/a.png")), true);

  assert.equal(isAllowedImageUrl(new URL("https://evil-enka.network/ui/a.png")), false);
  assert.equal(isAllowedImageUrl(new URL("http://127.0.0.1/secret")), false);
  assert.equal(isAllowedImageUrl(new URL("http://localhost:3000/api")), false);
  assert.equal(isAllowedImageUrl(new URL("https://user:pass@enka.network/ui/a.png")), false);
  assert.equal(isAllowedImageUrl(new URL("ftp://enka.network/ui/a.png")), false);
});
