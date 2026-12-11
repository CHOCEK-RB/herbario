import { getDb } from '#lib/server/db';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async () => {
  try {
    const db = getDb();
    const [sessions, glossary] = await Promise.all([db.listSessions(), db.listGlossary()]);
    return { sessions, glossary };
  } catch (err) {
    console.warn('[Herbario DB] No se pudo cargar estado inicial desde PostgreSQL:', err);
    return { sessions: [], glossary: [] };
  }
};
