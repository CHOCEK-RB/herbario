import { getDb } from '#lib/server/db';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => {
  const sessions = getDb().listSessions();
  return { sessions };
};
