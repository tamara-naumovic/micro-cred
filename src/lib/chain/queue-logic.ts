// Pure rules of the anchoring queue (no I/O) so they can be unit tested.

export const MAX_ATTEMPTS = 5;
/** A claimed job with no progress for this long is treated as abandoned. */
export const STALE_AFTER_MS = 10 * 60_000;
/** A broadcast transaction with no receipt for this long is sent again (the on-chain pre-check keeps that safe). */
export const RECEIPT_GIVE_UP_MS = 15 * 60_000;

export type StaleAction = "requeue" | "check_receipt" | null;

/** What to do with a job found in `running`: nothing while fresh, otherwise re-queue it or check its transaction. */
export function staleAction(
  job: { lastTouchedAt: string | null; transactionHash: string | null },
  now: number,
): StaleAction {
  const touched = job.lastTouchedAt ? new Date(job.lastTouchedAt).getTime() : 0;
  if (now - touched < STALE_AFTER_MS) return null;
  return job.transactionHash ? "check_receipt" : "requeue";
}

/** A `submitted` job whose transaction is still unknown: keep waiting, or give up and send again. */
export function pendingReceiptAction(submittedAt: string | null, now: number): "wait" | "requeue" {
  const sent = submittedAt ? new Date(submittedAt).getTime() : 0;
  return now - sent >= RECEIPT_GIVE_UP_MS ? "requeue" : "wait";
}

/** Node/network trouble (not a contract answer): retried soon and not counted as a failed attempt. */
export function isTransientChainError(message: string): boolean {
  return /rpc timeout|timeout|network|econn|fetch failed|failed to fetch|server_error|missing response|bad gateway|service unavailable|too many requests|nonce|underpriced|already known/i.test(
    message,
  );
}

export function retryBackoffMs(attempts: number): number {
  return Math.min(60_000 * 2 ** attempts, 60 * 60_000);
}

/** A job may be picked up when it is queued/failed, under the attempt limit and due. */
export function isJobDue(
  job: { status: string; attempts: number | null; next_attempt_at: string | null },
  now: number,
): boolean {
  if (job.status !== "queued" && job.status !== "failed") return false;
  if ((job.attempts ?? 0) >= MAX_ATTEMPTS) return false;
  return !job.next_attempt_at || new Date(job.next_attempt_at).getTime() <= now;
}
