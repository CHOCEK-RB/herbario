import { json, type RequestHandler } from '@sveltejs/kit';
import { getDb } from '#lib/server/db';

export const DELETE: RequestHandler = async ({ params }) => {
  const id = params.id?.trim();
  if (!id) return json({ error: 'Falta el id de la rama.' }, { status: 400 });
  await getDb().deleteBranch(id);
  return json({ ok: true });
};
