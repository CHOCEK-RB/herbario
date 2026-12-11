import { describe, expect, test } from "bun:test";
import type { QueryResult, QueryResultRow } from "pg";
import { HerbarioDb, type PoolLike } from "../src/lib/server/db";
import { seed } from "../src/lib/data/seed";

/**
 * Pool en memoria que interpreta las consultas SQL de HerbarioDb para pruebas unitarias
 * sin depender de un rol/base local preconfigurada.
 */
function createFakePgPool(): PoolLike {
  const sessions = new Map<string, { id: string; title: string; position: number; updated_at: string }>();
  const branches = new Map<
    string,
    { id: string; session_id: string; name: string; species: string; closed: boolean; position: number }
  >();
  const nodes = new Map<
    string,
    {
      id: string;
      branch_id: string;
      session_id: string;
      parent_id: string | null;
      title: string;
      species: string;
      prompt: string;
      esencia: string;
      status: string;
      data_json: string;
      position: number;
    }
  >();
  const cards = new Map<
    string,
    {
      id: string;
      node_id: string;
      branch_id: string;
      session_id: string;
      type: string;
      scope: string;
      state: string;
      source: string | null;
      text: string;
      data_json: string;
    }
  >();
  const glossary = new Map<string, { word: string; plain: string; def: string; position: number }>();

  const query = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> => {
    const sql = text.replace(/\s+/g, " ").trim();
    const ok = (rows: unknown[] = []) => ({ rows: rows as T[], rowCount: rows.length }) as QueryResult<T>;

    if (sql.startsWith("CREATE TABLE") || sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
      return ok();
    }
    if (sql === "DELETE FROM cards") {
      cards.clear();
      return ok();
    }
    if (sql === "DELETE FROM nodes") {
      nodes.clear();
      return ok();
    }
    if (sql === "DELETE FROM branches") {
      branches.clear();
      return ok();
    }
    if (sql === "DELETE FROM sessions") {
      sessions.clear();
      return ok();
    }
    if (sql === "DELETE FROM glossary") {
      glossary.clear();
      return ok();
    }
    if (sql.startsWith("INSERT INTO sessions")) {
      const [id, title, position, updated_at] = params as [string, string, number, string];
      sessions.set(id, { id, title, position, updated_at });
      return ok();
    }
    if (sql.startsWith("INSERT INTO branches")) {
      const [id, session_id, name, species, closed, position] = params as [
        string,
        string,
        string,
        string,
        boolean,
        number,
      ];
      branches.set(id, { id, session_id, name, species, closed, position });
      return ok();
    }
    if (sql.startsWith("INSERT INTO nodes")) {
      const [id, branch_id, session_id, parent_id, title, species, prompt, esencia, status, data_json, position] =
        params as [string, string, string, string | null, string, string, string, string, string, string, number];
      nodes.set(id, { id, branch_id, session_id, parent_id, title, species, prompt, esencia, status, data_json, position });
      return ok();
    }
    if (sql.startsWith("INSERT INTO cards")) {
      const [id, node_id, branch_id, session_id, type, scope, state, source, textVal, data_json] = params as [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string | null,
        string,
        string,
      ];
      cards.set(id, { id, node_id, branch_id, session_id, type, scope, state, source, text: textVal, data_json });
      return ok();
    }
    if (sql.startsWith("INSERT INTO glossary")) {
      const [word, plain, def, position] = params as [string, string, string, number];
      glossary.set(word, { word, plain, def, position });
      return ok();
    }
    if (sql.startsWith("DELETE FROM branches WHERE id = $1")) {
      const id = params[0] as string;
      branches.delete(id);
      for (const [nId, n] of nodes) if (n.branch_id === id) nodes.delete(nId);
      for (const [cId, c] of cards) if (c.branch_id === id) cards.delete(cId);
      return ok();
    }
    if (sql.startsWith("DELETE FROM sessions WHERE id NOT IN")) {
      const active = new Set([...branches.values()].map((b) => b.session_id));
      for (const id of [...sessions.keys()]) if (!active.has(id)) sessions.delete(id);
      return ok();
    }
    if (sql === "SELECT id, title FROM sessions ORDER BY position ASC") {
      return ok([...sessions.values()].sort((a, b) => a.position - b.position));
    }
    if (sql === "SELECT id, session_id, name, species, closed FROM branches ORDER BY position ASC") {
      return ok([...branches.values()].sort((a, b) => a.position - b.position));
    }
    if (sql === "SELECT id, branch_id, data_json FROM nodes ORDER BY position ASC") {
      return ok([...nodes.values()].sort((a, b) => a.position - b.position));
    }
    if (sql === "SELECT node_id, data_json FROM cards") {
      return ok([...cards.values()]);
    }
    if (sql === "SELECT word, plain, def FROM glossary ORDER BY position ASC") {
      return ok(
        [...glossary.values()]
          .sort((a, b) => a.position - b.position)
          .map(({ word, plain, def }) => ({ word, plain, def })),
      );
    }
    if (sql.startsWith("SELECT b.id, b.session_id, b.name, b.species, b.closed, s.title AS session_title FROM branches")) {
      const b = branches.get(params[0] as string);
      if (!b) return ok([]);
      const s = sessions.get(b.session_id);
      if (!s) return ok([]);
      return ok([{ ...b, session_title: s.title }]);
    }
    if (sql === "SELECT id, data_json FROM nodes WHERE branch_id = $1 ORDER BY position ASC") {
      return ok(
        [...nodes.values()]
          .filter((n) => n.branch_id === params[0])
          .sort((a, b) => a.position - b.position),
      );
    }
    if (sql === "SELECT node_id, data_json FROM cards WHERE branch_id = $1") {
      return ok([...cards.values()].filter((c) => c.branch_id === params[0]));
    }
    if (sql === "SELECT node_id, data_json FROM cards WHERE node_id = ANY($1::text[])") {
      const ids = new Set(params[0] as string[]);
      return ok([...cards.values()].filter((c) => ids.has(c.node_id)));
    }
    if (sql.startsWith("SELECT n.session_id, n.branch_id, b.name AS branch_name, n.id, n.data_json FROM nodes n")) {
      const likeParam = params.find((p) => typeof p === "string" && p.startsWith("%") && p.endsWith("%")) as
        | string
        | undefined;
      const needle = likeParam ? likeParam.slice(1, -1).toLowerCase() : "";
      const limit = Number(params[params.length - 1] ?? 30);
      const matched = [...nodes.values()]
        .filter((n) => {
          if (!needle) return true;
          const cardMatch = [...cards.values()].some(
            (c) => c.node_id === n.id && c.text.toLowerCase().includes(needle),
          );
          return (
            n.title.toLowerCase().includes(needle) ||
            n.prompt.toLowerCase().includes(needle) ||
            n.esencia.toLowerCase().includes(needle) ||
            n.species.toLowerCase().includes(needle) ||
            cardMatch
          );
        })
        .sort((a, b) => b.position - a.position)
        .slice(0, limit)
        .map((n) => ({
          session_id: n.session_id,
          branch_id: n.branch_id,
          branch_name: branches.get(n.branch_id)?.name ?? "",
          id: n.id,
          data_json: n.data_json,
        }));
      return ok(matched);
    }

    throw new Error(`Unexpected SQL in fake pg pool: ${sql}`);
  };

  return {
    query,
    connect: async () => ({ query, release: () => {} }),
    end: async () => {},
  };
}

