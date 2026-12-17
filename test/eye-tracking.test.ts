import { describe, expect, test } from 'bun:test';
import { dwellWeights } from '../src/lib/eye-tracking/dwell';
import {
  addCheckpointToList,
  getHeatmapWindow,
  projectGazePoint,
  recentTrailSamples,
  removeCheckpointFromList,
  sampleAtTime,
  sliceFixationsByWindow,
  sliceSamplesByWindow
} from '../src/lib/eye-tracking/replay';
import { REGISTERED_AOIS, type Fixation, type GazeSample } from '../src/lib/eye-tracking/types';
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

describe('replay & checkpoints', () => {
  const mkSample = (t: number, nx = 0.5, ny = 0.5): GazeSample => ({
    t,
    x: Math.round(nx * 1000),
    y: Math.round(ny * 800),
    nx,
    ny,
    aoi: 'lamina'
  });

  const mkFix = (id: number, startMs: number, endMs: number): Fixation => ({
    id,
    startMs,
    endMs,
    durationMs: endMs - startMs,
    x: 500,
    y: 400,
    nx: 0.5,
    ny: 0.5,
    aoi: 'lamina',
    sampleCount: 4
  });

  test('reinicia la ventana del mapa de calor a partir del checkpoint activo', () => {
    let cps = addCheckpointToList([], 1000, 'Tarea 2');
    cps = addCheckpointToList(cps, 3000, 'Tarea 3');

    // Antes del primer checkpoint: acumula desde 0
    const w0 = getHeatmapWindow(cps, 800);
    expect(w0.startMs).toBe(0);
    expect(w0.endMs).toBe(800);
    expect(w0.checkpoint).toBe(null);

    // Después del primer checkpoint: se reinicia desde 1000
    const w1 = getHeatmapWindow(cps, 2200);
    expect(w1.startMs).toBe(1000);
    expect(w1.endMs).toBe(2200);
    expect(w1.checkpoint?.label).toBe('Tarea 2');

    // Después del segundo checkpoint: se reinicia desde 3000
    const w2 = getHeatmapWindow(cps, 3500);
    expect(w2.startMs).toBe(3000);
    expect(w2.endMs).toBe(3500);
    expect(w2.checkpoint?.label).toBe('Tarea 3');

    // Eliminar el primer checkpoint hace que 2200 vuelva a acumular desde 0
    const reduced = removeCheckpointFromList(cps, cps[0].id);
    const wAfterRemove = getHeatmapWindow(reduced, 2200);
    expect(wAfterRemove.startMs).toBe(0);
    expect(wAfterRemove.checkpoint).toBe(null);
  });

  test('filtra muestras y fijaciones solo dentro de la ventana del checkpoint', () => {
    const samples = [mkSample(100), mkSample(500), mkSample(1000), mkSample(1500), mkSample(2200)];
    const fixations = [mkFix(1, 100, 400), mkFix(2, 1050, 1400), mkFix(3, 2100, 2400)];

    const slicedSamples = sliceSamplesByWindow(samples, 1000, 1600);
    expect(slicedSamples.map((s) => s.t)).toEqual([1000, 1500]);

    const slicedFix = sliceFixationsByWindow(fixations, 1000, 1600);
    expect(slicedFix.map((f) => f.id)).toEqual([2]);

    expect(sampleAtTime(samples, 1499)?.t).toBe(1000);
    expect(sampleAtTime(samples, 50)).toBe(null);
  });

  test('la estela reciente no cruza hacia atrás del checkpoint activo', () => {
    const samples = [mkSample(800), mkSample(950), mkSample(1050), mkSample(1200)];
    const trail = recentTrailSamples(samples, 1000, 1200, 10, 2000);
    expect(trail.map((s) => s.t)).toEqual([1050, 1200]);
  });

  test('proyecta puntos normalizados al tamaño actual del viewport', () => {
    const pt = projectGazePoint({ x: 854, y: 448, nx: 0.5, ny: 0.25 }, 1440, 900);
    expect(pt).toEqual({ x: 720, y: 225 });
  });
});
