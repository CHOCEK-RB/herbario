export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'auto' | 'low' | 'high' } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
}

const VALID_ROLES = new Set(['system', 'user', 'assistant']);
const MAX_MESSAGES = 24;
const MAX_TOTAL_CHARS = 32_000;
const MAX_IMAGE_DATA_CHARS = 1_500_000;
const MAX_IMAGES = 2;
const DATA_IMAGE_RE = /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function validateLlmPayload(
  body: unknown,
): { ok: true; messages: ChatMessage[]; stream: boolean; temperature: number } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'El cuerpo debe ser un objeto JSON.' };
  }
  const obj = body as Record<string, unknown>;
  if (!Array.isArray(obj.messages) || obj.messages.length === 0) {
    return { ok: false, error: 'Se requiere un arreglo "messages" no vacío.' };
  }
  if (obj.messages.length > MAX_MESSAGES) {
    return { ok: false, error: `Máximo ${MAX_MESSAGES} mensajes por petición.` };
  }

  let totalChars = 0;
  let imageCount = 0;
  const messages: ChatMessage[] = [];
  for (const item of obj.messages) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Cada mensaje debe ser un objeto.' };
    }
    const m = item as Record<string, unknown>;
    if (typeof m.role !== 'string' || !VALID_ROLES.has(m.role)) {
      return { ok: false, error: 'Rol de mensaje inválido.' };
    }
    if (typeof m.content === 'string') {
      if (!m.content.trim()) {
        return { ok: false, error: 'El contenido del mensaje debe ser texto no vacío.' };
      }
      totalChars += m.content.length;
      if (totalChars > MAX_TOTAL_CHARS) {
        return { ok: false, error: `El contexto supera el límite de ${MAX_TOTAL_CHARS} caracteres.` };
      }
      messages.push({ role: m.role as ChatMessage['role'], content: m.content });
      continue;
    }

    if (!Array.isArray(m.content) || m.content.length === 0 || m.content.length > 8) {
      return { ok: false, error: 'El contenido del mensaje debe ser texto no vacío.' };
    }

    const parts: ContentPart[] = [];
    for (const rawPart of m.content) {
      if (!rawPart || typeof rawPart !== 'object') {
        return { ok: false, error: 'Cada bloque de contenido debe ser un objeto.' };
      }
      const p = rawPart as Record<string, unknown>;
      if (p.type === 'text') {
        if (typeof p.text !== 'string' || !p.text.trim()) {
          return { ok: false, error: 'El bloque de texto no puede estar vacío.' };
        }
        totalChars += p.text.length;
        if (totalChars > MAX_TOTAL_CHARS) {
          return { ok: false, error: `El contexto supera el límite de ${MAX_TOTAL_CHARS} caracteres.` };
        }
        parts.push({ type: 'text', text: p.text });
      } else if (p.type === 'image_url') {
        const imgObj = p.image_url as Record<string, unknown> | undefined;
        const url = typeof imgObj?.url === 'string' ? imgObj.url.trim() : '';
        if (!DATA_IMAGE_RE.test(url)) {
          return { ok: false, error: 'Formato de imagen inválido (usa JPEG, PNG, WebP o GIF en base64).' };
        }
        if (url.length > MAX_IMAGE_DATA_CHARS) {
          return { ok: false, error: 'La imagen supera el tamaño máximo permitido (~1 MB).' };
        }
        imageCount += 1;
        if (imageCount > MAX_IMAGES) {
          return { ok: false, error: `Máximo ${MAX_IMAGES} imágenes por petición.` };
        }
        const detail =
          imgObj?.detail === 'low' || imgObj?.detail === 'high' || imgObj?.detail === 'auto'
            ? imgObj.detail
            : 'auto';
        parts.push({ type: 'image_url', image_url: { url, detail } });
      } else {
        return { ok: false, error: 'Tipo de contenido multimodal no soportado.' };
      }
    }
    messages.push({ role: m.role as ChatMessage['role'], content: parts });
  }

  const rawTemp = typeof obj.temperature === 'number' ? obj.temperature : 0.35;
  const temperature = Math.min(1, Math.max(0, rawTemp));
  return {
    ok: true,
    messages,
    stream: obj.stream === true,
    temperature,
  };
}

export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit = 20,
    private readonly windowMs = 60_000,
  ) {}

  check(key: string, now = Date.now()): { allowed: true } | { allowed: false; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    const prev = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (prev.length >= this.limit) {
      const oldest = prev[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.hits.set(key, prev);
      return { allowed: false, retryAfterSec };
    }
    prev.push(now);
    this.hits.set(key, prev);
    if (this.hits.size > 500) {
      for (const [k, times] of this.hits) {
        if (!times.some((t) => t > cutoff)) this.hits.delete(k);
      }
    }
    return { allowed: true };
  }
}

export const llmRateLimiter = new RateLimiter(20, 60_000);
