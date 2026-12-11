import { describe, expect, test } from 'bun:test';
import { dwellWeights } from '../src/lib/eye-tracking/dwell';
import { REGISTERED_AOIS } from '../src/lib/eye-tracking/types';
import {
  fitGazeModel,
  predictGaze,
  type CalibrationSample
} from '../src/lib/eye-tracking/mediapipe-gaze';

const POINTS = [
  [0.06, 0.08],
  [0.5, 0.08],
  [0.94, 0.08],
  [0.94, 0.5],
  [0.94, 0.92],
  [0.5, 0.92],
  [0.06, 0.92],
  [0.06, 0.5],
  [0.26, 0.28],
  [0.74, 0.28],
  [0.74, 0.72],
  [0.26, 0.72]
];

function sample(nx: number, ny: number, point?: number): CalibrationSample {
  const a = nx - 0.5;
  const b = ny - 0.5;
  return {
    features: [1, a, b, a * a, b * b],
    nx,
    ny,
    point
  };
}

function cleanSamples(): CalibrationSample[] {
  return POINTS.flatMap(([nx, ny], point) => [
    sample(nx, ny, point),
    sample(nx, ny, point),
    sample(nx, ny, point)
  ]);
}

describe('fitGazeModel', () => {
  test('ajusta un mapeo lineal y predice los puntos de calibración', () => {
    const model = fitGazeModel(cleanSamples());
    expect(model === null).toBe(false);
    expect(model!.outlierCount).toBe(0);

    for (const [nx, ny] of POINTS) {
      const predicted = predictGaze(model!, sample(nx, ny).features);
      expect(Math.hypot(predicted.nx - nx, predicted.ny - ny) < 0.03).toBe(true);
    }
  });

  test('descarta una muestra con etiqueta claramente errónea', () => {
    const samples = [...cleanSamples(), sample(0.5, 0.5, 99)];
    samples[samples.length - 1].nx = 0.95;
    samples[samples.length - 1].ny = 0.95;

    const model = fitGazeModel(samples);
    expect(model === null).toBe(false);
    expect(model!.outlierCount >= 1).toBe(true);

    const center = predictGaze(model!, [1, 0, 0, 0, 0]);
    expect(Math.hypot(center.nx - 0.5, center.ny - 0.5) < 0.05).toBe(true);
  });

  test('rechaza calibraciones con menos de 6 muestras', () => {
    expect(fitGazeModel(cleanSamples().slice(0, 5))).toBe(null);
  });
});

describe('dwellWeights', () => {
  test('pondera cada muestra por el tiempo transcurrido desde la anterior', () => {
    const weights = dwellWeights([{ t: 0 }, { t: 60 }, { t: 120 }, { t: 420 }, { t: 440 }]);
    expect(weights).toEqual([1, 1, 1, 4, 0.5]);
  });

  test('sin muestras no hay pesos', () => {
    expect(dwellWeights([])).toEqual([]);
  });
});

describe('REGISTERED_AOIS', () => {
  test('incluye las sub-áreas de la lámina sin duplicar ids', () => {
    const ids = REGISTERED_AOIS.map((a) => a.id);
    for (const id of [
      'lamina-head',
      'lamina-prompt',
      'lamina-answer',
      'lamina-details',
      'lamina-candidates',
      'lamina-actions',
      'lamina-refine'
    ]) {
      expect(ids).toContain(id);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});
