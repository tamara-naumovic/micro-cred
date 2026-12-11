import { INTERACTION_INSTRUCTIONS } from "./instructions";
import { supabase } from "@/integrations/supabase/client";
import { availableScenarioVersions, loadScenarioVersion, INTERACTION_V2_SCENARIO_VERSION } from "./logic";

const db = supabase as any;

/** Shared by participant lists and admin reporting so both resolve the same IDs. */
export function loadEarnerScenarios<T>(version: string | null | undefined): Promise<T[]> {
  return loadScenarioVersion<T>(version, async (requested) => {
    const { data, error } = await db.from("evaluation_scenarios").select("*")
      .eq("role", "earner").eq("version", requested).order("sort_order");
    if (error) throw error;
    if (requested === INTERACTION_V2_SCENARIO_VERSION && !data?.length) throw new Error("Evaluation v2 scenarios are unavailable");
    return requested === INTERACTION_V2_SCENARIO_VERSION
      ? (data ?? []).map((row: { code: string }) => ({ ...row, ...INTERACTION_INSTRUCTIONS[row.code] }))
      : data ?? [];
  });
}

export async function loadEarnerScenarioVersions(): Promise<string[]> {
  const { data, error } = await db.from("evaluation_scenarios").select("version").eq("role", "earner");
  if (error) throw error;
  return availableScenarioVersions((data ?? []).filter((row: { version: string }) => row.version !== INTERACTION_V2_SCENARIO_VERSION));
}