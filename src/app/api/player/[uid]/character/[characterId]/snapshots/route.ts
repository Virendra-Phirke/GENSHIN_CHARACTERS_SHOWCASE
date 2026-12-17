import { NextResponse } from "next/server";
import { SHOWCASE_UID } from "@/lib/constants";
import { isNeonConfigured } from "@/db";
import { readCharacterSnapshotsFromNeon } from "@/lib/neon-archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ uid: string; characterId: string }> },
) {
  const { uid, characterId } = await params;
  const parsedId = Number(characterId);

  if (
    uid !== SHOWCASE_UID ||
    !/^\d{1,10}$/.test(characterId) ||
    !Number.isSafeInteger(parsedId) ||
    parsedId <= 0
  ) {
    return NextResponse.json({ snapshots: [] }, { status: 400 });
  }

  if (!isNeonConfigured()) {
    return NextResponse.json({ snapshots: [], storage: "indexeddb-only" });
  }

  try {
    const snapshots = await readCharacterSnapshotsFromNeon(uid, parsedId);
    return NextResponse.json({ snapshots, storage: "neon" });
  } catch (err) {
    console.error("Failed to fetch snapshots from Neon DB:", err);
    return NextResponse.json({ snapshots: [], storage: "error" });
  }
}
