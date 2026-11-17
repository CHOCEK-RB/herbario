import type { KnowledgeNode, Session, Term } from './types';
import { app, syncIdSequence } from './store.svelte';

export const STORAGE_KEY = 'herbario:v3';

interface PersistedState {
  sessions?: Session[];
  sessionId?: string;
  activeNodeId?: string;
  glossary?: Term[];
}

/** Normaliza nodos recuperados de almacenamiento tras una recarga o versión previa. */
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

/** Hidrata el estado global desde localStorage y sincroniza las tareas demo. */
export function hydrateAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as PersistedState;
      if (data.sessions?.length) {
        app.sessions = data.sessions;
        for (const session of app.sessions) {
          for (const branch of session.branches) {
            for (const node of branch.nodes) normalizeNode(node);
          }
        }
        const idx = app.sessions.findIndex((s) => s.id === data.sessionId);
        const session = app.sessions[idx >= 0 ? idx : 0];
        app.session = session;
        app.sessionId = session.id;
        const first = session.branches.flatMap((b) => b.nodes)[0]?.id ?? '';
        const savedNode = session.branches.flatMap((b) => b.nodes).find((n) => n.id === data.activeNodeId);
        app.activeNodeId = savedNode?.id ?? first;
        app.branchTarget = app.activeNodeId ? 'active' : 'new';
      }
      if (Array.isArray(data.glossary)) {
        app.glossary = data.glossary;
      }
    }
    syncIdSequence();
  } catch {
    /* localStorage corrupto o no disponible: se usa la sesión vacía */
  }
}

/** Serializa el estado actual para guardarlo en localStorage. */
export function serializeAppState(): string {
  return JSON.stringify({
    sessions: app.sessions,
    sessionId: app.sessionId,
    activeNodeId: app.activeNodeId,
    glossary: app.glossary
  });
}

/** Persiste el estado serializado en localStorage. Devuelve false si falla la cuota. */
export function saveAppState(serialized: string): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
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

export async function hydrateFromServer() {
  try {
    const res = await fetch('/api/sessions');
    if (!res.ok) return;
    const data = (await res.json()) as { sessions?: Session[] };
    if (data.sessions?.length) {
      applySessions(data.sessions);
      return;
    }
    if (app.sessions.length) {
      await saveSessionsToServer(app.sessions);
    }
  } catch {
    /* servidor no disponible: se mantiene localStorage */
  }
}

export async function saveSessionsToServer(sessions: Session[]) {
  try {
    await fetch('/api/sessions', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessions }),
    });
  } catch {
    /* offline o fallo de red: localStorage conserva el estado */
  }
}
