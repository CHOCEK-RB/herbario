import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '#lib/server/db';

export const GET: RequestHandler = async ({ url }) => {
  const q = url.searchParams.get('q') ?? '';
  const species = url.searchParams.get('species') || undefined;
  const sessionId = url.searchParams.get('sessionId') || undefined;
  const limitParam = Number(url.searchParams.get('limit') ?? '30');
  const limit = Number.isFinite(limitParam) ? limitParam : 30;

  const hits = await getDb().searchNodes(q, { sessionId, species, limit });
  return json({ hits });
};
