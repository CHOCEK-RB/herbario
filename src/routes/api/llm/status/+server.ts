import { json, type RequestHandler } from '@sveltejs/kit';
import { getOpenCodeConfig } from '#lib/server/opencode';

export const GET: RequestHandler = () => {
  const { apiKey, model } = getOpenCodeConfig();
  return json({ configured: Boolean(apiKey), model });
};
