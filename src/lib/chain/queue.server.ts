// Server-only anchoring queue worker.
//
// Blockchain transactions are never sent or awaited inside a user request. Requests only
// enqueue jobs; this worker (cron route /api/public/hooks/process-chain-anchors, or the
// manual "process queue" action) drives each job through
//   queued -> running -> submitted (tx broadcast, hash saved) -> done | failed
// one job at a time from the single issuer wallet, under a database lock.

import {
  ChainNotConfiguredError,
  RevokeConflictError,
  SupersedeConflictError,
  getTxReceipt,
  isChainConfigured,
  openChainSession,
  submitCredentialAnchor,
  submitRevokeCredential,
  submitSupersedeCredential,
  submitTemplateAnchor,
  type ChainSession,
} from "./bloxberg.server";
import { keccak256Hex } from "./hash";
import {
  isJobDue,
  isTransientChainError,
  pendingReceiptAction,
  retryBackoffMs,
  staleAction,
} from "./queue-logic";
import { ensureCredentialChainFields } from "./worker.server";

type Db = any;
type Job = Record<string, any>;
type Kind = "template" | "credential";
type Operation = "anchor_template" | "anchor_credential" | "revoke_credential" | "supersede_credential";

const ACTIVE = ["queued", "running", "submitted", "failed"];
const LOCK_TTL_SECONDS = 300;
const TEMPLATE_WAIT = "Waiting for template to be anchored on blockchain.";
const ACCEPT_WAIT = "Waiting for the earner to accept the credential.";

const jobTable = (kind: Kind) => (kind === "template" ? "template_anchor_jobs" : "credential_anchor_jobs");
const operationOf = (kind: Kind, job: Job): Operation =>
  kind === "template" ? "anchor_template" : ((job.operation as Operation | null) ?? "anchor_credential");
const iso = () => new Date().toISOString();

