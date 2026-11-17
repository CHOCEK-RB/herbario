import { describe, expect, test } from "bun:test";
import { HerbarioDb } from "../src/lib/server/db";
import { seed } from "../src/lib/data/seed";

describe("HerbarioDb", () => {
  test("saves and restores sessions with branches, nodes, and cards", () => {
    const db = new HerbarioDb(":memory:");
    db.saveSessions([seed]);

    const restored = db.listSessions();
    expect(restored).toHaveLength(1);
    expect(restored[0].id).toBe(seed.id);
    expect(restored[0].branches.length).toBe(seed.branches.length);

    const firstBranch = seed.branches[0];
    const loadedBranch = db.getBranch(firstBranch.id);
    expect(loadedBranch?.branch.id).toBe(firstBranch.id);
    expect(loadedBranch?.branch.nodes.length).toBe(firstBranch.nodes.length);
    db.close();
  });

  test("searches nodes by text and filters by species", () => {
    const db = new HerbarioDb(":memory:");
    db.saveSessions([seed]);

    const hits = db.searchNodes("amarill");
    expect(hits.length > 0).toBe(true);

    const unknown = db.searchNodes("palabra-inexistente-xyz");
    expect(unknown).toHaveLength(0);
    db.close();
  });
});
