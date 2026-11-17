import type {
  Branch,
  Brief,
  Candidate,
  Card,
  CardType,
  Confidence,
  KnowledgeNode,
  PetSafety,
  PlantArt,
  Scope,
  Term,
} from "../types";
import { card } from "../data/factory";
import type { Generated } from "./generator";

export type Registry = "llano" | "divulgativo" | "experto";

export interface LlmParams {
  input: string;
  branch: Branch;
  brief: Brief;
  image?: string;
  sessionId?: string;
  registry?: Registry;
  parent?: KnowledgeNode;
  activeCards?: Card[];
  signal?: AbortSignal;
  onPartial?: (partial: { esencia?: string; done?: number }) => void;
}

const VALID_ART = new Set<PlantArt>([
  "upright",
  "stems",
  "rosette",
  "trailing",
  "cactus",
  "fern",
  "orchid",
  "palm",
]);

const VALID_PETS = new Set<PetSafety>(["segura", "precaucion", "toxica"]);
const VALID_CARD_TYPES = new Set<CardType>(["hecho", "supuesto", "preferencia", "artefacto"]);
const VALID_CONF = new Set<Confidence>(["alta", "media", "baja"]);
const VALID_SCOPE = new Set<Scope>(["hilo", "especie", "global"]);

const SYSTEM_PROMPT = `Eres Herbario, un asistente educativo de botánica y cuidado de plantas.
Reglas obligatorias:
1. IA generativa, nunca agente: explica, sintetiza, pregunta para precisar y traduce jerga. NUNCA propongas ejecutar acciones externas (comprar, agendar, enviar avisos).
2. Transparencia epistémica: separa los datos explícitos del usuario (type: "hecho", source: "usuario") de tus inferencias o supuestos editables (type: "supuesto", source: "ia", con confidence: "alta"|"media"|"baja").
3. Responde ÚNICAMENTE con un objeto JSON válido (sin texto adicional ni bloques markdown) con exactamente estas claves:
{
  "species": "Nombre común, 'Selección' si elige planta o 'Sin definir' si no se indica especie",
  "esencia": "Síntesis directa en 1-2 frases",
  "actions": ["Paso observable 1", "Paso 2", "Paso 3"],
  "params": [{ "label": "Luz", "value": "..." }, { "label": "Riego", "value": "..." }],
  "sections": [{ "title": "Por qué pasa", "body": "..." }, { "title": "Qué vigilar", "body": "..." }],
  "cards": [{
    "type": "hecho | supuesto | preferencia | artefacto",
    "text": "afirmación breve y editable",
    "detail": "por qué importa o qué cambia si es falso",
    "confidence": "alta | media | baja",
    "scope": "hilo | especie | global",
    "source": "usuario | ia"
  }],
  "milestones": ["Diagnóstico", "Acciones", "Parámetros"],
  "candidates": []
}
Solo llena "candidates" (3 opciones) cuando el objetivo sea elegir/comprar una planta (brief.goal === "elegir" o el usuario pida recomendaciones de compra); cada candidato requiere:
{ "id": "slug", "name": "Nombre", "scientific": "Especie", "art": "upright|stems|rosette|trailing|cactus|fern|orchid|palm", "color": "#hex", "fit": "por qué encaja", "needs": "cuidado clave", "light": "...", "water": "...", "size": "...", "difficulty": 1|2|3, "pets": "segura|precaucion|toxica" }.
Si no aplica elegir planta, omite "candidates" o déjalo vacío [].`;

