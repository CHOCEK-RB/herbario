import type { KnowledgeNode, Session, Term } from './types';
import { app, syncIdSequence } from './store.svelte';

/** Normaliza nodos recuperados de la base de datos tras una recarga. */
function normalizeNode(node: KnowledgeNode) {
  // Un estado «generando» guardado no tiene temporizador al recargar:
  // se recupera como borrador para que no quede un Detener fantasma.
  if (node.status === 'generando') {
    node.status = node.done >= node.milestones.length ? 'lista' : 'borrador';
  }
  // Láminas antiguas pueden tener dos secciones con el mismo título.
  const sections = new Map<string, { title: string; body: string }>();
  for (const section of node.sections) {
    const already = sections.get(section.title);
    if (already) already.body = `${already.body} ${section.body}`;
    else sections.set(section.title, { ...section });
  }
  node.sections = [...sections.values()];
}

function applySessions(sessions: Session[]) {
  for (const session of sessions) {
    for (const branch of session.branches) {
      for (const node of branch.nodes) normalizeNode(node);
    }
  }
  app.sessions = sessions;
  const idx = app.sessions.findIndex((s) => s.id === app.sessionId);
  const current = app.sessions[idx >= 0 ? idx : 0];
  if (current) {
    app.session = current;
    app.sessionId = current.id;
    const all = current.branches.flatMap((b) => b.nodes);
    const keep = all.find((n) => n.id === app.activeNodeId);
    app.activeNodeId = keep?.id ?? all[0]?.id ?? '';
    app.branchTarget = app.activeNodeId ? 'active' : 'new';
  }
  syncIdSequence();
}

/** Hidrata el estado global directamente desde PostgreSQL a través de la API. */
export async function hydrateFromServer(): Promise<boolean> {
  try {
    const res = await fetch('/api/sessions');
    if (!res.ok) return false;
    const data = (await res.json()) as { sessions?: Session[]; glossary?: Term[] };
    if (data.sessions?.length) {
      applySessions(data.sessions);
    } else {
      syncIdSequence();
    }
    if (Array.isArray(data.glossary) && data.glossary.length) {
      app.glossary = data.glossary;
    }
    return true;
  } catch {
    return false;
  }
}

export async function deleteBranchOnServer(branchId: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/branches/${encodeURIComponent(branchId)}`, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveSessionsToServer(sessions: Session[], glossary?: Term[]): Promise<boolean> {
  try {
    const res = await fetch('/api/sessions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessions, ...(glossary ? { glossary } : {}) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
