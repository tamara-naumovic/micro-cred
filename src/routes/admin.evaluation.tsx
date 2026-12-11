import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { RoleGuard } from "@/components/RoleGuard";
import { PageShell } from "@/components/PageShell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useStore } from "@/lib/store";
import { computeInteractionMetrics, computeScenarioMetrics, dedupeEvents, INTERACTION_V2_MODE, INTERACTION_V2_SCENARIO_VERSION } from "@/lib/evaluation/logic";
import { loadEarnerScenarios, loadEarnerScenarioVersions } from "@/lib/evaluation/scenarios";

export const Route = createFileRoute("/admin/evaluation")({
  head: () => ({
    meta: [
      { title: "Evaluation — ISKRA Admin" },
      { name: "description", content: "Task-based usability evaluation campaigns and results for ISKRA." },
      { property: "og:title", content: "Evaluation — ISKRA Admin" },
      { property: "og:description", content: "Task-based usability evaluation campaigns and results for ISKRA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <RoleGuard role="admin">
      <EvaluationAdmin />
    </RoleGuard>
  ),
});

const db = supabase as any;
type Row = Record<string, any>;

const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
async function readAllEvents(assignmentIds: string[]) {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("evaluation_events").select("attempt_id, event_type, source, occurred_at, metadata")
      .in("assignment_id", assignmentIds).order("occurred_at").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
const secs = (ms: number | null) => (ms == null ? "—" : `${Math.round(ms / 1000)} s`);

function EvaluationAdmin() {
  const { t, i18n } = useTranslation("evaluation");
  const { activeUser } = useStore();
  const sr = i18n.language?.startsWith("sr");
  const [campaigns, setCampaigns] = useState<Row[]>([]);
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [assignments, setAssignments] = useState<Row[]>([]);
  const [attempts, setAttempts] = useState<Row[]>([]);
  const [events, setEvents] = useState<Row[]>([]);
  const [scenarios, setScenarios] = useState<Row[]>([]);
  const [earners, setEarners] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFile, setExportFile] = useState<{ blob: Blob; name: string; campaignId: string; language: string } | null>(null);
  const [versions, setVersions] = useState<string[]>([]);
  const [form, setForm] = useState({ name: "", version: "v1", evaluation_mode: "standard", starts_at: "", ends_at: "", use_questionnaire_url: "" });

  const loadCampaigns = useCallback(async () => {
    const { data } = await db.from("evaluation_campaigns").select("*").order("created_at", { ascending: false });
    setCampaigns(data ?? []);
    setCampaignId((c) => c ?? data?.[0]?.id ?? null);
  }, []);

  const loadCampaign = useCallback(async (id: string) => {
    const camp = campaigns.find((c) => c.id === id);
    const [{ data: a }, sc] = await Promise.all([
      db.from("evaluation_assignments").select("*").eq("campaign_id", id).order("invited_at"),
      loadEarnerScenarios<Row>(camp?.evaluation_mode === INTERACTION_V2_MODE ? INTERACTION_V2_SCENARIO_VERSION : camp?.version),
    ]);
    setAssignments(a ?? []);
    setScenarios(sc);
    const ids = (a ?? []).map((x: Row) => x.id);
    if (ids.length) {
      const [{ data: at }, ev] = await Promise.all([
        db.from("evaluation_attempts").select("*").in("assignment_id", ids).order("started_at"),
        readAllEvents(ids),
      ]);
      setAttempts(at ?? []);
      setEvents(dedupeEvents(ev as any));
    } else { setAttempts([]); setEvents([]); }
  }, [campaigns]);

  useEffect(() => { void loadCampaigns(); }, [loadCampaigns]);
  useEffect(() => {
    void loadEarnerScenarioVersions().then((available) => {
      setVersions(available);
      setForm((current) => ({ ...current, version: available.includes(current.version) ? current.version : available[0] ?? "" }));
    }).catch((error) => toast.error(error.message));
  }, []);
  useEffect(() => { if (campaignId) void loadCampaign(campaignId); }, [campaignId, loadCampaign]);
  useEffect(() => {
    (async () => {
      const { data: roles } = await db.from("user_roles").select("user_id").eq("role", "earner");
      const ids = [...new Set((roles ?? []).map((r: Row) => r.user_id))];
      if (!ids.length) return;
      const { data: profs } = await db.from("profiles").select("id, display_name, email").in("id", ids);
      setEarners(profs ?? []);
    })();
  }, []);

  const profileById = useMemo(() => new Map(earners.map((e) => [e.id, e])), [earners]);
  const assignedIds = new Set(assignments.map((a) => a.user_id));
  const matches = search.trim().length >= 2
    ? earners.filter((e) => !assignedIds.has(e.id) && `${e.display_name} ${e.email}`.toLowerCase().includes(search.toLowerCase())).slice(0, 8)
    : [];

  const createCampaign = async () => {
    if (!form.name.trim() || !form.version.trim()) return;
    const { error } = await db.from("evaluation_campaigns").insert({
      name: form.name.trim(), version: form.evaluation_mode === INTERACTION_V2_MODE ? INTERACTION_V2_SCENARIO_VERSION : form.version.trim(), evaluation_mode: form.evaluation_mode,
      starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : new Date().toISOString(),
      ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      use_questionnaire_url: form.use_questionnaire_url.trim() || null, created_by: activeUser?.id,
    });
    if (error) return toast.error(error.message);
    setForm({ name: "", version: versions.includes("v1") ? "v1" : versions[0] ?? "", evaluation_mode: "standard", starts_at: "", ends_at: "", use_questionnaire_url: "" });
    setCampaignId(null);
    await loadCampaigns();
  };

  const camp = campaigns.find((c) => c.id === campaignId);
  const isInteractionV2 = camp?.evaluation_mode === INTERACTION_V2_MODE;
  const toggleCampaign = async () => {
    if (!camp) return;
    await db.from("evaluation_campaigns").update({ status: camp.status === "active" ? "closed" : "active" }).eq("id", camp.id);
    await loadCampaigns();
  };
  const invite = async (userId: string) => {
    const { error } = await db.from("evaluation_assignments").insert({ campaign_id: campaignId, user_id: userId });
    if (error) return toast.error(error.message);
    setSearch("");
    await loadCampaign(campaignId!);
  };
  const [bulkEmails, setBulkEmails] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkInvite = async () => {
    const emails = [...new Set(bulkEmails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
    const byEmail = new Map(earners.map((e) => [String(e.email ?? "").toLowerCase(), e]));
    const notFound: string[] = [];
    const already: string[] = [];
    const ids: string[] = [];
    for (const em of emails) {
      const p = byEmail.get(em);
      if (!p) notFound.push(em);
      else if (assignedIds.has(p.id)) already.push(em);
      else ids.push(p.id);
    }
    setBulkBusy(true);
    if (ids.length) {
      const { error } = await db.from("evaluation_assignments").insert(ids.map((user_id) => ({ campaign_id: campaignId, user_id })));
      if (error) { setBulkBusy(false); return toast.error(error.message); }
    }
    setBulkBusy(false);
    toast.success(t("admin.bulkResult", { added: ids.length, already: already.length, missing: notFound.length }));
    if (notFound.length) toast.warning(t("admin.bulkNotFound", { list: notFound.join(", ") }));
    setBulkEmails(notFound.join("\n"));
    await loadCampaign(campaignId!);
  };
  const toggleEnabled = async (a: Row) => {
    await db.from("evaluation_assignments").update({ enabled: !a.enabled, disabled_at: a.enabled ? new Date().toISOString() : null }).eq("id", a.id);
    await loadCampaign(campaignId!);
  };

  // Same formulas as the XLSX export (computeScenarioMetrics over deduplicated events).
  const summary = useMemo(() => scenarios.map((s) => {
    const list = attempts.filter((a) => a.scenario_id === s.id);
    const ids = new Set(list.map((a) => a.id));
    return {
      code: s.code,
      title: sr ? s.title_sr : s.title_en,
      ...computeScenarioMetrics(list as any, events as any),
      interaction: computeInteractionMetrics(events.filter((e) => e.attempt_id && ids.has(e.attempt_id)) as any),
    };
  }), [scenarios, attempts, events, sr]);

  const pseudo = (assignmentId: string) => assignments.find((a) => a.id === assignmentId)?.anonymous_export_id ?? "";
  const code = (scenarioId: string) => scenarios.find((s) => s.id === scenarioId)?.code ?? "";

  const exportAll = async () => {
    if (!camp || exporting) return;
    setExporting(true);
    setExportFile(null);
    try {
      // Browser-only loading keeps ExcelJS out of the server and initial page bundle.
      const { readExportPages, evaluationWorkbookBlob } = await import("@/lib/evaluation/workbook");
      const readRelated = (table: string) => readExportPages<Row>((from, to) => db.from(table)
        .select("*, evaluation_assignments!inner(campaign_id)").eq("evaluation_assignments.campaign_id", camp.id)
        .order("id").range(from, to));
      const [participants, allAttempts, events, sessions, currentScenarios] = await Promise.all([
        readExportPages<Row>((from, to) => db.from("evaluation_assignments").select("*").eq("campaign_id", camp.id).order("invited_at").order("id").range(from, to)),
        readRelated("evaluation_attempts"), readRelated("evaluation_events"), readRelated("evaluation_sessions"),
        loadEarnerScenarios<Row>(camp.version),
      ]);
      const known = new Set(currentScenarios.map((s) => s.id));
      const missing = [...new Set(allAttempts.map((a) => a.scenario_id))].filter((id) => !known.has(id));
      for (let i = 0; i < missing.length; i += 100) {
        currentScenarios.push(...await readExportPages<Row>((from, to) => db.from("evaluation_scenarios").select("*").in("id", missing.slice(i, i + 100)).order("id").range(from, to)));
      }
      events.sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
      const blob = await evaluationWorkbookBlob({ campaign: camp, assignments: participants, attempts: allAttempts, events, sessions, scenarios: currentScenarios }, Boolean(sr));
      const tag = String(camp.name).replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 80) || "campaign";
      setExportFile({ blob, name: `${tag}_evaluation.xlsx`, campaignId: camp.id, language: i18n.language });
    } catch (error) {
      toast.error(t("admin.exportError"), { description: error instanceof Error ? error.message : undefined });
    } finally { setExporting(false); }
  };
  const readyExport = exportFile?.campaignId === camp?.id && exportFile?.language === i18n.language ? exportFile : null;
  const downloadExport = async () => {
    if (!readyExport) return;
    // The file is already prepared; the click retains user activation on Safari/iOS.
    const file = new File([readyExport.blob], readyExport.name, { type: readyExport.blob.type });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: file.name }); return; }
      catch (error) { if ((error as DOMException).name === "AbortError") return; }
    }
    const url = URL.createObjectURL(readyExport.blob);
    const link = document.createElement("a");
    link.href = url; link.download = readyExport.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setExportFile(null);
  };

  const selectedAttempts = attempts.filter((a) => a.assignment_id === selected);

  return (
    <PageShell title={t("admin.title")} description={t("admin.description")}
      actions={camp && <Button disabled={exporting} onClick={() => void (readyExport ? downloadExport() : exportAll())}><Download className="mr-2 h-4 w-4" />{t(exporting ? "admin.exporting" : readyExport ? "admin.downloadXlsx" : "admin.export")}</Button>}>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("admin.campaigns")}</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {campaigns.map((c) => (
              <button key={c.id} onClick={() => { setCampaignId(c.id); setSelected(null); }}
                className={`w-full rounded-md border p-2 text-left text-sm ${c.id === campaignId ? "border-primary bg-accent" : "border-border"}`}>
                <div className="font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground">{c.evaluation_mode === INTERACTION_V2_MODE ? t("admin.modeV2") : t("admin.modeStandard")} · {c.version} · {c.status === "active" ? t("admin.active") : t("admin.closed")}</div>
              </button>
            ))}
            <div className="space-y-2 border-t border-border pt-3">
              <div className="text-sm font-medium">{t("admin.newCampaign")}</div>
              <Input placeholder={t("admin.name")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Label className="text-xs" htmlFor="evaluation-mode">{t("admin.mode")}</Label>
              <Select
                value={form.evaluation_mode}
                onValueChange={(evaluation_mode) => setForm({
                  ...form,
                  evaluation_mode,
                  version: evaluation_mode === INTERACTION_V2_MODE
                    ? INTERACTION_V2_SCENARIO_VERSION
                    : versions.includes("v1") ? "v1" : versions.find((v) => v !== INTERACTION_V2_SCENARIO_VERSION) ?? "v1",
                })}
              >
                <SelectTrigger id="evaluation-mode"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">{t("admin.modeStandard")}</SelectItem>
                  <SelectItem value={INTERACTION_V2_MODE}>{t("admin.modeV2")}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{form.evaluation_mode === INTERACTION_V2_MODE ? t("admin.modeV2Description") : t("admin.modeStandardDescription")}</p>
              <Input aria-label={t("admin.version")} placeholder={t("admin.version")} value={form.version} disabled={form.evaluation_mode === INTERACTION_V2_MODE} onChange={(e) => setForm({ ...form, version: e.target.value })} />
              {form.evaluation_mode !== INTERACTION_V2_MODE && versions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {versions.map((version) => (
                    <button key={version} type="button" onClick={() => setForm({ ...form, version })}
                      className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground hover:bg-accent">{version}</button>
                  ))}
                </div>
              )}
              {form.evaluation_mode !== INTERACTION_V2_MODE && form.version.trim() && !versions.includes(form.version.trim()) && (
                <p className="text-xs text-muted-foreground">{t("admin.versionFallback")}</p>
              )}
              <Label className="text-xs">{t("admin.startsAt")}</Label>
              <Input type="date" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
              <Label className="text-xs">{t("admin.endsAt")}</Label>
              <Input type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
              <Input placeholder={t("admin.questionnaire")} value={form.use_questionnaire_url} onChange={(e) => setForm({ ...form, use_questionnaire_url: e.target.value })} />
              <Button className="w-full" disabled={!form.name.trim() || !form.version.trim()} onClick={() => void createCampaign()}>{t("admin.create")}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">{t("admin.participants")}</CardTitle>
            {camp && <Button size="sm" variant="outline" onClick={() => void toggleCampaign()}>{camp.status === "active" ? t("admin.close") : t("admin.reopen")}</Button>}
          </CardHeader>
          <CardContent>
            {!camp ? <p className="text-sm text-muted-foreground">{t("admin.noCampaign")}</p> : (
              <>
                <div className="relative mb-4">
                  <Input placeholder={t("admin.searchEarner")} value={search} onChange={(e) => setSearch(e.target.value)} />
                  {matches.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full rounded-md border border-border bg-popover shadow">
                      {matches.map((m) => (
                        <div key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                          <span>{m.display_name} <span className="text-muted-foreground">· {m.email}</span></span>
                          <Button size="sm" variant="outline" onClick={() => void invite(m.id)}>{t("admin.add")}</Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mb-4 space-y-2">
                  <textarea
                    className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    placeholder={t("admin.bulkPlaceholder")}
                    value={bulkEmails}
                    onChange={(e) => setBulkEmails(e.target.value)}
                  />
                  <Button size="sm" variant="outline" disabled={!bulkEmails.trim() || bulkBusy} onClick={() => void bulkInvite()}>{t("admin.bulkAdd")}</Button>
                </div>
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>{t("admin.pseudonym")}</TableHead><TableHead>{t("admin.name")}</TableHead>
                    <TableHead>{t("admin.consent")}</TableHead><TableHead>{t("admin.attempts")}</TableHead><TableHead>{t("admin.enabled")}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {assignments.map((a) => {
                      const p = profileById.get(a.user_id);
                      return (
                        <TableRow key={a.id} className={`cursor-pointer ${selected === a.id ? "bg-accent" : ""}`} onClick={() => setSelected(a.id)}>
                          <TableCell className="font-mono text-xs">{a.anonymous_export_id}</TableCell>
                          <TableCell className="text-sm">{p?.display_name ?? "—"}<div className="text-xs text-muted-foreground">{p?.email}</div></TableCell>
                          <TableCell><Badge variant="outline">{t(`admin.consentStatus.${a.consent_status}`)}</Badge></TableCell>
                          <TableCell>{attempts.filter((x) => x.assignment_id === a.id).length}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}><Switch checked={a.enabled} onCheckedChange={() => void toggleEnabled(a)} /></TableCell>
                        </TableRow>
                      );
                    })}
                    {!assignments.length && <TableRow><TableCell colSpan={5} className="text-sm text-muted-foreground">{t("admin.none")}</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {selected && (
        <Card className="mt-6">
          <CardHeader><CardTitle className="text-base">{t("admin.detail")} {pseudo(selected)}</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow>
                <TableHead>{t("admin.scenario")}</TableHead><TableHead>#</TableHead><TableHead>Status</TableHead>
                <TableHead>{t("admin.outcome")}</TableHead><TableHead>{t("admin.time")}</TableHead>
                <TableHead>{t("admin.helpCount")}</TableHead><TableHead>{t("admin.instructorRate")}</TableHead><TableHead>{t("admin.comment")}</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {selectedAttempts.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell className="font-mono text-xs">{code(a.scenario_id)}</TableCell>
                    <TableCell>{a.attempt_number}</TableCell>
                    <TableCell>{t(`status.${a.status}`)}</TableCell>
                    <TableCell>{t(`outcome.${a.outcome}`)}</TableCell>
                    <TableCell>{secs(Number(a.active_duration_ms))}</TableCell>
                    <TableCell>{a.help_count}</TableCell>
                    <TableCell>{a.instructor_help_count}</TableCell>
                    <TableCell className="max-w-xs truncate text-xs">
                      {a.feedback_text}
                      {isInteractionV2 && a.auto_score_details?.missing ? <div className="mt-1 text-muted-foreground">{t("admin.missingChecks")}: {a.auto_score_details.missing}</div> : null}
                    </TableCell>
                  </TableRow>
                ))}
                {!selectedAttempts.length && <TableRow><TableCell colSpan={8} className="text-sm text-muted-foreground">{t("admin.none")}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {camp && (
        <Card className="mt-6">
          <CardHeader><CardTitle className="text-base">{t("admin.summary")}</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-3 text-xs text-muted-foreground">{t("admin.dataNote")}</p>
            <Table>
              <TableHeader><TableRow>
                <TableHead>{t("admin.scenario")}</TableHead><TableHead>{t("admin.attempts")}</TableHead>
                <TableHead>{t("admin.completed")}</TableHead><TableHead>{t("admin.skipped")}</TableHead><TableHead>{t("admin.abandoned")}</TableHead>
                <TableHead title={t("admin.verifiedRateTip")}>{t("admin.verified")}</TableHead><TableHead>{t("admin.partial")}</TableHead>
                <TableHead>{t("admin.selfReported")}</TableHead><TableHead title={t("admin.notAssessedTip")}>{t("admin.notAssessed")}</TableHead>
                <TableHead title={t("admin.medianTip")}>{t("admin.medianTime")}</TableHead>
                <TableHead title={t("admin.helpRateTip")}>{t("admin.helpRate")}</TableHead>
                <TableHead title={t("admin.instructorRateTip")}>{t("admin.instructorRate")}</TableHead>
                <TableHead>{t("admin.errorCount")}</TableHead>
                {isInteractionV2 && <><TableHead>{t("admin.hovers")}</TableHead><TableHead>{t("admin.clicks")}</TableHead></>}
              </TableRow></TableHeader>
              <TableBody>
                {summary.map((r) => (
                  <TableRow key={r.code}>
                    <TableCell><span className="font-mono text-xs">{r.code}</span> <span className="text-sm">{r.title}</span></TableCell>
                    <TableCell>{r.attempts} <span className="text-xs text-muted-foreground">({r.participants})</span></TableCell>
                    <TableCell>{r.completed}</TableCell><TableCell>{r.skipped}</TableCell><TableCell>{r.abandoned}</TableCell>
                    <TableCell>{r.verified} <span className="text-xs text-muted-foreground">{pct(r.verifiedRate)}</span></TableCell>
                    <TableCell>{r.partial}</TableCell><TableCell>{r.selfReported}</TableCell>
                    <TableCell>{r.notAssessed}{r.blocked ? <span className="text-xs text-muted-foreground"> ({t("admin.blocked")}: {r.blocked})</span> : null}</TableCell>
                    <TableCell>{secs(r.medianActiveMs)} <span className="text-xs text-muted-foreground">N={r.medianN}</span></TableCell>
                    <TableCell>{r.helpedAttempts}/{r.attempts} <span className="text-xs text-muted-foreground">{pct(r.helpRate)}</span></TableCell>
                    <TableCell>{r.instructorReceivedAttempts}/{r.attempts} <span className="text-xs text-muted-foreground">{pct(r.instructorRate)} · {t("admin.requested")}: {r.instructorRequestedAttempts}</span></TableCell>
                    <TableCell className="text-xs text-muted-foreground">{t("admin.notMeasured")}</TableCell>
                    {isInteractionV2 && <><TableCell>{r.interaction.hoverCount} <span className="text-xs text-muted-foreground">({secs(r.interaction.hoverDurationMs)})</span></TableCell><TableCell>{r.interaction.clickCount}</TableCell></>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </PageShell>
  );
}
