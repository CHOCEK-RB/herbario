const STOPWORDS = new Set([
  'para', 'pero', 'porque', 'como', 'cuando', 'donde', 'desde', 'hasta', 'entre', 'sobre',
  'también', 'tambien', 'puede', 'puedes', 'debes', 'tiene', 'tienen', 'esto', 'esta', 'este',
  'estos', 'estas', 'más', 'mas', 'muy', 'sin', 'con', 'los', 'las', 'una', 'unos', 'unas',
  'del', 'que', 'por', 'sus', 'les', 'hay', 'ser', 'son', 'ver', 'tus', 'tuya', 'cada',
]);

/** Palabra bajo un offset de texto; null si es corta o es una palabra vacía. */
export function wordAt(text: string, offset: number): { word: string; start: number; end: number } | null {
  for (const match of text.matchAll(/\p{L}[\p{L}\p{N}'’-]*/gu)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (offset < start || offset > end) continue;
    if (match[0].length < 4 || STOPWORDS.has(match[0].toLowerCase())) return null;
    return { word: match[0], start, end };
  }
  return null;
}
