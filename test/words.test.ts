import { describe, expect, test } from 'bun:test';
import { wordAt } from '../src/lib/words';

describe('wordAt', () => {
  const text = 'La turgencia indica riego, no exceso de agua.';

  test('encuentra la palabra bajo el cursor', () => {
    expect(wordAt(text, text.indexOf('turgencia') + 3)?.word).toBe('turgencia');
  });

  test('devuelve la palabra al inicio y al final del rango', () => {
    expect(wordAt(text, text.indexOf('riego'))?.word).toBe('riego');
    expect(wordAt(text, text.indexOf('riego') + 5)?.word).toBe('riego');
  });

  test('descarta palabras cortas y vacías', () => {
    expect(wordAt(text, text.indexOf(' no ') + 1)).toBe(null);
    expect(wordAt(text, text.indexOf(' de ') + 1)).toBe(null);
    expect(wordAt(text, text.indexOf(' La ') + 1)).toBe(null);
  });

  test('sin palabra bajo el offset', () => {
    expect(wordAt(text, text.length + 5)).toBe(null);
  });
});
