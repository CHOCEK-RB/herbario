import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '#lib/server/db';
import type { Session, Term } from '#lib/types';

export const GET: RequestHandler = async () => {
  const db = getDb();
  const [sessions, glossary] = await Promise.all([db.listSessions(), db.listGlossary()]);
  return json({ sessions, glossary });
};

export const PUT: RequestHandler = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as {
    sessions?: unknown;
    glossary?: unknown;
  } | null;
  if (!body || !Array.isArray(body.sessions)) {
    return json({ error: 'Se requiere un arreglo "sessions".' }, { status: 400 });
  }
  const db = getDb();
  await db.saveSessions(body.sessions as Session[]);
  if (Array.isArray(body.glossary)) {
    await db.saveGlossary(body.glossary as Term[]);
  }
  return json({ ok: true, count: body.sessions.length });
};
