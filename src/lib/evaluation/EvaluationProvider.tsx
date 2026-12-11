import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useStore } from "@/lib/store";
import { confirmedTargets } from "./progress";
import { loadEarnerScenarios } from "./scenarios";
import { canCloseUseGate, readUseGate, writeUseGate, type UseGate } from "./use-gate";
import {
  CLIENT_EVENT_TYPES, HEARTBEAT_MS, INSTRUCTOR_DEDUPE_MS, TIMER_DEFINITION_VERSION, INTERACTION_HOVER_MAX_MS,
  INTERACTION_HOVER_MIN_MS, INTERACTION_V2_MODE, INTERACTION_V2_SCENARIO_VERSION, accumulateActive, recoverActive, nextAttemptNumber, outcomeOnComplete,
  outcomeOnSkip, pageEventFor, routeKeyFor, sanitizeMeta, type Outcome,
} from "./logic";

export type EvalScenario = {
  id: string; code: string; sort_order: number; success_rule_key: string; start_path: string | null; branch_group: string | null;
  title_en: string; title_sr: string; situation_en: string; situation_sr: string;
  steps_en: string[]; steps_sr: string[]; success_en: string; success_sr: string;
};
export type EvalAttempt = {
  id: string; session_id: string; assignment_id: string; scenario_id: string; attempt_number: number;
  status: string; outcome: string; started_at: string; ended_at: string | null; last_resumed_at: string | null;
  active_duration_ms: number; help_duration_ms: number; help_count: number; instructor_help_count: number;
  auto_score_details?: { checks?: Record<string, boolean>; missing?: string }; feedback_text: string | null; help_started_at?: string | null; last_heartbeat_at?: string | null; timer_quality?: string;
};
type Assignment = { id: string; campaign_id: string; enabled: boolean; consent_status: string; anonymous_export_id: string };

type Ctx = {
  assignment: Assignment | null;
  scenarios: EvalScenario[];
  attempts: EvalAttempt[];
  activeAttempt: EvalAttempt | null;
  activeScenario: EvalScenario | null;
  questionnaireUrl: string | null;
  participantId: string;
  isInteractionV2: boolean;
  completedScenario: EvalAttempt | null;
  saveCompletedFeedback: (text: string) => Promise<void>;
  panelOpen: boolean;
  setPanelOpen: (v: boolean) => void;
  showInvite: boolean;
  helpOpen: boolean;
  accept: () => Promise<void>;
  postpone: () => Promise<void>;
  decline: () => Promise<void>;
  finishParticipation: () => Promise<void>;
  start: (s: EvalScenario) => Promise<string | null>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  skip: () => Promise<void>;
  complete: (selfReportedDone: boolean, feedback: string) => Promise<void>;
  openHelp: () => Promise<void>;
  closeHelp: () => Promise<void>;
  instructorHelp: (kind: "requested" | "received") => Promise<void>;
};

const EvalCtx = createContext<Ctx | null>(null);
export const useEvaluation = () => useContext(EvalCtx);

/** USE questionnaire window; lives outside Ctx because the assignment is no longer loaded once participation ends. */
type UseGateCtx = { gate: UseGate; canClose: boolean; markCopied: () => void; markOpened: () => void; close: () => void };
const GateCtx = createContext<UseGateCtx | null>(null);
export const useEvaluationUseGate = () => useContext(GateCtx);

/** Called by sign-out so evaluation state is saved before the session ends (E11). */
let beforeSignOutHook: (() => Promise<void>) | null = null;
let eventHook: ((type: string) => void) | null = null;
/** Lets platform components (e.g. share dialog) report a whitelisted event; no-op outside an active attempt. */
export function trackEvaluationEvent(type: string) { try { eventHook?.(type); } catch { /* ignore */ } }
export async function runEvaluationBeforeSignOut() {
  try { await beforeSignOutHook?.(); } catch { /* never block sign-out */ }
}

const db = supabase as any;
const POSTPONE_KEY = (id: string) => `eval-postponed-${id}`;