function compactBrief(brief: Brief): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(brief)) {
    if (typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out;
}

const REGISTRY_HINT: Record<Registry, string> = {
  llano: "Registro llano: usa vocabulario cotidiano y evita tecnicismos salvo que sean imprescindibles.",
  divulgativo: "Registro divulgativo: tono claro con términos botánicos básicos explicados en lenguaje llano.",
  experto: "Registro experto: puedes usar terminología botánica precisa acompañándola siempre de su equivalente llano en 'terms'.",
};

export function buildLineageMessages(
  branch: Branch,
  parent?: KnowledgeNode,
  maxTurns = 4,
): { role: "user" | "assistant"; content: string }[] {
  if (!parent) return [];
  const byId = new Map(branch.nodes.map((n) => [n.id, n]));
  const chain: KnowledgeNode[] = [];
  let cursor: KnowledgeNode | undefined = parent;
  while (cursor && chain.length < maxTurns) {
    chain.push(cursor);
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined;
  }
  chain.reverse();

  const messages: { role: "user" | "assistant"; content: string }[] = [];
  for (const node of chain) {
    const userPrompt = node.prompt?.trim() || node.title;
    messages.push({ role: "user", content: userPrompt });
    if (node.esencia) {
      const summary = [
        `Especie: ${node.species || branch.species || "Sin definir"}`,
        `Síntesis: ${node.esencia}`,
        node.actions.length ? `Pasos: ${node.actions.join(" | ")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      messages.push({ role: "assistant", content: summary });
    }
  }
  return messages;
}

function buildUserMessage({
  input,
  branch,
  brief,
  image,
  registry = "divulgativo",
  activeCards = [],
}: LlmParams): string {
  const briefData = compactBrief(brief);
  const cardsText = activeCards
    .filter((c) => c.state !== "ignorado")
    .slice(0, 12)
    .map((c) => `- [${c.type} · ${c.state} · ${c.source ?? "ia"}] ${c.text}`)
    .join("\n");

  const paramsImageHint = image
    ? "Fotografía adjunta: observa la imagen de la planta para identificar rasgos, síntomas o especie, e indica qué ves y qué sigue siendo incierto."
    : "";

  const parts = [
    `Consulta del usuario: ${input}`,
    `Especie / hilo actual: ${branch.species || branch.name || "Sin definir"}`,
    REGISTRY_HINT[registry],
    Object.keys(briefData).length ? `Brief: ${JSON.stringify(briefData)}` : "Brief: sin completar",
  ];

  if (paramsImageHint) {
    parts.push(paramsImageHint);
  }

  if (cardsText) {
    parts.push(`Contexto activo del hilo/especie:\n${cardsText}`);
  }
  return parts.join("\n\n");
}

function extractJson(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("La respuesta del modelo no contiene un JSON válido.");
  }
  return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v.trim() : fallback;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((item) => asString(item)).filter(Boolean);
}

function normalizeTerms(v: unknown): Term[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const word = asString(o.word);
      const plain = asString(o.plain);
      const def = asString(o.def);
      if (!word || !plain) return null;
      return { word, plain, def: def || plain };
    })
    .filter((t): t is Term => Boolean(t));
}

function normalizePairs(v: unknown, k1: string, k2: string): { [k: string]: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const o = item as Record<string, unknown>;
      const a = asString(o[k1]);
      const b = asString(o[k2]);
      if (!a || !b) return null;
      return { [k1]: a, [k2]: b };
    })
    .filter((x): x is { [k: string]: string } => Boolean(x));
}

function normalizeCards(v: unknown): Card[] {
  if (!Array.isArray(v)) return [];
  const out: Card[] = [];
  for (const item of v) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const text = asString(o.text);
    if (!text) continue;
    const rawType = asString(o.type) as CardType;
    const type: CardType = VALID_CARD_TYPES.has(rawType) ? rawType : "supuesto";
    const rawConf = asString(o.confidence) as Confidence;
    const rawScope = asString(o.scope) as Scope;
    const source = o.source === "usuario" || type === "hecho" ? "usuario" : "ia";
    out.push(
      card(type, text, {
        detail: asString(o.detail) || undefined,
        confidence: type === "supuesto" ? (VALID_CONF.has(rawConf) ? rawConf : "media") : undefined,
        scope: VALID_SCOPE.has(rawScope) ? rawScope : undefined,
        source,
      }),
    );
  }
  return out;
}

function normalizeCandidates(v: unknown): Candidate[] | undefined {
  if (!Array.isArray(v) || !v.length) return undefined;
  const out: Candidate[] = [];
  for (let i = 0; i < v.length; i++) {
    const item = v[i];
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const name = asString(o.name);
    if (!name) continue;
    const rawArt = asString(o.art) as PlantArt;
    const rawPets = asString(o.pets) as PetSafety;
    const diff = o.difficulty === 1 || o.difficulty === 2 || o.difficulty === 3 ? o.difficulty : 2;
    out.push({
      id: asString(o.id) || `cand-${i + 1}`,
      name,
      scientific: asString(o.scientific) || name,
      art: VALID_ART.has(rawArt) ? rawArt : "upright",
      color: asString(o.color) || "#4b7b5b",
      fit: asString(o.fit),
      needs: asString(o.needs),
      light: asString(o.light),
      water: asString(o.water),
      size: asString(o.size),
      difficulty: diff,
      pets: VALID_PETS.has(rawPets) ? rawPets : "precaucion",
    });
  }
  return out.length ? out : undefined;
}

export function parseLlmContent(
  raw: string,
  fallbackSpecies = "Planta",
): Generated {
  const parsed = extractJson(raw);
  const esencia = asString(parsed.esencia);
  if (!esencia) {
    throw new Error("El JSON devuelto no incluye 'esencia'.");
  }

  const actions = asStringArray(parsed.actions);
  const sections = normalizePairs(parsed.sections, "title", "body") as {
    title: string;
    body: string;
  }[];
  const paramsList = normalizePairs(parsed.params, "label", "value") as {
    label: string;
    value: string;
  }[];
  const milestones = asStringArray(parsed.milestones);
  const candidates = normalizeCandidates(parsed.candidates);

  return {
    species: asString(parsed.species) || fallbackSpecies,
    esencia,
    terms: normalizeTerms(parsed.terms),
    actions,
    params: paramsList,
    sections,
    cards: normalizeCards(parsed.cards),
    milestones: milestones.length ? milestones : ["Diagnóstico", "Acciones", "Parámetros"],
    candidates,
  };
}

function extractPartialEsencia(raw: string): string | undefined {
  const m = raw.match(/"esencia"\s*:\s*"((?:[^"\\]|\\.)*)/);
  if (!m) return undefined;
  return m[1]
    .replace(/\\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, "\\")
    .trim();
}

function estimateMilestoneDone(raw: string): number {
  if (/"params"\s*:/.test(raw)) return 2;
  if (/"actions"\s*:/.test(raw) || /"esencia"\s*:/.test(raw)) return 1;
  return 0;
}

async function readSseCompletion(
  res: Response,
  onPartial?: (partial: { esencia?: string; done?: number }) => void,
): Promise<{ content: string; model?: string }> {
  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error("El navegador no soporta lectura de streaming.");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let content = "";
  let model: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let nl = buffer.indexOf("\n");
    while (nl !== -1) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      nl = buffer.indexOf("\n");

      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      try {
        const chunk = JSON.parse(payload) as {
          model?: string;
          choices?: { delta?: { content?: string }; message?: { content?: string } }[];
        };
        if (chunk.model && !model) model = chunk.model;
        const delta =
          chunk.choices?.[0]?.delta?.content ??
          chunk.choices?.[0]?.message?.content ??
          "";
        if (delta) {
          content += delta;
          if (onPartial) {
            onPartial({
              esencia: extractPartialEsencia(content),
              done: estimateMilestoneDone(content),
            });
          }
        }
      } catch {
        /* ignora fragmentos SSE incompletos o comentarios */
      }
    }
  }

  return { content, model };
}

export async function generateWithLLM(
  params: LlmParams,
): Promise<{ generated: Generated; model: string }> {
  const opencodeSession = params.sessionId
    ? `${params.sessionId}:${params.branch.id}`
    : params.branch.id;

  const history = buildLineageMessages(params.branch, params.parent);

  const userText = buildUserMessage(params);
  const userContent = params.image
    ? [
        { type: "text", text: userText },
        { type: "image_url", image_url: { url: params.image, detail: "auto" } },
      ]
    : userText;

  const res = await fetch("/api/llm", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-opencode-session": opencodeSession,
    },
    signal: params.signal,
    body: JSON.stringify({
      temperature: 0.35,
      stream: true,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        ...history,
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${errText || res.statusText}`);
  }

  const contentType = res.headers.get("content-type") || "";
  let content: string | undefined;
  let model: string | undefined;

  if (contentType.includes("text/event-stream")) {
    const streamed = await readSseCompletion(res, params.onPartial);
    content = streamed.content;
    model = streamed.model;
  } else {
    const data = (await res.json()) as {
      model?: string;
      choices?: { message?: { content?: string } }[];
    };
    content = data.choices?.[0]?.message?.content;
    model = data.model;
  }

  if (!content) {
    throw new Error("El modelo devolvió una respuesta vacía.");
  }

  return {
    generated: parseLlmContent(content, params.branch.species || "Planta"),
    model: model || "deepseek-v4.1-flash",
  };
}

const TERM_SYSTEM_PROMPT = `Eres Herbario, un diccionario educativo de botánica y cuidado de plantas.
Explica el término o frase corta solicitada en español claro y cotidiano.
Responde ÚNICAMENTE con un objeto JSON válido (sin markdown ni texto extra) con exactamente estas 3 claves:
{
  "word": "término consultado",
  "plain": "equivalente en lenguaje llano (2 a 5 palabras)",
  "def": "definición corta y precisa en 1-2 frases (máximo 180 caracteres)"
}`;

/** Consulta a la IA una definición corta y precisa para un término puntual. */
export async function defineTermWithLLM(
  word: string,
  context?: { species?: string; sentence?: string; sessionId?: string },
): Promise<Term> {
  const cleanWord = word.trim();
  if (!cleanWord) {
    throw new Error("Selecciona una palabra o frase corta para consultar.");
  }

  const lines = [`Término a definir: "${cleanWord}"`];
  if (context?.species) lines.push(`Planta / contexto: ${context.species}`);
  if (context?.sentence) lines.push(`Frase donde aparece: "${context.sentence.slice(0, 240)}"`);

  const res = await fetch("/api/llm", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-opencode-session": context?.sessionId ? `${context.sessionId}:glossary` : "herbario-glossary",
    },
    body: JSON.stringify({
      temperature: 0.2,
      stream: false,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: TERM_SYSTEM_PROMPT },
        { role: "user", content: lines.join("\n") },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${errText || res.statusText}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("El modelo no devolvió una definición.");
  }

  const parsed = extractJson(content);
  const plain = asString(parsed.plain);
  const def = asString(parsed.def);
  if (!plain && !def) {
    throw new Error("La respuesta no incluye definición válida.");
  }
  return {
    word: asString(parsed.word) || cleanWord,
    plain: plain || cleanWord,
    def: def || plain,
  };
}
