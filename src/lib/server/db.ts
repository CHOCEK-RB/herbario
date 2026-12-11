import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import type { Branch, Card, KnowledgeNode, Session, Term } from '../types';

export interface SearchHit {
  sessionId: string;
  branchId: string;
  branchName: string;
  node: KnowledgeNode;
}

export interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>>;
}

export interface PoolLike extends Queryable {
  connect(): Promise<Queryable & { release: () => void }>;
  end(): Promise<void>;
}

function readDatabaseUrl(): string {
  const envUrl = process.env.DATABASE_URL?.trim();
  if (envUrl) return envUrl;

  for (const file of [resolve('.env'), resolve('app/.env')]) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key === 'DATABASE_URL') {
        return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      }
    }
    break;
  }

  return 'postgresql://postgres:postgres@localhost:5432/herbario';
}

function parseJson<T>(val: unknown): T {
  return (typeof val === 'string' ? JSON.parse(val) : val) as T;
}

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE TABLE IF NOT EXISTS branches (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    species TEXT NOT NULL,
    closed BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,
    branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    parent_id TEXT,
    title TEXT NOT NULL,
    species TEXT NOT NULL,
    prompt TEXT NOT NULL,
    esencia TEXT NOT NULL,
    status TEXT NOT NULL,
    data_json JSONB NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    branch_id TEXT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    scope TEXT NOT NULL,
    state TEXT NOT NULL,
    source TEXT,
    text TEXT NOT NULL,
    data_json JSONB NOT NULL
  );
  CREATE TABLE IF NOT EXISTS glossary (
    word TEXT PRIMARY KEY,
    plain TEXT NOT NULL,
    def TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_branches_session ON branches(session_id);
  CREATE INDEX IF NOT EXISTS idx_nodes_branch ON nodes(branch_id);
  CREATE INDEX IF NOT EXISTS idx_nodes_session ON nodes(session_id);
  CREATE INDEX IF NOT EXISTS idx_cards_node ON cards(node_id);
  CREATE INDEX IF NOT EXISTS idx_cards_scope ON cards(scope, state);
`;

export class HerbarioDb {
  private pool: PoolLike;
  private initPromise: Promise<void> | null = null;

  constructor(connectionStringOrPool?: string | PoolLike) {
    if (connectionStringOrPool && typeof connectionStringOrPool !== 'string') {
      this.pool = connectionStringOrPool;
    } else {
      const connectionString = connectionStringOrPool || readDatabaseUrl();
      this.pool = new Pool({ connectionString }) as unknown as PoolLike;
    }
  }

  async ensureInit(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.pool.query(SCHEMA_SQL).then(() => undefined);
    }
    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  async listSessions(): Promise<Session[]> {
    await this.ensureInit();

    const { rows: sessionRows } = await this.pool.query<{ id: string; title: string }>(
      'SELECT id, title FROM sessions ORDER BY position ASC',
    );
    if (!sessionRows.length) return [];

    const { rows: branchRows } = await this.pool.query<{
      id: string;
      session_id: string;
      name: string;
      species: string;
      closed: boolean;
    }>('SELECT id, session_id, name, species, closed FROM branches ORDER BY position ASC');

    const { rows: nodeRows } = await this.pool.query<{
      id: string;
      branch_id: string;
      data_json: KnowledgeNode | string;
    }>('SELECT id, branch_id, data_json FROM nodes ORDER BY position ASC');

    const { rows: cardRows } = await this.pool.query<{
      node_id: string;
      data_json: Card | string;
    }>('SELECT node_id, data_json FROM cards');

    const cardsByNode = new Map<string, Card[]>();
    for (const row of cardRows) {
      const list = cardsByNode.get(row.node_id) ?? [];
      list.push(parseJson<Card>(row.data_json));
      cardsByNode.set(row.node_id, list);
    }

    const nodesByBranch = new Map<string, KnowledgeNode[]>();
    for (const row of nodeRows) {
      const parsed = parseJson<KnowledgeNode>(row.data_json);
      parsed.cards = cardsByNode.get(row.id) ?? parsed.cards ?? [];
      const list = nodesByBranch.get(row.branch_id) ?? [];
      list.push(parsed);
      nodesByBranch.set(row.branch_id, list);
    }

    const branchesBySession = new Map<string, Branch[]>();
    for (const row of branchRows) {
      const list = branchesBySession.get(row.session_id) ?? [];
      list.push({
        id: row.id,
        name: row.name,
        species: row.species,
        closed: Boolean(row.closed),
        nodes: nodesByBranch.get(row.id) ?? [],
      });
      branchesBySession.set(row.session_id, list);
    }

    return sessionRows.map((s) => ({
      id: s.id,
      title: s.title,
      branches: branchesBySession.get(s.id) ?? [],
    }));
  }

  async getBranch(
    branchId: string,
  ): Promise<{ sessionId: string; sessionTitle: string; branch: Branch } | null> {
    await this.ensureInit();

    const { rows: bRows } = await this.pool.query<{
      id: string;
      session_id: string;
      name: string;
      species: string;
      closed: boolean;
      session_title: string;
    }>(
      'SELECT b.id, b.session_id, b.name, b.species, b.closed, s.title AS session_title FROM branches b JOIN sessions s ON s.id = b.session_id WHERE b.id = $1',
      [branchId],
    );
    const bRow = bRows[0];
    if (!bRow) return null;

    const { rows: nodeRows } = await this.pool.query<{
      id: string;
      data_json: KnowledgeNode | string;
    }>('SELECT id, data_json FROM nodes WHERE branch_id = $1 ORDER BY position ASC', [branchId]);

    const { rows: cardRows } = await this.pool.query<{
      node_id: string;
      data_json: Card | string;
    }>('SELECT node_id, data_json FROM cards WHERE branch_id = $1', [branchId]);

    const cardsByNode = new Map<string, Card[]>();
    for (const row of cardRows) {
      const list = cardsByNode.get(row.node_id) ?? [];
      list.push(parseJson<Card>(row.data_json));
      cardsByNode.set(row.node_id, list);
    }

    const nodes = nodeRows.map((row) => {
      const parsed = parseJson<KnowledgeNode>(row.data_json);
      parsed.cards = cardsByNode.get(row.id) ?? parsed.cards ?? [];
      return parsed;
    });

    return {
      sessionId: bRow.session_id,
      sessionTitle: bRow.session_title,
      branch: {
        id: bRow.id,
        name: bRow.name,
        species: bRow.species,
        closed: Boolean(bRow.closed),
        nodes,
      },
    };
  }

  async saveSessions(sessions: Session[]): Promise<void> {
    await this.ensureInit();
    const now = new Date().toISOString();
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM cards');
      await client.query('DELETE FROM nodes');
      await client.query('DELETE FROM branches');
      await client.query('DELETE FROM sessions');

      for (let sIdx = 0; sIdx < sessions.length; sIdx++) {
        const session = sessions[sIdx];
        await client.query(
          'INSERT INTO sessions (id, title, position, updated_at) VALUES ($1, $2, $3, $4)',
          [session.id, session.title, sIdx, now],
        );

        for (let bIdx = 0; bIdx < session.branches.length; bIdx++) {
          const branch = session.branches[bIdx];
          await client.query(
            'INSERT INTO branches (id, session_id, name, species, closed, position) VALUES ($1, $2, $3, $4, $5, $6)',
            [branch.id, session.id, branch.name, branch.species, Boolean(branch.closed), bIdx],
          );

          for (let nIdx = 0; nIdx < branch.nodes.length; nIdx++) {
            const n = branch.nodes[nIdx];
            const { cards, ...rest } = n;
            await client.query(
              'INSERT INTO nodes (id, branch_id, session_id, parent_id, title, species, prompt, esencia, status, data_json, position) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)',
              [
                n.id,
                branch.id,
                session.id,
                n.parentId ?? null,
                n.title,
                n.species,
                n.prompt,
                n.esencia,
                n.status,
                JSON.stringify({ ...rest, cards: [] }),
                nIdx,
              ],
            );

            for (const c of cards) {
              await client.query(
                'INSERT INTO cards (id, node_id, branch_id, session_id, type, scope, state, source, text, data_json) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)',
                [
                  c.id,
                  n.id,
                  branch.id,
                  session.id,
                  c.type,
                  c.scope,
                  c.state,
                  c.source ?? null,
                  c.text,
                  JSON.stringify(c),
                ],
              );
            }
          }
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteBranch(branchId: string): Promise<void> {
    await this.ensureInit();
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM branches WHERE id = $1', [branchId]);
      await client.query(
        'DELETE FROM sessions WHERE id NOT IN (SELECT DISTINCT session_id FROM branches)',
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listGlossary(): Promise<Term[]> {
    await this.ensureInit();
    const { rows } = await this.pool.query<Term>(
      'SELECT word, plain, def FROM glossary ORDER BY position ASC',
    );
    return rows;
  }

  async saveGlossary(terms: Term[]): Promise<void> {
    await this.ensureInit();
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM glossary');
      for (let i = 0; i < terms.length; i++) {
        const t = terms[i];
        await client.query(
          'INSERT INTO glossary (word, plain, def, position) VALUES ($1, $2, $3, $4) ON CONFLICT (word) DO UPDATE SET plain = EXCLUDED.plain, def = EXCLUDED.def, position = EXCLUDED.position',
          [t.word, t.plain, t.def, i],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async searchNodes(
    query: string,
    opts: { sessionId?: string; species?: string; limit?: number } = {},
  ): Promise<SearchHit[]> {
    await this.ensureInit();
    const q = query.trim();
    const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (opts.sessionId) {
      params.push(opts.sessionId);
      clauses.push(`n.session_id = $${params.length}`);
    }
    if (opts.species) {
      params.push(opts.species);
      clauses.push(`n.species = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      clauses.push(
        `(n.title ILIKE ${p} OR n.prompt ILIKE ${p} OR n.esencia ILIKE ${p} OR n.species ILIKE ${p} OR EXISTS (SELECT 1 FROM cards c WHERE c.node_id = n.id AND c.text ILIKE ${p}))`,
      );
    }

    params.push(limit);
    const limitParam = `$${params.length}`;
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';

    const { rows } = await this.pool.query<{
      session_id: string;
      branch_id: string;
      branch_name: string;
      id: string;
      data_json: KnowledgeNode | string;
    }>(
      `SELECT n.session_id, n.branch_id, b.name AS branch_name, n.id, n.data_json
       FROM nodes n
       JOIN branches b ON b.id = n.branch_id
       ${where}
       ORDER BY n.position DESC
       LIMIT ${limitParam}`,
      params,
    );

    if (!rows.length) return [];

    const nodeIds = rows.map((r) => r.id);
    const { rows: cardRows } = await this.pool.query<{
      node_id: string;
      data_json: Card | string;
    }>('SELECT node_id, data_json FROM cards WHERE node_id = ANY($1::text[])', [nodeIds]);

    const cardsByNode = new Map<string, Card[]>();
    for (const row of cardRows) {
      const list = cardsByNode.get(row.node_id) ?? [];
      list.push(parseJson<Card>(row.data_json));
      cardsByNode.set(row.node_id, list);
    }

    return rows.map((row) => {
      const parsed = parseJson<KnowledgeNode>(row.data_json);
      parsed.cards = cardsByNode.get(row.id) ?? [];
      return {
        sessionId: row.session_id,
        branchId: row.branch_id,
        branchName: row.branch_name,
        node: parsed,
      };
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

let sharedDb: HerbarioDb | null = null;

export function getDb(): HerbarioDb {
  if (!sharedDb) {
    sharedDb = new HerbarioDb();
  }
  return sharedDb;
}
