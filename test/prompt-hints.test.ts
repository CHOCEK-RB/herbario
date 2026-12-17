import { describe, expect, test } from 'bun:test';
import { appendHintToPrompt, inferHintGoal, missingPromptHints } from '../src/lib/prompt-hints';

describe('prompt-hints', () => {
  test('no muestra pistas cuando el texto es muy corto o vacío', () => {
    expect(missingPromptHints('')).toEqual([]);
    expect(missingPromptHints('hola')).toEqual([]);
  });

  test('detecta datos faltantes en diagnóstico y oculta los ya mencionados', () => {
    const initial = missingPromptHints('Mi potos tiene hojas amarillas');
    expect(initial.map((h) => h.id)).toEqual(['riego', 'sustrato', 'luz']);

    const withWater = missingPromptHints('Mi potos tiene hojas amarillas, la riego cada semana');
    expect(withWater.map((h) => h.id)).toEqual(['sustrato', 'luz', 'ubicacion']);

    const complete = missingPromptHints(
      'Mi potos en interior tiene hojas amarillas, la riego cada semana, tierra húmeda y poca luz'
    );
    expect(complete).toEqual([]);
  });

  test('prioriza lugar, luz y mascotas cuando el objetivo es elegir planta', () => {
    expect(inferHintGoal('Quiero elegir una planta fácil')).toBe('elegir');
    const hints = missingPromptHints('Quiero elegir una planta fácil');
    expect(hints.map((h) => h.id)).toEqual(['ubicacion', 'luz', 'mascotas']);
  });

  test('appendHintToPrompt une la pista respetando puntuación', () => {
    expect(appendHintToPrompt('Mi ficus pierde hojas', 'recibe sol directo')).toBe(
      'Mi ficus pierde hojas, recibe sol directo'
    );
    expect(appendHintToPrompt('Mi ficus pierde hojas.', 'recibe sol directo')).toBe(
      'Mi ficus pierde hojas. recibe sol directo'
    );
  });
});