async function db(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// ---------------------------------------------------------------------------
// Enqueue (the only thing user requests do)
// ---------------------------------------------------------------------------

/** Put a credential job in the queue (idempotent). In-flight jobs are left alone. */
export async function enqueueCredentialJob(
  credentialId: string,
  operation: Exclude<Operation, "anchor_template">,
  opts: { resetAttempts?: boolean } = {},
): Promise<{ queued: boolean }> {
  const d = await db();
  const { data: existing } = await d
    .from("credential_anchor_jobs")
    .select("id, status")
    .eq("credential_id", credentialId)
    .eq("operation", operation)
    .in("status", ACTIVE)
    .maybeSingle();
  const ex = existing as { id: string; status: string } | null;
  if (ex && (ex.status === "running" || ex.status === "submitted")) return { queued: false };
  if (ex) {
    await d
      .from("credential_anchor_jobs")
      .update({
        status: "queued",
        last_error: null,
        next_attempt_at: null,
        transaction_hash: null,
        locked_at: null,
        ...(opts.resetAttempts ? { attempts: 0 } : {}),
      })
      .eq("id", ex.id)
      .in("status", ["queued", "failed"]);
  } else {
    const { error } = await d
      .from("credential_anchor_jobs")
      .insert({ credential_id: credentialId, operation, status: "queued" });
    if (error && !/duplicate key|unique/i.test(error.message)) throw new Error(error.message);
  }
  if (operation === "anchor_credential") {
    await d
      .from("credentials")
      .update({ chain_status: "queued", chain_error: null })
      .eq("id", credentialId)
      .in("chain_status", ["not_requested", "queued", "submitting", "failed", "cancelled"]);
    await d
      .from("credential_blockchain_records")
      .update({ blockchain_status: "queued", last_error: null })
      .eq("credential_id", credentialId)
      .in("blockchain_status", ["not_requested", "queued", "submitting", "failed", "cancelled"]);
  }
  return { queued: true };
}

/** Put a template version in the queue (idempotent). In-flight jobs are left alone. */
export async function enqueueTemplateJob(
  templateId: string,
  version: string,
  opts: { resetAttempts?: boolean } = {},
): Promise<{ queued: boolean }> {
  const d = await db();
  const { data: existing } = await d
    .from("template_anchor_jobs")
    .select("id, status")
    .eq("template_id", templateId)
    .eq("template_version", version)
    .in("status", ACTIVE)
    .maybeSingle();
  const ex = existing as { id: string; status: string } | null;
  if (ex && (ex.status === "running" || ex.status === "submitted")) return { queued: false };
  if (ex) {
    await d
      .from("template_anchor_jobs")
      .update({
        status: "queued",
        last_error: null,
        next_attempt_at: null,
        transaction_hash: null,
        locked_at: null,
        ...(opts.resetAttempts ? { attempts: 0 } : {}),
      })
      .eq("id", ex.id)
      .in("status", ["queued", "failed"]);
  } else {
    const { error } = await d.from("template_anchor_jobs").insert({
      template_id: templateId,
      template_version: version,
      operation: "anchor_template",
      status: "queued",
    });
    if (error && !/duplicate key|unique/i.test(error.message)) throw new Error(error.message);
  }
  await setTemplateStatus(d, templateId, version, "queued", { last_error: null }, [
    "not_requested",
    "queued",
    "submitting",
    "failed",
    "cancelled",
  ]);
  return { queued: true };
}

// ---------------------------------------------------------------------------
// Entity status helpers
// ---------------------------------------------------------------------------

async function setTemplateStatus(
  d: Db,
  templateId: string,
  version: string,
  status: string,
  record: Record<string, unknown> = {},
  onlyFrom?: string[],
) {
  let t = d.from("templates").update({ blockchain_status: status }).eq("id", templateId);
  if (onlyFrom) t = t.in("blockchain_status", onlyFrom);
  await t;
  let r = d
    .from("template_blockchain_records")
    .update({ blockchain_status: status, ...record })
    .eq("template_id", templateId)
    .eq("template_version", version);
  if (onlyFrom) r = r.in("blockchain_status", onlyFrom);
  await r;
}

async function setCredentialStatus(
  d: Db,
  credentialId: string,
  credential: Record<string, unknown>,
  record: Record<string, unknown>,
) {
  await d.from("credentials").update(credential).eq("id", credentialId);
  await d.from("credential_blockchain_records").update(record).eq("credential_id", credentialId);
}

async function updateJob(d: Db, kind: Kind, id: string, patch: Record<string, unknown>) {
  await d.from(jobTable(kind)).update(patch).eq("id", id);
}

/** Reflect a job's state on the thing it anchors (anchor operations only). */
async function reflect(
  d: Db,
  kind: Kind,
  job: Job,
  status: "queued" | "failed",
  error: string | null,
) {
  const op = operationOf(kind, job);
  if (op === "anchor_template") {
    await setTemplateStatus(d, job.template_id, job.template_version ?? "1.0", status, { last_error: error });
  } else if (op === "anchor_credential") {
    await setCredentialStatus(
      d,
      job.credential_id,
      { chain_status: status, chain_error: error },
      { blockchain_status: status, last_error: error },
    );
  } else if (op === "revoke_credential" && status === "failed") {
    await d
      .from("credential_blockchain_records")
      .update({ last_error: error })
      .eq("credential_id", job.credential_id);
  } else if (op === "supersede_credential" && status === "failed") {
    const { failSupersede } = await import("./renewal.server");
    await failSupersede(job.credential_id, error ?? "Supersede transaction failed");
  }
}

// ---------------------------------------------------------------------------
// Job transitions
// ---------------------------------------------------------------------------

async function requeue(d: Db, kind: Kind, job: Job, reason: string | null, delayMs = 0) {
  await updateJob(d, kind, job.id, {
    status: "queued",
    transaction_hash: null,
    locked_at: null,
    submitted_at: null,
    last_error: reason,
    next_attempt_at: delayMs ? new Date(Date.now() + delayMs).toISOString() : null,
  });
  await reflect(d, kind, job, "queued", reason);
}

async function fail(d: Db, kind: Kind, job: Job, attempts: number, error: string) {
  await updateJob(d, kind, job.id, {
    status: "failed",
    transaction_hash: null,
    locked_at: null,
    submitted_at: null,
    last_error: error,
    last_attempt_at: iso(),
    next_attempt_at: new Date(Date.now() + retryBackoffMs(attempts)).toISOString(),
  });
  await reflect(d, kind, job, "failed", error);
}

/** Atomic claim: only one caller can move a job from queued/failed to running. */
async function claim(d: Db, kind: Kind, job: Job): Promise<boolean> {
  const now = iso();
  const { data } = await d
    .from(jobTable(kind))
    .update({
      status: "running",
      locked_at: now,
      last_attempt_at: now,
      attempts: (job.attempts ?? 0) + 1,
      last_error: null,
    })
    .eq("id", job.id)
    .eq("status", job.status)
    .eq("attempts", job.attempts ?? 0)
    .select("id");
  return Array.isArray(data) && data.length === 1;
}

async function markSubmitted(d: Db, kind: Kind, job: Job, txHash: string, s: ChainSession, contractAddress: string) {
  const now = iso();
  // Save the hash on the job first: from here on a cut-off run is recovered by receipt checking.
  await updateJob(d, kind, job.id, {
    status: "submitted",
    transaction_hash: txHash,
    submitted_at: now,
    locked_at: null,
  });
  const op = operationOf(kind, job);
  if (op === "anchor_template") {
    await setTemplateStatus(d, job.template_id, job.template_version ?? "1.0", "submitted", {
      transaction_hash: txHash,
      contract_address: contractAddress,
      last_error: null,
    });
  } else if (op === "anchor_credential") {
    await setCredentialStatus(
      d,
      job.credential_id,
      {
        chain_status: "submitted",
        chain_tx_hash: txHash,
        chain_submitted_at: now,
        chain_issuer_address: s.wallet.address,
        chain_contract_address: contractAddress,
        chain_error: null,
      },
      { blockchain_status: "submitted", transaction_hash: txHash, contract_address: contractAddress, last_error: null },
    );
  } else if (op === "supersede_credential") {
    await d
      .from("credential_renewals")
      .update({ supersede_chain_status: "submitted", supersede_tx_hash: txHash, last_error: null })
      .eq("original_credential_id", job.credential_id)
      .not("state", "in", '("completed","cancelled")');
  }
}

async function markConfirmed(
  d: Db,
  kind: Kind,
  job: Job,
  result: { txHash: string | null; blockNumber: number; note: string | null },
  s: ChainSession,
) {
  const now = iso();
  const op = operationOf(kind, job);
  const done = {
    status: "done",
    transaction_hash: result.txHash,
    last_attempt_at: now,
    last_error: result.note,
    next_attempt_at: null,
    locked_at: null,
  };

  if (op === "anchor_template") {
    const version = job.template_version ?? "1.0";
    await setTemplateStatus(d, job.template_id, version, "confirmed", {
      transaction_hash: result.txHash,
      block_number: result.blockNumber || null,
      anchored_at: now,
      last_error: result.note,
    });
    await updateJob(d, kind, job.id, done);
    // Credentials that were waiting for this template can go on the next run.
    const { data: creds } = await d.from("credentials").select("id").eq("template_id", job.template_id);
    const ids = ((creds as { id: string }[] | null) ?? []).map((c) => c.id);
    for (let i = 0; i < ids.length; i += 200) {
      await d
        .from("credential_anchor_jobs")
        .update({ next_attempt_at: null })
        .in("credential_id", ids.slice(i, i + 200))
        .eq("operation", "anchor_credential")
        .eq("status", "queued");
    }
    return;
  }

  if (op === "anchor_credential") {
    const { data: cred } = await d
      .from("credentials")
      .select("chain_attempts")
      .eq("id", job.credential_id)
      .maybeSingle();
    await setCredentialStatus(
      d,
      job.credential_id,
      {
        chain_status: "confirmed",
        chain_tx_hash: result.txHash,
        chain_block_number: result.blockNumber || null,
        chain_issuer_address: s.wallet.address,
        chain_confirmed_at: now,
        chain_error: result.note,
      },
      {
        blockchain_status: "confirmed",
        transaction_hash: result.txHash,
        block_number: result.blockNumber || null,
        anchored_at: now,
        last_error: result.note,
        attempt_count: (cred as { chain_attempts?: number } | null)?.chain_attempts ?? 1,
      },
    );
    await updateJob(d, kind, job.id, done);
    // A renewal waiting for this replacement can now supersede the original.
    const { data: renewal } = await d
      .from("credential_renewals")
      .select("id")
      .eq("replacement_credential_id", job.credential_id)
      .eq("state", "replacement_pending")
      .maybeSingle();
    if (renewal) {
      const { runRenewalWorkflow } = await import("./renewal.server");
      await runRenewalWorkflow((renewal as { id: string }).id, null);
    }
    return;
  }

  if (op === "revoke_credential") {
    await d
      .from("credential_blockchain_records")
      .update({ blockchain_status: "revoked", last_error: result.note })
      .eq("credential_id", job.credential_id);
    await updateJob(d, kind, job.id, done);
    return;
  }

  // supersede_credential
  const { completeSupersede } = await import("./renewal.server");
  await completeSupersede(job.credential_id, {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    recovered: !!result.note,
  });
  await updateJob(d, kind, job.id, done);
}

// ---------------------------------------------------------------------------
// Submit one claimed job
// ---------------------------------------------------------------------------

type Broadcast =
  | { kind: "sent"; txHash: string; contractAddress: string }
  | { kind: "already"; note: string }
  | { kind: "blocked"; reason: string; delayMs: number };

async function broadcastJob(d: Db, kind: Kind, job: Job, s: ChainSession): Promise<Broadcast> {
  const op = operationOf(kind, job);

  if (op === "anchor_template") {
    const version = job.template_version ?? "1.0";
    const { data: ver } = await d
      .from("template_versions")
      .select("*")
      .eq("template_id", job.template_id)
      .eq("version", version)
      .maybeSingle();
    const v = ver as Record<string, any> | null;
    if (!v) throw new Error("Template version not found");
    if (!v.template_ref || !v.document_hash) {
      throw new Error(
        `Template version ${job.template_id}@${version} is missing template_ref/document_hash. ` +
          `Re-publish the template to recompute them.`,
      );
    }
    await setTemplateStatus(d, job.template_id, version, "submitting", { last_attempt_at: iso() });
    const res = await submitTemplateAnchor(
      {
        templateRefHex: v.template_ref,
        documentHashHex: v.document_hash,
        templateIdHex: String(job.template_id).replace(/-/g, ""),
        version,
        issuerNameSnapshot: v.issuer_name_snapshot,
        publishedAt: Math.floor(new Date(v.published_at).getTime() / 1000),
        status: 0,
      },
      s,
    );
    return res.alreadyAnchored || !res.txHash
      ? { kind: "already", note: "Recovered: template version was already on chain" }
      : { kind: "sent", txHash: res.txHash, contractAddress: res.contractAddress };
  }

  const credentialId: string = job.credential_id;

  if (op === "anchor_credential") {
    const { data: cred, error } = await d.from("credentials").select("*").eq("id", credentialId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!cred) throw new Error("Credential not found");
    const row = cred as Record<string, any>;
    if (row.credential_lifecycle === "pending_earner_acceptance") {
      return { kind: "blocked", reason: ACCEPT_WAIT, delayMs: 10 * 60_000 };
    }
    if (!row.template_id) throw new Error("Credential has no template");
    const { data: tpl } = await d
      .from("templates")
      .select("blockchain_status")
      .eq("id", row.template_id)
      .maybeSingle();
    if ((tpl as { blockchain_status?: string } | null)?.blockchain_status !== "confirmed") {
      return { kind: "blocked", reason: TEMPLATE_WAIT, delayMs: 2 * 60_000 };
    }
    // Auto-heal legacy rows that miss the hash fields; throws a clear error if it can't.
    const c = await ensureCredentialChainFields(d, row);
    const now = iso();
    await setCredentialStatus(
      d,
      credentialId,
      {
        chain_status: "submitting",
        chain_last_attempt_at: now,
        chain_attempts: (c.chain_attempts ?? 0) + 1,
      },
      { blockchain_status: "submitting", last_attempt_at: now },
    );
    const res = await submitCredentialAnchor(
      {
        credentialIdHex: String(c.id).replace(/-/g, ""),
        documentHashHex: c.credential_hash,
        learnerCommitmentHex: c.learner_commitment,
        templateRefHex: c.template_ref,
        issuedAt: Math.floor(new Date(c.issued_at).getTime() / 1000),
        expiresAt: c.expires_at ? Math.floor(new Date(c.expires_at).getTime() / 1000) : 0,
        status: c.credential_lifecycle === "revoked" ? 1 : c.credential_lifecycle === "expired" ? 2 : 0,
        issuerNameSnapshot: (c.issuer_name_snapshot as string) ?? c.issuer_name,
      },
      s,
    );
    return res.alreadyAnchored || !res.txHash
      ? { kind: "already", note: "Recovered: credential was already on chain" }
      : { kind: "sent", txHash: res.txHash, contractAddress: res.contractAddress };
  }

  if (op === "revoke_credential") {
    const { data: cred } = await d
      .from("credentials")
      .select("chain_status, revocation_reason")
      .eq("id", credentialId)
      .maybeSingle();
    const c = cred as { chain_status?: string; revocation_reason?: string | null } | null;
    if (!c) throw new Error("Credential not found");
    if (c.chain_status !== "confirmed") {
      throw new Error("Credential is not anchored on chain; nothing to revoke on chain");
    }
    // Only the keccak256 hash of the reason ever leaves the database.
    const res = await submitRevokeCredential(
      credentialId,
      c.revocation_reason ? keccak256Hex(c.revocation_reason) : undefined,
      s,
    );
    return res.alreadyRevoked || !res.txHash
      ? { kind: "already", note: "Recovered: credential was already revoked on chain" }
      : { kind: "sent", txHash: res.txHash, contractAddress: res.contractAddress };
  }

  // supersede_credential: job.credential_id is the ORIGINAL credential.
  const { data: renewal } = await d
    .from("credential_renewals")
    .select("replacement_credential_id")
    .eq("original_credential_id", credentialId)
    .not("state", "in", '("completed","cancelled")')
    .maybeSingle();
  const replacementId = (renewal as { replacement_credential_id?: string | null } | null)?.replacement_credential_id;
  if (!replacementId) throw new Error("No open renewal with a replacement credential");
  const res = await submitSupersedeCredential(credentialId, replacementId, s);
  return res.alreadySuperseded || !res.txHash
    ? { kind: "already", note: "Recovered: already superseded on chain" }
    : { kind: "sent", txHash: res.txHash, contractAddress: res.contractAddress };
}

function errorMessage(e: unknown): string {
  if (e instanceof ChainNotConfiguredError) return "Chain not configured";
  if (e instanceof RevokeConflictError) return `On-chain revocation not applicable: ${e.message}`;
  if (e instanceof SupersedeConflictError) return e.message;
  return (e as Error)?.message ?? "unknown error";
}

// ---------------------------------------------------------------------------
// Worker run
// ---------------------------------------------------------------------------

export interface WorkerSummary {
  ran: boolean;
  reason?: "not_configured" | "busy";
  recovered: number;
  confirmed: number;
  submitted: number;
  failed: number;
  waiting: number;
  processed: number;
}

/**
 * One worker run. `orgIds` limits which organisations' jobs may be *submitted*
 * (manual runs by issuer staff); confirmations and recovery are global.
 */
export async function runChainWorker(
  opts: { maxSubmits?: number; budgetMs?: number; orgIds?: string[] | null } = {},
): Promise<WorkerSummary> {
  const summary: WorkerSummary = {
    ran: false,
    recovered: 0,
    confirmed: 0,
    submitted: 0,
    failed: 0,
    waiting: 0,
    processed: 0,
  };
  if (!isChainConfigured()) return { ...summary, reason: "not_configured" };

  const maxSubmits = opts.maxSubmits ?? 10;
  const deadline = Date.now() + (opts.budgetMs ?? 40_000);
  const d = await db();
  const holder = crypto.randomUUID();
  const { data: locked, error: lockErr } = await d.rpc("chain_worker_try_lock", {
    _holder: holder,
    _ttl_seconds: LOCK_TTL_SECONDS,
  });
  if (lockErr) throw new Error(lockErr.message);
  if (!locked) return { ...summary, reason: "busy" };
  summary.ran = true;

  try {
    summary.recovered = await recoverStale(d);
    const session = await openChainSession();

    // 1) Confirm: check receipts of transactions broadcast by earlier runs.
    let nodeDown = false;
    for (const kind of ["template", "credential"] as Kind[]) {
      const { data: rows } = await d
        .from(jobTable(kind))
        .select("*")
        .eq("status", "submitted")
        .order("submitted_at", { ascending: true })
        .limit(50);
      for (const job of (rows ?? []) as Job[]) {
        if (nodeDown || Date.now() > deadline) break;
        try {
          const outcome = await confirmJob(d, kind, job, session);
          if (outcome === "confirmed") summary.confirmed++;
          else if (outcome === "failed") summary.failed++;
          else summary.waiting++;
        } catch (e) {
          // Node unreachable: keep the job as submitted and try again next run.
          console.error("[chain worker] receipt check failed:", errorMessage(e));
          nodeDown = true;
        }
      }
    }

    // 2) Submit: strictly one at a time, templates first, oldest first.
    // The Bloxberg node does not count unmined transactions in the wallet nonce, so a new
    // batch is only sent once every transaction of the previous batch has been mined.
    const inFlight = summary.waiting > 0;
    for (const kind of ["template", "credential"] as Kind[]) {
      if (nodeDown || inFlight) break;
      const { data: rows } = await d
        .from(jobTable(kind))
        .select("*")
        .in("status", ["queued", "failed"])
        .order("created_at", { ascending: true })
        .limit(200);
      for (const job of (rows ?? []) as Job[]) {
        if (nodeDown || summary.submitted >= maxSubmits || Date.now() > deadline) break;
        if (!isJobDue(job as { status: string; attempts: number | null; next_attempt_at: string | null }, Date.now())) {
          continue;
        }
        if (opts.orgIds && !(await ownedBy(d, kind, job, opts.orgIds))) continue;
        if (!(await claim(d, kind, job))) continue;
        const attempts = (job.attempts ?? 0) + 1;
        try {
          const res = await broadcastJob(d, kind, job, session);
          if (res.kind === "blocked") {
            await updateJob(d, kind, job.id, { attempts: job.attempts ?? 0 });
            await requeue(d, kind, job, res.reason, res.delayMs);
            summary.waiting++;
          } else if (res.kind === "already") {
            await markConfirmed(d, kind, job, { txHash: null, blockNumber: 0, note: res.note }, session);
            summary.confirmed++;
          } else {
            await markSubmitted(d, kind, job, res.txHash, session, res.contractAddress);
            summary.submitted++;
          }
        } catch (e) {
          const msg = errorMessage(e);
          if (isTransientChainError(msg)) {
            // Node trouble is not the job's fault: retry in a minute, attempt not counted.
            await updateJob(d, kind, job.id, { attempts: job.attempts ?? 0 });
            await requeue(d, kind, job, msg, 60_000);
            summary.waiting++;
            nodeDown = true;
          } else {
            await fail(d, kind, job, attempts, msg);
            summary.failed++;
          }
        }
      }
    }
  } finally {
    await d.rpc("chain_worker_unlock", { _holder: holder });
  }

  summary.processed = summary.confirmed + summary.submitted + summary.failed;
  return summary;
}

async function ownedBy(d: Db, kind: Kind, job: Job, orgIds: string[]): Promise<boolean> {
  const { data } = await d
    .from(kind === "template" ? "templates" : "credentials")
    .select("issuer_id")
    .eq("id", kind === "template" ? job.template_id : job.credential_id)
    .maybeSingle();
  const issuerId = (data as { issuer_id?: string | null } | null)?.issuer_id;
  return !!issuerId && orgIds.includes(issuerId);
}

async function confirmJob(d: Db, kind: Kind, job: Job, s: ChainSession): Promise<"confirmed" | "failed" | "waiting"> {
  if (!job.transaction_hash) {
    await requeue(d, kind, job, null);
    return "waiting";
  }
  const receipt = await getTxReceipt(job.transaction_hash, s);
  if (receipt.state === "success") {
    await markConfirmed(
      d,
      kind,
      job,
      { txHash: job.transaction_hash, blockNumber: receipt.blockNumber, note: null },
      s,
    );
    return "confirmed";
  }
  if (receipt.state === "reverted") {
    await fail(d, kind, job, job.attempts ?? 1, `Transaction ${job.transaction_hash} reverted on chain`);
    return "failed";
  }
  if (pendingReceiptAction(job.submitted_at ?? job.last_attempt_at ?? null, Date.now()) === "requeue") {
    // Never mined. Sending again is safe: the on-chain pre-check answers "already on chain" if it did land.
    await requeue(d, kind, job, "No receipt after 15 minutes; sending again");
  }
  return "waiting";
}

/** Recover work abandoned by a run that was cut off. Returns how many items were touched. */
async function recoverStale(d: Db): Promise<number> {
  let touched = 0;
  const now = Date.now();
  for (const kind of ["template", "credential"] as Kind[]) {
    const { data: rows } = await d.from(jobTable(kind)).select("*").eq("status", "running").limit(200);
    for (const job of (rows ?? []) as Job[]) {
      const action = staleAction(
        {
          lastTouchedAt: job.locked_at ?? job.last_attempt_at ?? job.updated_at ?? null,
          transactionHash: job.transaction_hash ?? null,
        },
        now,
      );
      if (action === "requeue") {
        await requeue(d, kind, job, "Recovered: previous run was interrupted");
        touched++;
      } else if (action === "check_receipt") {
        await updateJob(d, kind, job.id, {
          status: "submitted",
          submitted_at: job.submitted_at ?? job.last_attempt_at ?? iso(),
          locked_at: null,
        });
        touched++;
      }
    }
  }

  // Credentials left in "submitting" with no transaction and no job in flight.
  const cutoff = new Date(now - 10 * 60_000).toISOString();
  const { data: stuck } = await d
    .from("credentials")
    .select("id, chain_last_attempt_at, chain_submitted_at")
    .eq("chain_status", "submitting")
    .is("chain_tx_hash", null)
    .limit(200);
  for (const c of (stuck ?? []) as Record<string, any>[]) {
    const last = c.chain_last_attempt_at ?? c.chain_submitted_at ?? null;
    if (last && last > cutoff) continue;
    const { data: active } = await d
      .from("credential_anchor_jobs")
      .select("id, status")
      .eq("credential_id", c.id)
      .eq("operation", "anchor_credential")
      .in("status", ["running", "submitted"])
      .maybeSingle();
    if (active) continue;
    await enqueueCredentialJob(c.id, "anchor_credential");
    touched++;
  }
  return touched;
}
