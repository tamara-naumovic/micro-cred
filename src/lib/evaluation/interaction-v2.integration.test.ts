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
  let attemptNumber = Math.floor(Date.now() / 1000);
  async function attempt(code: string) {
    const scenario = scenarios.find((s) => s.code === code)!;
    const result = await db.from("evaluation_attempts").insert({ session_id: sessionId, assignment_id: assignmentId, scenario_id: scenario.id, attempt_number: ++attemptNumber, status: "in_progress" }).select("id").single();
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
    const synced = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    expect(synced.error).toBeNull();
    expect(synced.data).toMatchObject({ status: "completed", outcome: "verified_success" });
    const first = await db.from("evaluation_attempts").select("ended_at,active_duration_ms").eq("id", id).single();
    await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    const second = await db.from("evaluation_attempts").select("ended_at,active_duration_ms").eq("id", id).single();
    expect(second.data).toEqual(first.data);
    const events = await db.from("evaluation_events").select("id").eq("attempt_id", id).eq("event_type", "scenario_completed");
    expect(events.data).toHaveLength(1);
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
  it("E3 cannot finish without a saved application", async () => {
    const id = await attempt("E3");
    const result = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ status: "in_progress", outcome: "not_assessed" });
  });
  it("skipped attempts are never automatically completed", async () => {
    const id = await attempt("E1");
    await db.from("evaluation_attempts").update({ status: "skipped" }).eq("id", id);
    const result = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ status: "skipped" });
  });
  it("manual pause prevents completion until the attempt resumes", async () => {
    const id = await attempt("E1");
    for (const target of ["dashboard.metric.active", "nav.credentials", "nav.applications", "nav.profile"]) {
      const result = await db.rpc("eval_v2_record_interaction", { _attempt_id: id, _target_key: target, _interaction: target.startsWith("dashboard") ? "focus" : "click", _duration_ms: target.startsWith("dashboard") ? 800 : 0, _route_key: "dashboard", _input_modality: "keyboard" });
      expect(result.error).toBeNull();
    }
    await db.from("evaluation_attempts").update({ status: "paused" }).eq("id", id);
    const paused = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    expect(paused.error).toBeNull();
    expect(paused.data).toMatchObject({ status: "paused", outcome: "verified_success" });
    await db.from("evaluation_attempts").update({ status: "in_progress" }).eq("id", id);
    const resumed = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
    expect(resumed.data).toMatchObject({ status: "completed", outcome: "verified_success" });
  });
});