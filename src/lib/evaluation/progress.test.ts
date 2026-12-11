import { describe, expect, it } from "vitest";
import { confirmedTargets } from "./progress";
import { INTERACTION_INSTRUCTIONS } from "./instructions";
describe("interaction progress", () => {
  it("never highlights targets before server confirmation", () => {
    expect(confirmedTargets("E1", {})).toEqual([]);
    expect(confirmedTargets("E1", { active_metric_engaged: false })).toEqual([]);
  });
  it("highlights only the confirmed target", () => {
    expect(confirmedTargets("E1", { active_metric_engaged: true })).toEqual(["dashboard.metric.active"]);
  });
  it("submit click alone does not visually confirm application creation", () => {
    expect(confirmedTargets("E3", { submit_clicked: true })).toEqual([]);
    expect(confirmedTargets("E3", { application_created: true })).toEqual(["apply.submit"]);
  });
  it("unknown scenarios cannot highlight unrelated elements", () => {
    expect(confirmedTargets("standard", { active_metric_engaged: true })).toEqual([]);
  });
});
