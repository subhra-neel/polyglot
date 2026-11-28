import type { Metadata } from "next";
import { Suspense } from "react";
import { PlacementCheck } from "@/components/placement-check";
import { ListSkeleton } from "@/components/screen";
import { SetupNotice } from "@/components/setup-notice";
import { getCurrentUser } from "@/lib/auth";
import { ContentUnavailableError, getSentenceLibrary } from "@/lib/lessons";
import { buildPlacement } from "@/lib/placement";
import { freshSeed, seeded } from "@/lib/unit-check";

export const metadata: Metadata = { title: "Placement check" };

async function Check() {
  await getCurrentUser();
  let rows;
  try {
    rows = await getSentenceLibrary();
  } catch (error) {
    if (error instanceof ContentUnavailableError) return <SetupNotice detail={error.message} />;
    throw error;
  }
  if (rows === null) {
    return <SetupNotice detail="The placement check needs a database update: run supabase/migrations/0006_path_and_library.sql." />;
  }
  const levels = buildPlacement(
    rows.map((r) => ({
      id: r.id,
      roman: r.roman,
      meaning: r.meaning,
      why: null,
      tokens: [],
      variants: [],
      audio: null,
      level: r.level,
      unit: r.unit_slug,
    })),
    seeded(freshSeed()),
  );
  return <PlacementCheck levels={levels} />;
}

export default function PlacementPage() {
  return (
    <Suspense fallback={<ListSkeleton rows={3} />}>
      <Check />
    </Suspense>
  );
}
