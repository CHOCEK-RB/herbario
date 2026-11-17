import type { Term } from '../types';
import { DEFAULT_GLOSSARY } from '../data/glossary';
import { defineTermWithLLM } from '../engine/llm';
import { app, toast } from './state.svelte';

const MAX_TERM_CHARS = 40;
const MAX_TERM_WORDS = 3;

/** Normaliza una selección de texto para validar si es un término consultable (1-3 palabras). */
export function validateTermSelection(raw: string): string | null {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!cleaned || cleaned.length > MAX_TERM_CHARS) return null;
  if (cleaned.split(' ').length > MAX_TERM_WORDS) return null;
  return cleaned;
}

export function openGlossary() {
  app.searchOpen = false;
  app.ledgerOpen = false;
  app.mapOpen = false;
  app.glossaryOpen = true;
}

export function findGlossaryTerm(word: string): Term | undefined {
  const key = word.trim().toLowerCase();
  if (!key) return undefined;
  return app.glossary.find((t) => t.word.toLowerCase() === key);
}

export function upsertGlossaryTerm(term: Term): Term {
  const key = term.word.trim().toLowerCase();
  const normalized: Term = {
    word: term.word.trim(),
    plain: term.plain.trim(),
    def: term.def.trim(),
  };
  const idx = app.glossary.findIndex((t) => t.word.toLowerCase() === key);
  if (idx >= 0) {
    app.glossary[idx] = normalized;
  } else {
    app.glossary.unshift(normalized);
  }
  return normalized;
}

export function removeGlossaryTerm(word: string) {
  const key = word.trim().toLowerCase();
  const prevLen = app.glossary.length;
  app.glossary = app.glossary.filter((t) => t.word.toLowerCase() !== key);
  if (app.glossary.length < prevLen) {
    toast(`«${word}» quitado del glosario`);
  }
}

export function resetGlossary() {
  app.glossary = structuredClone(DEFAULT_GLOSSARY);
  toast('Glosario inicial restaurado');
}

/**
 * Busca primero en el glosario en memoria; si no existe, consulta a la IA
 * y guarda la definición para reutilizarla en futuras láminas.
 */
export async function lookupTermWithAi(
  rawSelection: string,
  context?: { species?: string; sentence?: string },
): Promise<{ term: Term; fromCache: boolean }> {
  const clean = validateTermSelection(rawSelection) ?? rawSelection.trim();
  if (!clean) {
    throw new Error('Selecciona una palabra o frase corta (máximo 3 palabras).');
  }
  const existing = findGlossaryTerm(clean);
  if (existing) {
    return { term: existing, fromCache: true };
  }
  const defined = await defineTermWithLLM(clean, {
    ...context,
    sessionId: app.sessionId,
  });
  const saved = upsertGlossaryTerm({
    ...defined,
    // Conserva la forma exacta consultada si el modelo cambió mayúsculas/plurales levemente
    word: clean,
  });
  toast(`«${saved.word}» guardado en tu glosario`);
  return { term: saved, fromCache: false };
}
