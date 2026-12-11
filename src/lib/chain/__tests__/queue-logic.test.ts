import { describe, expect, it } from "vitest";
import {
  isJobDue,
  isTransientChainError,
  pendingReceiptAction,
  staleAction,
  MAX_ATTEMPTS,
} from "../queue-logic";

const now = Date.parse("2026-12-11T12:00:00Z");
const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString();

describe("stale recovery", () => {
  it("leaves a job alone for the first 10 minutes", () => {
    expect(staleAction({ lastTouchedAt: minutesAgo(9), transactionHash: null }, now)).toBeNull();
  });
  it("re-queues a job older than 10 minutes that has no transaction hash", () => {
    expect(staleAction({ lastTouchedAt: minutesAgo(11), transactionHash: null }, now)).toBe("requeue");
  });
  it("sends a job older than 10 minutes with a transaction hash to receipt checking", () => {
    expect(staleAction({ lastTouchedAt: minutesAgo(11), transactionHash: "0xabc" }, now)).toBe("check_receipt");
  });
});

describe("receipt checking", () => {
  it("keeps waiting for a recently broadcast transaction", () => {
    expect(pendingReceiptAction(minutesAgo(2), now)).toBe("wait");
  });
  it("sends again when no receipt appears for 15 minutes", () => {
    expect(pendingReceiptAction(minutesAgo(16), now)).toBe("requeue");
  });
});

describe("job pick-up", () => {
  it("picks queued and failed jobs that are due", () => {
    expect(isJobDue({ status: "queued", attempts: 0, next_attempt_at: null }, now)).toBe(true);
    expect(isJobDue({ status: "failed", attempts: 2, next_attempt_at: minutesAgo(1) }, now)).toBe(true);
  });
  it("never picks running, submitted or finished jobs", () => {
    for (const status of ["running", "submitted", "done", "cancelled"]) {
      expect(isJobDue({ status, attempts: 0, next_attempt_at: null }, now)).toBe(false);
    }
  });
  it("skips jobs that are backing off or out of attempts", () => {
    expect(isJobDue({ status: "failed", attempts: 1, next_attempt_at: minutesAgo(-5) }, now)).toBe(false);
    expect(isJobDue({ status: "failed", attempts: MAX_ATTEMPTS, next_attempt_at: null }, now)).toBe(false);
  });
});

describe("error classification", () => {
  it("treats node trouble as transient and contract answers as real failures", () => {
    expect(isTransientChainError("RPC timeout (broadcast)")).toBe(true);
    expect(isTransientChainError("nonce too low")).toBe(true);
    expect(isTransientChainError("Contract reverted: CredentialAlreadyExists")).toBe(false);
    expect(isTransientChainError("Credential is not present on chain")).toBe(false);
  });
});
