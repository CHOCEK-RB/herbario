import { describe, expect, mock, test } from "bun:test";
import { seed } from "../src/lib/data/seed";

const fakeApp = {
  sessions: [seed],
  sessionId: seed.id,
  session: seed,
  activeNodeId: "",
  forkFromId: "",
  branchTarget: "new" as "active" | "new",
  leftOpen: true,
  rightOpen: true,
  mapOpen: true,
  searchOpen: true,
};

mock.module("$app/navigation", () => ({
  goto: () => Promise.resolve(),
  pushState: () => {},
  replaceState: () => {},
}));

mock.module("../src/lib/store/state.svelte", () => ({
  app: fakeApp,
  stopGeneration: () => {},
  toast: () => {},
}));

const { openBranchFromRoute } = await import("../src/lib/store/queries");

describe("openBranchFromRoute", () => {
  test("selects branch and specific node when present", () => {
    const firstBranch = fakeApp.session.branches[0];
    const firstNode = firstBranch.nodes[0];

    const ok = openBranchFromRoute(firstBranch.id, firstNode.id);
    expect(ok).toBe(true);
    expect(fakeApp.activeNodeId).toBe(firstNode.id);
    expect(fakeApp.branchTarget).toBe("active");
    expect(fakeApp.leftOpen).toBe(false);
  });

  test("falls back to last node when nodo param is missing or invalid", () => {
    const firstBranch = fakeApp.session.branches[0];
    const lastNode = firstBranch.nodes[firstBranch.nodes.length - 1];

    const ok = openBranchFromRoute(firstBranch.id, "no-existe");
    expect(ok).toBe(true);
    expect(fakeApp.activeNodeId).toBe(lastNode.id);
  });

  test("returns false for unknown branch id", () => {
    expect(openBranchFromRoute("rama-inexistente")).toBe(false);
  });
});
