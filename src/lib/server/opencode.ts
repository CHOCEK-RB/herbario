import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let cachedDotEnv: Record<string, string> | null = null;

function readDotEnv(): Record<string, string> {
  if (cachedDotEnv) return cachedDotEnv;
  const out: Record<string, string> = {};
  const candidates = [resolve('.env'), resolve('app/.env')];
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (key && !(key in out)) out[key] = val;
    }
    break;
  }
  cachedDotEnv = out;
  return out;
}

function serverEnv(): Record<string, string | undefined> {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  return proc?.env ?? {};
}

export function getOpenCodeConfig() {
  const env = serverEnv();
  const dot = readDotEnv();
  const apiKey = (env.OPENCODE_API_KEY || dot.OPENCODE_API_KEY || '').trim();
  const model = (env.OPENCODE_MODEL || dot.OPENCODE_MODEL || 'deepseek-v4.1-flash').trim();
  const baseUrl = (
    env.OPENCODE_BASE_URL ||
    dot.OPENCODE_BASE_URL ||
    'https://opencode.ai/zen/go/v1'
  )
    .trim()
    .replace(/\/+$/, '');
  return { apiKey, model, baseUrl };
}
