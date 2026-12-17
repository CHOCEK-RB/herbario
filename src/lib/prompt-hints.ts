export type HintCategoryId = 'riego' | 'sustrato' | 'luz' | 'ubicacion' | 'mascotas';

export interface HintOption {
  label: string;
  snippet: string;
}

export interface PromptHint {
  id: HintCategoryId;
  label: string;
  options: HintOption[];
}

interface HintRule extends PromptHint {
  pattern: RegExp;
}

const RULES: Record<HintCategoryId, HintRule> = {
  riego: {
    id: 'riego',
    label: 'Riego',
    pattern: /\b(riego|riego|reg[aáeéoó]|agua|encharc|cada\s+\d+\s+d[ií]a|semanal|todos\s+los\s+d[ií]as)\b/i,
    options: [
      { label: '1 vez/sem', snippet: 'la riego una vez por semana' },
      { label: '2–3 veces/sem', snippet: 'la riego 2 o 3 veces por semana' },
      { label: 'Casi no riego', snippet: 'la riego muy poco' }
    ]
  },
  sustrato: {
    id: 'sustrato',
    label: 'Tierra',
    pattern: /\b(tierra|sustrato|h[uú]med|sec[oa]|drenaje|maceta|barro|mojad)\b/i,
    options: [
      { label: 'Tierra húmeda', snippet: 'la tierra está húmeda' },
      { label: 'Tierra seca', snippet: 'la tierra está seca' },
      { label: 'Sin drenaje', snippet: 'la maceta no tiene drenaje' }
    ]
  },
  luz: {
    id: 'luz',
    label: 'Luz',
    pattern: /\b(luz|sol|sombra|ventana|oscuro|oscura|iluminac|penumbra|claridad)\b/i,
    options: [
      { label: 'Sol directo', snippet: 'recibe sol directo' },
      { label: 'Luz indirecta', snippet: 'tiene luz indirecta' },
      { label: 'Poca luz', snippet: 'está en un lugar con poca luz' }
    ]
  },
  ubicacion: {
    id: 'ubicacion',
    label: 'Lugar',
    pattern: /\b(interior|exterior|balc[oó]n|jard[ií]n|patio|terraza|sala|cuarto|habitaci[oó]n|ba[nñ]o|oficina|escritorio)\b/i,
    options: [
      { label: 'Interior', snippet: 'está en interior' },
      { label: 'Exterior', snippet: 'está en exterior' },
      { label: 'Balcón', snippet: 'está en balcón' }
    ]
  },
  mascotas: {
    id: 'mascotas',
    label: 'Mascotas',
    pattern: /\b(mascota|perro|gato|ni[nñ]o|t[oó]xic|segura)\b/i,
    options: [
      { label: 'Tengo mascotas', snippet: 'tengo mascotas en casa' },
      { label: 'Hay niños', snippet: 'hay niños pequeños en casa' },
      { label: 'Sin mascotas', snippet: 'no tengo mascotas' }
    ]
  }
};

const ORDER_BY_GOAL: Record<string, HintCategoryId[]> = {
  elegir: ['ubicacion', 'luz', 'mascotas', 'riego'],
  cuidar: ['luz', 'riego', 'sustrato', 'ubicacion'],
  diagnosticar: ['riego', 'sustrato', 'luz', 'ubicacion']
};

const MIN_CHARS = 8;
const MAX_HINTS = 3;

export function inferHintGoal(text: string, explicitGoal?: string): 'elegir' | 'cuidar' | 'diagnosticar' {
  if (explicitGoal === 'elegir' || explicitGoal === 'cuidar' || explicitGoal === 'diagnosticar') {
    return explicitGoal;
  }
  if (/\b(elegir|comprar|recomiend|qu[eé]\s+planta|regalo|busco\s+una\s+planta)\b/i.test(text)) {
    return 'elegir';
  }
  if (/\b(cuidar|cuidados|rutina|podar|abonar|trasplant)\b/i.test(text)) {
    return 'cuidar';
  }
  return 'diagnosticar';
}

export function missingPromptHints(text: string, explicitGoal?: string): PromptHint[] {
  const trimmed = text.trim();
  if (trimmed.length < MIN_CHARS) return [];

  const goal = inferHintGoal(trimmed, explicitGoal);
  const order = ORDER_BY_GOAL[goal] ?? ORDER_BY_GOAL.diagnosticar;

  const hints: PromptHint[] = [];
  for (const id of order) {
    const rule = RULES[id];
    if (!rule.pattern.test(trimmed)) {
      hints.push({ id: rule.id, label: rule.label, options: rule.options });
    }
    if (hints.length >= MAX_HINTS) break;
  }
  return hints;
}

export function appendHintToPrompt(current: string, snippet: string): string {
  const base = current.trimEnd();
  if (!base) return snippet;
  const endsWithPunct = /[.,;:!?]$/.test(base);
  const sep = endsWithPunct ? ' ' : ', ';
  return `${base}${sep}${snippet}`;
}