export function EvaluationProvider({ children }: { children: ReactNode }) {
  const { activeUser } = useStore();
  const isEarner = activeUser?.role === "earner";
  const userId = activeUser?.id;
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [scenarios, setScenarios] = useState<EvalScenario[]>([]);
  const [attempts, setAttempts] = useState<EvalAttempt[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questionnaireUrl, setQuestionnaireUrl] = useState<string | null>(null);
  const [evaluationMode, setEvaluationMode] = useState<string>("standard");
  const [panelOpen, setPanelOpen] = useState(false);
  const [postponed, setPostponed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [useGate, setUseGate] = useState<UseGate | null>(null);

  // Restore an unfinished USE questionnaire window after reload or a new sign-in.
  useEffect(() => {
    setUseGate(isEarner && userId ? readUseGate(window.localStorage, userId) : null);
  }, [isEarner, userId]);
  const updateUseGate = useCallback((next: UseGate | null) => {
    setUseGate(next);
    if (userId) writeUseGate(window.localStorage, userId, next);
  }, [userId]);
  const [completedScenario, setCompletedScenario] = useState<EvalAttempt | null>(null);
  const recovered = useRef(false);
  const syncProgressRef = useRef<(id: string) => Promise<void>>(async () => {});
  const activeIdRef = useRef<string | null>(null);
  const syncing = useRef(new Set<string>());
  const queuedSync = useRef(new Set<string>());
  const lastInstructor = useRef<Record<string, number>>({});
  const pendingInteractions = useRef(new Set<Promise<unknown>>());

  const load = useCallback(async () => {
    if (!isEarner || !userId) { setAssignment(null); setEvaluationMode("standard"); return; }
    const { data: candidates } = await db.from("evaluation_assignments")
      .select("id, campaign_id, enabled, consent_status, anonymous_export_id, evaluation_campaigns(status, use_questionnaire_url, version, evaluation_mode)")
      .eq("user_id", userId).eq("enabled", true).in("consent_status", ["invited", "accepted"])
      .order("invited_at", { ascending: false });
    const a = candidates?.find((row: any) => row.evaluation_campaigns?.status === "active");
    if (!a || a.evaluation_campaigns?.status !== "active") { setAssignment(null); setEvaluationMode("standard"); return; }
    setAssignment({ id: a.id, campaign_id: a.campaign_id, enabled: a.enabled, consent_status: a.consent_status, anonymous_export_id: a.anonymous_export_id });
    setEvaluationMode(a.evaluation_campaigns?.evaluation_mode ?? "standard");
    setQuestionnaireUrl(a.evaluation_campaigns?.use_questionnaire_url ?? null);
    try { setPostponed(sessionStorage.getItem(POSTPONE_KEY(a.id)) === "1"); } catch { /* ignore */ }
    if (a.consent_status !== "accepted") return;
    const [sc, { data: at }, { data: ses }] = await Promise.all([
      loadEarnerScenarios<EvalScenario>(a.evaluation_campaigns?.evaluation_mode === INTERACTION_V2_MODE ? INTERACTION_V2_SCENARIO_VERSION : a.evaluation_campaigns?.version),
      db.from("evaluation_attempts").select("*").eq("assignment_id", a.id).order("started_at"),
      db.from("evaluation_sessions").select("id").eq("assignment_id", a.id).eq("status", "active").order("started_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    setScenarios(sc);
    let list: EvalAttempt[] = at ?? [];
    // First load in this tab: an attempt still "in progress" was left by a reload / closed browser.
    // Credit its interval only up to the last heartbeat and mark the timing as uncertain.
    if (!recovered.current) {
      recovered.current = true;
      const stale = list.find((x) => x.status === "in_progress");
      if (stale) {
        const { data: fixed } = await db.from("evaluation_attempts").update({
          status: "paused", last_resumed_at: null, timer_quality: "uncertain",
          active_duration_ms: recoverActive(stale.active_duration_ms, stale.last_resumed_at, stale.last_heartbeat_at ?? null),
          updated_at: new Date().toISOString(),
        }).eq("id", stale.id).select("*").single();
        if (fixed) list = list.map((x) => (x.id === fixed.id ? fixed : x));
      }
    }
    const open = list.find((x) => x.status === "paused" && x.help_started_at);
    setHelpOpen(!!open);
    setAttempts(list);
    setSessionId(ses?.id ?? null);
  }, [isEarner, userId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);

  const accepted = assignment?.consent_status === "accepted";
  const isInteractionV2 = evaluationMode === INTERACTION_V2_MODE;
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const activeAttempt = useMemo(
    () => attempts.find((x) => x.status === "in_progress" || x.status === "paused") ?? null, [attempts]);
  activeIdRef.current = activeAttempt?.id ?? null;
  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeAttempt?.scenario_id) ?? null, [scenarios, activeAttempt]);

  const logEvent = useCallback(async (type: string, meta?: Record<string, unknown>, attemptId?: string | null) => {
    if (!assignment || !accepted || !CLIENT_EVENT_TYPES.has(type)) return false;
    const { error } = await db.from("evaluation_events").insert({
      client_event_id: crypto.randomUUID(), assignment_id: assignment.id, session_id: sessionId,
      attempt_id: attemptId === undefined ? activeAttempt?.id ?? null : attemptId, event_type: type, source: "client",
      metadata: sanitizeMeta(meta),
    });
    return !error;
  }, [assignment, accepted, sessionId, activeAttempt]);

  const recordInteraction = useCallback(async (
    targetKey: string,
    interaction: "click" | "hover" | "focus" | "touch",
    durationMs: number,
    inputModality: "mouse" | "keyboard" | "touch",
    entityId?: string | null,
    routeOverride?: string,
  ) => {
    if (!isInteractionV2 || !activeAttempt || activeAttempt.status !== "in_progress") return false;
    const request = Promise.resolve(db.rpc("eval_v2_record_interaction", {
      _attempt_id: activeAttempt.id,
      _target_key: targetKey,
      _interaction: interaction,
      _duration_ms: Math.round(durationMs),
      _route_key: routeOverride ?? routeKeyFor(pathname),
      _input_modality: inputModality,
      _entity_id: entityId || null,
    }));
    pendingInteractions.current.add(request);
    try {
      const { error } = await request;
      if (!error) void syncProgressRef.current(activeAttempt.id);
      return !error;
    } finally { pendingInteractions.current.delete(request); }
  }, [activeAttempt, isInteractionV2, pathname]);

  const ensureSession = useCallback(async (): Promise<string | null> => {
    if (sessionId) return sessionId;
    if (!assignment) return null;
    const device = typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : "desktop";
    const { data } = await db.from("evaluation_sessions").insert({ assignment_id: assignment.id, device_category: device, platform_version: "v1" }).select("id").single();
    if (data?.id) setSessionId(data.id);
    return data?.id ?? null;
  }, [sessionId, assignment]);

  const refreshAfterFinalize = useCallback(async (id: string) => {
    try { await db.rpc(isInteractionV2 ? "eval_finalize_attempt_v2" : "eval_finalize_attempt", { _attempt_id: id }); } catch { /* keep client state */ }
    const { data } = await db.from("evaluation_attempts").select("*").eq("id", id).single();
    if (data) setAttempts((xs) => xs.map((x) => (x.id === id ? data : x)));
  }, [isInteractionV2]);

  const patchAttempt = useCallback(async (id: string, patch: Partial<EvalAttempt>) => {
    const { data } = await db.from("evaluation_attempts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
    if (data) setAttempts((xs) => xs.map((x) => (x.id === id ? data : x)));
    return data as EvalAttempt | null;
  }, [assignment]);

  const syncProgress = useCallback(async (id: string) => {
    if (!isInteractionV2) return;
    if (syncing.current.has(id)) { queuedSync.current.add(id); return; }
    syncing.current.add(id);
    try {
      const { error } = await db.rpc("eval_v2_sync_progress", { _attempt_id: id });
      if (error) return;
      const { data } = await db.from("evaluation_attempts").select("*").eq("id", id).single();
      if (!data || activeIdRef.current !== id) return;
      setAttempts((xs) => xs.map((x) => x.id === id ? data : x));
      if (data.status === "completed" && data.outcome === "verified_success") {
        setCompletedScenario(data);
        setPanelOpen(true);
      }
    } finally {
      syncing.current.delete(id);
      if (queuedSync.current.delete(id) && activeIdRef.current === id) void syncProgressRef.current(id);
    }
  }, [isInteractionV2]);
  syncProgressRef.current = syncProgress;

  useEffect(() => {
    if (!isInteractionV2 || !activeAttempt) return;
    const id = activeAttempt.id;
    const refresh = () => { void syncProgress(id); };
    refresh();
    window.addEventListener("evaluation-business-saved", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("evaluation-business-saved", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [isInteractionV2, activeAttempt?.id, activeAttempt?.status, syncProgress]);

  useEffect(() => {
    if (!isInteractionV2 || !activeScenario || !activeAttempt) return;
    const targets = confirmedTargets(activeScenario.code, activeAttempt.auto_score_details?.checks ?? {});
    const update = () => {
      document.querySelectorAll<HTMLElement>("[data-eval-target]").forEach((el) => {
        if (targets.includes(el.dataset.evalTarget ?? "")) el.dataset.evalConfirmed = "true";
        else delete el.dataset.evalConfirmed;
      });
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      document.querySelectorAll<HTMLElement>("[data-eval-confirmed]").forEach((el) => { delete el.dataset.evalConfirmed; });
    };
  }, [isInteractionV2, activeScenario, activeAttempt?.auto_score_details, pathname]);

  const saveCompletedFeedback = useCallback(async (text: string) => {
    if (!completedScenario) return;
    await patchAttempt(completedScenario.id, { feedback_text: text.trim().slice(0, 2000) || null });
    setCompletedScenario(null);
  }, [completedScenario, patchAttempt]);

  const freeze = (a: EvalAttempt) => ({
    active_duration_ms: accumulateActive(a.active_duration_ms, a.last_resumed_at, a.status, Date.now()),
    last_resumed_at: null,
  });

  const pause = useCallback(async () => {
    if (!activeAttempt || activeAttempt.status !== "in_progress") return;
    if (isInteractionV2) await Promise.allSettled([...pendingInteractions.current]);
    if (activeIdRef.current !== activeAttempt.id) return;
    await patchAttempt(activeAttempt.id, { ...freeze(activeAttempt), status: "paused" });
    await logEvent("scenario_paused");
  }, [activeAttempt, patchAttempt, logEvent, isInteractionV2]);

  const resume = useCallback(async () => {
    if (!activeAttempt || activeAttempt.status !== "paused") return;
    const extra: Partial<EvalAttempt> = {};
    if (activeAttempt.help_started_at) {
      extra.help_duration_ms = activeAttempt.help_duration_ms + Math.max(0, Date.now() - new Date(activeAttempt.help_started_at).getTime());
      extra.help_started_at = null;
      setHelpOpen(false);
    }
    const now = new Date().toISOString();
    await patchAttempt(activeAttempt.id, { ...extra, status: "in_progress", last_resumed_at: now, last_heartbeat_at: now });
    await logEvent("scenario_resumed");
  }, [activeAttempt, patchAttempt, logEvent]);

  const start = useCallback(async (s: EvalScenario) => {
    if (!assignment) return null;
    setCompletedScenario(null);
    if (activeAttempt && activeAttempt.scenario_id === s.id) {
      if (activeAttempt.status === "paused") await resume();
      return s.start_path;
    }
    if (activeAttempt) {
      await patchAttempt(activeAttempt.id, { ...freeze(activeAttempt), status: "paused" });
      await logEvent("scenario_paused");
    }
    const sid = await ensureSession();
    if (!sid) return null;
    const { data } = await db.from("evaluation_attempts").insert({
      session_id: sid, assignment_id: assignment.id, scenario_id: s.id,
      attempt_number: nextAttemptNumber(attempts, s.id), status: "in_progress",
      last_resumed_at: new Date().toISOString(), last_heartbeat_at: new Date().toISOString(),
      timer_definition_version: TIMER_DEFINITION_VERSION,
    }).select("*").single();
    if (data) {
      setAttempts((xs) => [...xs, data]);
      await logEvent("scenario_started", { scenario_code: s.code }, data.id);
    }
    return s.start_path;
  }, [assignment, activeAttempt, attempts, ensureSession, patchAttempt, logEvent, resume]);

  const skip = useCallback(async () => {
    if (!activeAttempt) return;
    const id = activeAttempt.id;
    await logEvent("scenario_skipped");
    await patchAttempt(id, { ...freeze(activeAttempt), status: "skipped", outcome: outcomeOnSkip(activeAttempt.outcome as Outcome), ended_at: new Date().toISOString() });
    setPanelOpen(true);
  }, [activeAttempt, patchAttempt, logEvent]);

  const complete = useCallback(async (selfReportedDone: boolean, feedback: string) => {
    if (!activeAttempt) return;
    if (isInteractionV2) await Promise.allSettled([...pendingInteractions.current]);
    // Read the current row: the server may have verified the task since this tab last loaded it.
    const { data: fresh } = await db.from("evaluation_attempts").select("outcome").eq("id", activeAttempt.id).single();
    const outcome = outcomeOnComplete((fresh?.outcome ?? activeAttempt.outcome) as Outcome, isInteractionV2 ? false : selfReportedDone);
    await logEvent("scenario_completed", { result: outcome });
    await patchAttempt(activeAttempt.id, {
      ...freeze(activeAttempt), status: "completed", outcome, ended_at: new Date().toISOString(),
      feedback_text: feedback.trim() ? feedback.trim().slice(0, 2000) : null,
    });
    await refreshAfterFinalize(activeAttempt.id);
    setPanelOpen(true);
  }, [activeAttempt, patchAttempt, logEvent, isInteractionV2, refreshAfterFinalize]);

  const openHelp = useCallback(async () => {
    if (!activeAttempt || activeAttempt.help_started_at) return;
    setHelpOpen(true);
    await patchAttempt(activeAttempt.id, {
      ...(activeAttempt.status === "in_progress" ? freeze(activeAttempt) : {}),
      status: "paused", help_count: activeAttempt.help_count + 1, help_started_at: new Date().toISOString(),
    });
    await logEvent("help_opened", { help_kind: "manual" });
  }, [activeAttempt, patchAttempt, logEvent]);

  const closeHelp = useCallback(async () => { await resume(); await logEvent("help_closed"); }, [resume, logEvent]);

  const instructorHelp = useCallback(async (kind: "requested" | "received") => {
    if (!activeAttempt) throw new Error("No active evaluation attempt");
    const key = `${activeAttempt.id}:${kind}`;
    const now = Date.now();
    if (now - (lastInstructor.current[key] ?? 0) < INSTRUCTOR_DEDUPE_MS) return; // double click
    lastInstructor.current[key] = now;
    const saved = await logEvent(kind === "requested" ? "instructor_help_requested" : "instructor_help_received", { help_kind: "instructor" });
    if (!saved) throw new Error("Could not record instructor help");
    if (kind === "received") {
      const updated = await patchAttempt(activeAttempt.id, { instructor_help_count: activeAttempt.instructor_help_count + 1 });
      if (!updated) throw new Error("Could not update instructor help count");
    }
  }, [activeAttempt, patchAttempt, logEvent]);

  const consent = useCallback(async (action: string) => {
    if (!assignment) return;
    await db.rpc("eval_set_consent", { _assignment_id: assignment.id, _action: action });
    await load();
  }, [assignment, load]);

  const accept = useCallback(async () => {
    await consent("accept");
    setPanelOpen(true);
  }, [consent]);
  useEffect(() => {
    // create the session right after consent is first loaded
    if (accepted && !sessionId && assignment) void ensureSession().then((sid) => { if (sid) void logEvent("session_started", {}, null); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accepted, sessionId, assignment?.id]);

  const postpone = useCallback(async () => {
    if (!assignment) return;
    try { sessionStorage.setItem(POSTPONE_KEY(assignment.id), "1"); } catch { /* ignore */ }
    setPostponed(true);
    await consent("postpone");
  }, [assignment, consent]);
  const decline = useCallback(async () => { await consent("decline"); }, [consent]);
  const finishParticipation = useCallback(async () => {
    if (activeAttempt) await patchAttempt(activeAttempt.id, { ...freeze(activeAttempt), status: "abandoned", ended_at: new Date().toISOString() });
    await logEvent("session_finished", {}, null);
    if (assignment && questionnaireUrl) updateUseGate({ assignmentId: assignment.id, participantId: assignment.anonymous_export_id, questionnaireUrl, copied: false, opened: false });
    await consent("finish");
    setPanelOpen(false);
  }, [activeAttempt, patchAttempt, logEvent, consent, assignment, questionnaireUrl, updateUseGate]);

  // Semantic page events while a scenario is active.
  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== "in_progress") return;
    const ev = pageEventFor(pathname);
    if (ev) void logEvent(ev, { page_type: ev.replace("_viewed", "") });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, activeAttempt?.id]);

  // Timer t2: no idle auto-pause (reading counts as activity). Hidden tab pauses; a heartbeat bounds
  // what a reload / closed browser can credit; pagehide tries to freeze the interval.
  useEffect(() => {
    if (!activeAttempt || activeAttempt.status !== "in_progress") return;
    const onVis = () => { if (document.visibilityState === "hidden") void pause(); };
    const onHide = () => { void pause(); };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onHide);
    const id = activeAttempt.id;
    const iv = window.setInterval(() => {
      if (document.visibilityState === "visible") void db.from("evaluation_attempts").update({ last_heartbeat_at: new Date().toISOString() }).eq("id", id);
    }, HEARTBEAT_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onHide);
      window.clearInterval(iv);
    };
  }, [activeAttempt, pause]);

  // Evaluation v2 only: semantic targets, no pointer coordinates, DOM text or field values.
  useEffect(() => {
    if (!isInteractionV2 || !activeAttempt || activeAttempt.status !== "in_progress") return;
    let modality: "mouse" | "keyboard" | "touch" = "mouse";
    let hover: { el: Element; started: number; route: string } | null = null;
    let focused: { el: Element; started: number; route: string } | null = null;
    let hoverTimer: number | undefined;
    let focusTimer: number | undefined;
    const target = (event: Event) => event.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-eval-target]") : null;
    const entity = (el: HTMLElement) => el.dataset.evalEntity || null;
    const enter = (el: HTMLElement, current: typeof hover) => {
      if (current?.el === el) return current;
      return { el, started: performance.now(), route: routeKeyFor(pathname) };
    };
    const onPointerOver = (event: PointerEvent) => {
      modality = event.pointerType === "touch" ? "touch" : "mouse";
      if (event.pointerType !== "mouse") return;
      const el = target(event);
      if (!el || (event.relatedTarget instanceof Node && el.contains(event.relatedTarget))) return;
      window.clearTimeout(hoverTimer);
      hover = enter(el, hover);
      hoverTimer = window.setTimeout(() => {
        void recordInteraction(el.dataset.evalTarget!, "hover", INTERACTION_HOVER_MIN_MS, "mouse", entity(el));
        hover = null;
      }, INTERACTION_HOVER_MIN_MS);
    };
    const onPointerOut = (event: PointerEvent) => {
      const el = target(event);
      if (!el || !hover || hover.el !== el || (event.relatedTarget instanceof Node && el.contains(event.relatedTarget))) return;
      window.clearTimeout(hoverTimer);
      const duration = Math.min(INTERACTION_HOVER_MAX_MS, performance.now() - hover.started);
      if (duration >= INTERACTION_HOVER_MIN_MS) void recordInteraction(el.dataset.evalTarget!, "hover", duration, "mouse", entity(el), hover.route);
      hover = null;
    };
    const onFocusIn = (event: FocusEvent) => {
      const el = target(event);
      if (!el || modality !== "keyboard") return;
      window.clearTimeout(focusTimer);
      focused = enter(el, focused);
      focusTimer = window.setTimeout(() => {
        void recordInteraction(el.dataset.evalTarget!, "focus", INTERACTION_HOVER_MIN_MS, "keyboard", entity(el));
        focused = null;
      }, INTERACTION_HOVER_MIN_MS);
    };
    const onFocusOut = (event: FocusEvent) => {
      const el = target(event);
      if (!el || !focused || focused.el !== el) return;
      window.clearTimeout(focusTimer);
      const duration = Math.min(INTERACTION_HOVER_MAX_MS, performance.now() - focused.started);
      if (duration >= INTERACTION_HOVER_MIN_MS) void recordInteraction(el.dataset.evalTarget!, "focus", duration, "keyboard", entity(el), focused.route);
      focused = null;
    };
    const onClick = (event: MouseEvent) => {
      const el = target(event);
      if (!el) return;
      void recordInteraction(el.dataset.evalTarget!, "click", 0, modality, entity(el));
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Tab" || event.key === "Enter" || event.key === " ") modality = "keyboard"; };
    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.clearTimeout(hoverTimer); window.clearTimeout(focusTimer);
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("focusout", onFocusOut, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [activeAttempt, isInteractionV2, pathname, recordInteraction]);

  useEffect(() => {
    eventHook = (type) => {
      if (!activeAttempt) return;
      void logEvent(type);
      if (isInteractionV2 && type === "share_link_copied") void recordInteraction("share.copy", "click", 0, "mouse");
    };
    return () => { eventHook = null; };
  }, [activeAttempt, isInteractionV2, logEvent, recordInteraction]);

  // Save evaluation state before sign-out; E11 success = signed out of a protected area.
  useEffect(() => {
    beforeSignOutHook = async () => {
      if (!activeAttempt) return;
      if (activeScenario?.code === "E11") {
        // Server records the logout before the session is destroyed; v2 is scored independently.
        if (isInteractionV2) await recordInteraction("account.signout", "click", 0, "mouse");
        if (isInteractionV2) await Promise.allSettled([...pendingInteractions.current]);
        await db.rpc("eval_record_logout");
        if (isInteractionV2) await db.rpc("eval_v2_sync_progress", { _attempt_id: activeAttempt.id });
        else await patchAttempt(activeAttempt.id, { ...freeze(activeAttempt), status: "completed", ended_at: new Date().toISOString() });
      } else if (activeAttempt.status === "in_progress") {
        await patchAttempt(activeAttempt.id, { ...freeze(activeAttempt), status: "paused" });
      }
    };
    return () => { beforeSignOutHook = null; };
  }, [activeAttempt, activeScenario, isInteractionV2, logEvent, patchAttempt, recordInteraction]);

  const value: Ctx | null = assignment ? {
    assignment, scenarios, attempts, activeAttempt, activeScenario, questionnaireUrl, participantId: assignment.anonymous_export_id, isInteractionV2, completedScenario, saveCompletedFeedback, panelOpen, setPanelOpen,
    showInvite: assignment.consent_status === "invited" && !postponed, helpOpen,
    accept, postpone, decline, finishParticipation, start, pause, resume, skip, complete, openHelp, closeHelp, instructorHelp,
  } : null;

  const gateValue: UseGateCtx | null = useGate ? {
    gate: useGate, canClose: canCloseUseGate(useGate),
    markCopied: () => updateUseGate({ ...useGate, copied: true }),
    markOpened: () => updateUseGate({ ...useGate, opened: true }),
    close: () => { if (canCloseUseGate(useGate)) updateUseGate(null); },
  } : null;

  return <EvalCtx.Provider value={value}><GateCtx.Provider value={gateValue}>{children}</GateCtx.Provider></EvalCtx.Provider>;
}
