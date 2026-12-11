/** Mandatory USE questionnaire window shown after participation ends. Pure logic; storage is injected for tests. */
export type UseGate = { assignmentId: string; participantId: string; questionnaireUrl: string; copied: boolean; opened: boolean };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const useGateKey = (userId: string) => `iskra:evalUseGate:${userId}`;

/** The window may be closed only after the ID was copied AND the questionnaire link was opened. */
export const canCloseUseGate = (gate: Pick<UseGate, "copied" | "opened">) => gate.copied && gate.opened;

export function readUseGate(store: Store, userId: string): UseGate | null {
  try {
    const raw = store.getItem(useGateKey(userId));
    if (!raw) return null;
    const g = JSON.parse(raw) as Partial<UseGate>;
    if (typeof g.assignmentId !== "string" || typeof g.participantId !== "string" || typeof g.questionnaireUrl !== "string") return null;
    return { assignmentId: g.assignmentId, participantId: g.participantId, questionnaireUrl: g.questionnaireUrl, copied: g.copied === true, opened: g.opened === true };
  } catch { return null; }
}

export function writeUseGate(store: Store, userId: string, gate: UseGate | null) {
  try {
    if (gate) store.setItem(useGateKey(userId), JSON.stringify(gate));
    else store.removeItem(useGateKey(userId));
  } catch { /* storage unavailable: the window still works for this page load */ }
}
