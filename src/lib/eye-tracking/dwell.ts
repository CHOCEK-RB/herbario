import type { GazeSample } from './types';

/** Intervalo nominal de muestreo: cada muestra representa este tiempo. */
export const NOMINAL_SAMPLE_MS = 60;

/**
 * Peso temporal de cada muestra, en múltiplos del intervalo nominal.
 * Atribuye a cada muestra el tiempo transcurrido desde la anterior, acotado
 * a [0.5, 4] para que un hueco de tracking no domine el mapa.
 */
export function dwellWeights(
  samples: Pick<GazeSample, 't'>[],
  nominalMs = NOMINAL_SAMPLE_MS
): number[] {
  if (samples.length === 0) return [];
  const nominal = nominalMs > 0 ? nominalMs : NOMINAL_SAMPLE_MS;
  const weights = new Array<number>(samples.length);
  weights[0] = 1;
  for (let i = 1; i < samples.length; i++) {
    const gap = samples[i].t - samples[i - 1].t;
    weights[i] = Math.min(4, Math.max(0.5, gap / nominal));
  }
  return weights;
}
