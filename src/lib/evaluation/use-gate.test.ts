import { describe, expect, it } from "vitest";
import { canCloseUseGate, readUseGate, writeUseGate, type UseGate } from "./use-gate";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
};
const gate: UseGate = { assignmentId: "a1", participantId: "P-DE0BED2A", questionnaireUrl: "https://example.org/use", copied: false, opened: false };

describe("USE questionnaire window", () => {
  it("can be closed only after both copying the ID and opening the questionnaire", () => {
    expect(canCloseUseGate({ copied: false, opened: false })).toBe(false);
    expect(canCloseUseGate({ copied: true, opened: false })).toBe(false);
    expect(canCloseUseGate({ copied: false, opened: true })).toBe(false);
    expect(canCloseUseGate({ copied: true, opened: true })).toBe(true);
  });

  it("survives a reload until it is closed, per user", () => {
    const store = memory();
    writeUseGate(store, "u1", { ...gate, copied: true });
    expect(readUseGate(store, "u1")).toEqual({ ...gate, copied: true });
    expect(readUseGate(store, "u2")).toBeNull();
    writeUseGate(store, "u1", null);
    expect(readUseGate(store, "u1")).toBeNull();
  });

  it("ignores corrupted saved state", () => {
    const store = memory();
    store.setItem("iskra:evalUseGate:u1", "{not json");
    expect(readUseGate(store, "u1")).toBeNull();
  });
});
