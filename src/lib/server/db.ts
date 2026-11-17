import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Branch, Card, KnowledgeNode, Session } from '../types';

export interface SearchHit {
  sessionId: string;
  branchId: string;
  branchName: string;
  node: KnowledgeNode;
}

export class HerbarioDb {
  private db: DatabaseSync;

  constructor(dbPath = 'data/herbario.sqlite') {
    if (dbPath !== ':memory:') {
      mkdirSync(dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.init();
  }

  private init() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        position INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS branches (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        name TEXT NOT NULL,
        species TEXT NOT NULL,
        closed INTEGER NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS nodes (
        id TEXT PRIMARY KEY,
        branch_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        parent_id TEXT,
        title TEXT NOT NULL,
        species TEXT NOT NULL,
        prompt TEXT NOT NULL,
        esencia TEXT NOT NULL,
        status TEXT NOT NULL,
        data_json TEXT NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        node_id TEXT NOT NULL,
        branch_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        type TEXT NOT NULL,
        scope TEXT NOT NULL,
        state TEXT NOT NULL,
        source TEXT,
        text TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_branches_session ON branches(session_id);
      CREATE INDEX IF NOT EXISTS idx_nodes_branch ON nodes(branch_id);
      CREATE INDEX IF NOT EXISTS idx_nodes_session ON nodes(session_id);
      CREATE INDEX IF NOT EXISTS idx_cards_node ON cards(node_id);
      CREATE INDEX IF NOT EXISTS idx_cards_scope ON cards(scope, state);
    `);
  }

  listSessions(): Session[] {
    const sessionRows = this.db
      .prepare('SELECT id, title FROM sessions ORDER BY position ASC')
      .all() as { id: string; title: string }[];

    if (!sessionRows.length) return [];

    const branchRows = this.db
      .prepare('SELECT id, session_id, name, species, closed FROM branches ORDER BY position ASC')
      .all() as { id: string; session_id: string; name: string; species: string; closed: number }[];

    const nodeRows = this.db
      .prepare('SELECT id, branch_id, data_json FROM nodes ORDER BY position ASC')
      .all() as { id: string; branch_id: string; data_json: string }[];

    const cardRows = this.db
      .prepare('SELECT node_id, data_json FROM cards')
      .all() as { node_id: string; data_json: string }[];

    const cardsByNode = new Map<string, Card[]>();
    for (const row of cardRows) {
      const list = cardsByNode.get(row.node_id) ?? [];
      list.push(JSON.parse(row.data_json) as Card);
      cardsByNode.set(row.node_id, list);
    }

    const nodesByBranch = new Map<string, KnowledgeNode[]>();
    for (const row of nodeRows) {
      const parsed = JSON.parse(row.data_json) as KnowledgeNode;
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

  getBranch(branchId: string): { sessionId: string; sessionTitle: string; branch: Branch } | null {
    const bRow = this.db
      .prepare(
        'SELECT b.id, b.session_id, b.name, b.species, b.closed, s.title AS session_title FROM branches b JOIN sessions s ON s.id = b.session_id WHERE b.id = ?',
      )
      .get(branchId) as
      | { id: string; session_id: string; name: string; species: string; closed: number; session_title: string }
      | undefined;

    if (!bRow) return null;

    const nodeRows = this.db
      .prepare('SELECT id, data_json FROM nodes WHERE branch_id = ? ORDER BY position ASC')
      .all(branchId) as { id: string; data_json: string }[];

    const cardRows = this.db
      .prepare('SELECT node_id, data_json FROM cards WHERE branch_id = ?')
      .all(branchId) as { node_id: string; data_json: string }[];

    const cardsByNode = new Map<string, Card[]>();
    for (const row of cardRows) {
      const list = cardsByNode.get(row.node_id) ?? [];
      list.push(JSON.parse(row.data_json) as Card);
      cardsByNode.set(row.node_id, list);
    }

    const nodes = nodeRows.map((row) => {
      const parsed = JSON.parse(row.data_json) as KnowledgeNode;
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

  saveSessions(sessions: Session[]) {
    const now = new Date().toISOString();
    const insertSession = this.db.prepare(
      'INSERT INTO sessions (id, title, position, updated_at) VALUES (?, ?, ?, ?)',
    );
    const insertBranch = this.db.prepare(
      'INSERT INTO branches (id, session_id, name, species, closed, position) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const insertNode = this.db.prepare(
      'INSERT INTO nodes (id, branch_id, session_id, parent_id, title, species, prompt, esencia, status, data_json, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );
    const insertCard = this.db.prepare(
      'INSERT INTO cards (id, node_id, branch_id, session_id, type, scope, state, source, text, data_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    );

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM cards; DELETE FROM nodes; DELETE FROM branches; DELETE FROM sessions;');
      sessions.forEach((session, sIdx) => {
        insertSession.run(session.id, session.title, sIdx, now);
        session.branches.forEach((branch, bIdx) => {
          insertBranch.run(
            branch.id,
            session.id,
            branch.name,
            branch.species,
            branch.closed ? 1 : 0,
            bIdx,
          );
          branch.nodes.forEach((n, nIdx) => {
            const { cards, ...rest } = n;
            insertNode.run(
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
            );
            for (const c of cards) {
              insertCard.run(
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
              );
            }
          });
        });
      });
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  searchNodes(
    query: string,
    opts: { sessionId?: string; species?: string; limit?: number } = {},
  ): SearchHit[] {
    const q = query.trim().toLowerCase();
    const limit = Math.min(Math.max(opts.limit ?? 30, 1), 100);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (opts.sessionId) {
      clauses.push('n.session_id = ?');
      params.push(opts.sessionId);
    }
    if (opts.species) {
      clauses.push('n.species = ?');
      params.push(opts.species);
    }
    if (q) {
      const like = `%${q}%`;
      clauses.push(
        '(LOWER(n.title) LIKE ? OR LOWER(n.prompt) LIKE ? OR LOWER(n.esencia) LIKE ? OR LOWER(n.species) LIKE ? OR EXISTS (SELECT 1 FROM cards c WHERE c.node_id = n.id AND LOWER(c.text) LIKE ?))',
      );
      params.push(like, like, like, like, like);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT n.session_id, n.branch_id, b.name AS branch_name, n.id, n.data_json
         FROM nodes n
         JOIN branches b ON b.id = n.branch_id
         ${where}
         ORDER BY n.position DESC
         LIMIT ?`,
      )
      .all(...params, limit) as {
      session_id: string;
      branch_id: string;
      branch_name: string;
      id: string;
      data_json: string;
    }[];

    return rows.map((row) => {
      const cardRows = this.db
        .prepare('SELECT data_json FROM cards WHERE node_id = ?')
        .all(row.id) as { data_json: string }[];
      const parsed = JSON.parse(row.data_json) as KnowledgeNode;
      parsed.cards = cardRows.map((c) => JSON.parse(c.data_json) as Card);
      return {
        sessionId: row.session_id,
        branchId: row.branch_id,
        branchName: row.branch_name,
        node: parsed,
      };
    });
  }

  close() {
    this.db.close();
  }
}

let sharedDb: HerbarioDb | null = null;

export function getDb(): HerbarioDb {
  if (!sharedDb) {
    sharedDb = new HerbarioDb();
  }
  return sharedDb;
}
