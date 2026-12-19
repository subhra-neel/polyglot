"use server";

import { getLanguage } from "@/lib/language";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Saves the level a placement check recommends (also the tutor's level). */
export async function saveStartLevel(level: number): Promise<{ ok: boolean }> {
  if (!Number.isInteger(level) || level < 1 || level > 5) return { ok: false };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false };
  const { error } = await supabase.rpc("set_start_level", { p_level: level, p_language: await getLanguage() });
  if (error) {
    console.error("[placement]", error.message);
    return { ok: false };
  }
  return { ok: true };
}
