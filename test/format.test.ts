import { describe, expect, test } from 'bun:test';
import { formatDate } from '../src/lib/format';

describe('formatDate', () => {
  test('fecha sin hora', () => {
    expect(formatDate('2026-11-18')).toBe('18 nov 2026');
  });

  test('fecha con hora de generatedAt', () => {
    expect(formatDate('2026-11-18 14:32')).toBe('18 nov 2026 · 14:32');
  });

  test('valor inválido pasa intacto', () => {
    expect(formatDate('sin fecha')).toBe('sin fecha');
  });
});
