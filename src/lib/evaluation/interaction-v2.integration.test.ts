import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

// Opt-in live regression suite: use only a campaign and session created for this check.
const sessionPath = process.env["EVALUATION_TEST_SESSION"];
const campaignId = process.env["EVALUATION_TEST_CAMPAIGN"];
describe.skipIf(!sessionPath || !campaignId)("live interaction v2 server rules", () => {
  let db: ReturnType<typeof createClient<Database>>;
  let assignmentId: string;
  let sessionId: string;
  let scenarios: { id: string; code: string }[];
  beforeAll(async () => {
    const session = JSON.parse(readFileSync(sessionPath!, "utf8"));
    db = createClient<Database>(process.env["VITE_SUPABASE_URL"]!, process.env["VITE_SUPABASE_PUBLISHABLE_KEY"]!, {
      global: { headers: { Authorization: `Bearer ${session.access_token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const assignment = await db.from("evaluation_assignments").select("id").eq("campaign_id", campaignId!).eq("user_id", session.user_id).single();
    expect(assignment.error).toBeNull(); assignmentId = assignment.data!.id;
    const created = await db.from("evaluation_sessions").insert({ assignment_id: assignmentId }).select("id").single();
    expect(created.error).toBeNull(); sessionId = created.data!.id;
    const result = await db.from("evaluation_scenarios").select("id,code").eq("version", "interaction-v2");
    expect(result.error).toBeNull(); scenarios = result.data!;
    expect(scenarios).toHaveLength(13);
  });
  async function attempt(code: string) {
    const scenario = scenarios.find((s) => s.code === code)!;
    const result = await db.from("evaluation_attempts").insert({ session_id: sessionId, assignment_id: assignmentId, scenario_id: scenario.id, attempt_number: Math.floor(Date.now() / 1000), status: "in_progress" }).select("id").single();
    expect(result.error).toBeNull(); return result.data!.id as string;
  }
  for (const code of ["E1", "E2", "E3", "E4", "E5", "E6A", "E6B", "E7A", "E7B", "E8", "E9", "E10", "E11"]) {
    it(`${code}: no evidence means not assessed, never success or failure`, async () => {
      const id = await attempt(code);
      const result = await db.rpc("eval_finalize_attempt_v2", { _attempt_id: id });
      expect(result.error).toBeNull(); expect(result.data).toBe("not_assessed");
    });
  }
  it("E1 accepts keyboard engagement and all navigation clicks, rejects short hover and wrong routes", async () => {
    const id = await attempt("E1");
    const record = (target: string, interaction: string, duration: number, route: string) => db.rpc("eval_v2_record_interaction", {
      _attempt_id: id, _target_key: target, _interaction: interaction, _duration_ms: duration, _route_key: route, _input_modality: "keyboard",
    });
    expect((await record("dashboard.metric.active", "hover", 799, "dashboard")).error).not.toBeNull();
    expect((await record("dashboard.metric.active", "focus", 800, "profile")).error).not.toBeNull();
    expect((await record("dashboard.metric.active", "focus", 800, "dashboard")).error).toBeNull();
    for (const target of ["nav.credentials", "nav.applications", "nav.profile"]) expect((await record(target, "click", 0, "dashboard")).error).toBeNull();
    const result = await db.rpc("eval_finalize_attempt_v2", { _attempt_id: id });
    expect(result.error).toBeNull(); expect(result.data).toBe("verified_success");
  });
  it("participants cannot fabricate public blockchain completion", async () => {
    const result = await db.rpc("eval_v2_record_public_verification", { _token: "test-nonexistent-token" });
    expect(result.error).not.toBeNull();
  });
  it("participants cannot forge a server score", async () => {
    const id = await attempt("E2");
    const update = await db.from("evaluation_attempts").update({ outcome: "verified_success", outcome_source: "server_interaction_v2", auto_score_details: { fabricated: true } }).eq("id", id).select("outcome,auto_score_details").single();
    expect(update.error).toBeNull();
    expect(update.data!.outcome).toBe("not_assessed");
    expect(update.data!.auto_score_details).toBeNull();
  });
});