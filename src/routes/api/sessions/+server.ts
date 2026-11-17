import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '#lib/server/db';
import type { Session } from '#lib/types';

export const GET: RequestHandler = () => {
  const sessions = getDb().listSessions();
  return json({ sessions });
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as { sessions?: unknown } | null;
  if (!body || !Array.isArray(body.sessions)) {
    return json({ error: 'Se requiere un arreglo "sessions".' }, { status: 400 });
  }
  getDb().saveSessions(body.sessions as Session[]);
  return json({ ok: true, count: body.sessions.length });
};