describe("HerbarioDb (PostgreSQL)", () => {
  test("saves and restores sessions with branches, nodes, and cards", async () => {
    const db = new HerbarioDb(createFakePgPool());
    await db.saveSessions([seed]);

    const restored = await db.listSessions();
    expect(restored).toHaveLength(1);
    expect(restored[0].id).toBe(seed.id);
    expect(restored[0].branches.length).toBe(seed.branches.length);

    const firstBranch = seed.branches[0];
    const loadedBranch = await db.getBranch(firstBranch.id);
    expect(loadedBranch?.branch.id).toBe(firstBranch.id);
    expect(loadedBranch?.branch.nodes.length).toBe(firstBranch.nodes.length);
    await db.close();
  });

  test("searches nodes by text", async () => {
    const db = new HerbarioDb(createFakePgPool());
    await db.saveSessions([seed]);

    const hits = await db.searchNodes("amarill");
    expect(hits.length > 0).toBe(true);

    const unknown = await db.searchNodes("palabra-inexistente-xyz");
    expect(unknown).toHaveLength(0);
    await db.close();
  });

  test("deletes a branch directly without cross-browser tombstones", async () => {
    const db = new HerbarioDb(createFakePgPool());
    await db.saveSessions([seed]);
    const branchId = seed.branches[0].id;

    await db.deleteBranch(branchId);
    expect((await db.listSessions())[0].branches.some((b) => b.id === branchId)).toBe(false);
    expect(await db.getBranch(branchId)).toBe(null);
    await db.close();
  });

  test("saves and restores glossary terms in PostgreSQL", async () => {
    const db = new HerbarioDb(createFakePgPool());
    const terms = [{ word: "envés", plain: "cara de abajo", def: "Parte inferior de la hoja." }];
    await db.saveGlossary(terms);

    const restored = await db.listGlossary();
    expect(restored).toEqual(terms);
    await db.close();
  });
});
