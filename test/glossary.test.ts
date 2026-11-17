import { describe, expect, mock, test } from 'bun:test';
import { DEFAULT_GLOSSARY } from '../src/lib/data/glossary';

const fakeApp = {
  glossary: structuredClone(DEFAULT_GLOSSARY),
  glossaryOpen: false,
  sessionId: 's1',
  searchOpen: false,
  ledgerOpen: false,
  mapOpen: false
};

mock.module('../src/lib/store/state.svelte', () => ({
  app: fakeApp,
  toast: () => {}
}));

const {
  findGlossaryTerm,
  removeGlossaryTerm,
  resetGlossary,
  upsertGlossaryTerm,
  validateTermSelection
} = await import('../src/lib/store/glossary');

describe('validateTermSelection', () => {
  test('acepta 1 a 3 palabras limpiando signos de puntuación', () => {
    expect(validateTermSelection('  sustrato, ')).toBe('sustrato');
    expect(validateTermSelection('asfixia radicular.')).toBe('asfixia radicular');
    expect(validateTermSelection('riego por inmersión')).toBe('riego por inmersión');
  });

  test('rechaza selecciones vacías, de más de 3 palabras o muy largas', () => {
    expect(validateTermSelection('   ')).toBe(null);
    expect(validateTermSelection('esta frase tiene cuatro palabras')).toBe(null);
    expect(validateTermSelection('a'.repeat(41))).toBe(null);
  });
});

describe('glossary store', () => {
  test('inicia con términos base y permite agregar, buscar, quitar y restaurar', () => {
    resetGlossary();
    const initialCount = fakeApp.glossary.length;
    expect(initialCount >= 5).toBe(true);
    expect(findGlossaryTerm('Sustrato')?.word).toBe('sustrato');

    upsertGlossaryTerm({
      word: 'turgencia',
      plain: 'firmeza de la hoja',
      def: 'Presión interna de agua que mantiene firmes hojas y tallos.'
    });
    expect(fakeApp.glossary.length).toBe(initialCount + 1);
    expect(findGlossaryTerm('TURGENCIA')?.plain).toBe('firmeza de la hoja');

    removeGlossaryTerm('turgencia');
    expect(findGlossaryTerm('turgencia')).toBe(undefined);
    expect(fakeApp.glossary.length).toBe(initialCount);
  });
});
