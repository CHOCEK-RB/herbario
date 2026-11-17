import { json, type RequestHandler } from '@sveltejs/kit';
import { llmRateLimiter, validateLlmPayload } from '#lib/server/guard';
import { getOpenCodeConfig } from '#lib/server/opencode';

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
  const { apiKey, model: defaultModel, baseUrl } = getOpenCodeConfig();

  if (!apiKey) {
    return json({ error: 'Falta OPENCODE_API_KEY en app/.env' }, { status: 503 });
  }

  const clientKey = getClientAddress() || 'local';
  const rate = llmRateLimiter.check(clientKey);
  if (!rate.allowed) {
    return json(
      { error: 'Demasiadas consultas seguidas. Espera unos segundos.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfterSec) } },
    );
  }

  const rawBody = await request.json().catch(() => null);
  const validated = validateLlmPayload(rawBody);
  if (!validated.ok) {
    return json({ error: validated.error }, { status: 400 });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120000);
  const onAbort = () => controller.abort();
  request.signal.addEventListener('abort', onAbort, { once: true });

  try {
    const obj = rawBody as Record<string, unknown>;
    const payload: Record<string, unknown> = {
      model: typeof obj.model === 'string' && obj.model.trim() ? obj.model.trim() : defaultModel,
      temperature: validated.temperature,
      stream: validated.stream,
      response_format: obj.response_format ?? { type: 'json_object' },
      messages: validated.messages,
    };

    const sessionHeader =
      request.headers.get('x-opencode-session')?.trim() || 'herbario-dev-session';

    const upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'x-opencode-session': sessionHeader,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (upstream.ok && validated.stream && upstream.body) {
      return new Response(upstream.body, {
        status: upstream.status,
        headers: {
          'Content-Type':
            upstream.headers.get('content-type') || 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
        },
      });
    }

    const text = await upstream.text();
    return new Response(text, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error consultando OpenCode Go';
    return json({ error: message }, { status: 502 });
  } finally {
    clearTimeout(timeout);
    request.signal.removeEventListener('abort', onAbort);
  }
};
