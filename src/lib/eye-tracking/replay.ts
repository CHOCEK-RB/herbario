import type { Fixation, GazeSample, GazeSessionReport, ReplayCheckpoint } from './types';

export interface HeatmapWindow {
  startMs: number;
  endMs: number;
  checkpoint: ReplayCheckpoint | null;
}

export function getReportDurationMs(
  report: Pick<GazeSessionReport, 'durationMs' | 'samples' | 'fixations'>
): number {
  const lastSampleT = report.samples.length > 0 ? report.samples[report.samples.length - 1].t : 0;
  const lastFixEnd =
    report.fixations.length > 0 ? report.fixations[report.fixations.length - 1].endMs : 0;
  return Math.max(report.durationMs || 0, lastSampleT, lastFixEnd, 0);
}

/**
 * Devuelve el último checkpoint con t <= timeMs (asume lista ordenada ascendentemente).
 */
export function getActiveCheckpoint(
  checkpoints: ReplayCheckpoint[],
  timeMs: number
): ReplayCheckpoint | null {
  let active: ReplayCheckpoint | null = null;
  for (const cp of checkpoints) {
    if (cp.t <= timeMs) {
      active = cp;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Calcula la ventana temporal [startMs, endMs] del mapa de calor.
 * Al superar un checkpoint, el inicio de la ventana se reinicia al instante de ese checkpoint.
 */
export function getHeatmapWindow(
  checkpoints: ReplayCheckpoint[],
  timeMs: number
): HeatmapWindow {
  const clampedTime = Math.max(0, timeMs);
  const checkpoint = getActiveCheckpoint(checkpoints, clampedTime);
  const startMs = checkpoint ? checkpoint.t : 0;
  return {
    startMs,
    endMs: Math.max(startMs, clampedTime),
    checkpoint
  };
}

function lowerBoundByT(samples: GazeSample[], targetT: number): number {
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid].t < targetT) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBoundByT(samples: GazeSample[], targetT: number): number {
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid].t <= targetT) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function sliceSamplesByWindow(
  samples: GazeSample[],
  startMs: number,
  endMs: number
): GazeSample[] {
  if (samples.length === 0 || endMs < startMs) return [];
  const lo = lowerBoundByT(samples, startMs);
  const hi = upperBoundByT(samples, endMs);
  if (lo >= hi) return [];
  return samples.slice(lo, hi);
}

export function sliceFixationsByWindow(
  fixations: Fixation[],
  startMs: number,
  endMs: number
): Fixation[] {
  if (fixations.length === 0 || endMs < startMs) return [];
  let lo = 0;
  let hi = fixations.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (fixations[mid].startMs < startMs) lo = mid + 1;
    else hi = mid;
  }
  const startIdx = lo;

  lo = startIdx;
  hi = fixations.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (fixations[mid].startMs <= endMs) lo = mid + 1;
    else hi = mid;
  }
  const endIdx = lo;

  if (startIdx >= endIdx) return [];
  return fixations.slice(startIdx, endIdx);
}

export function sampleAtTime(samples: GazeSample[], timeMs: number): GazeSample | null {
  if (samples.length === 0) return null;
  const hi = upperBoundByT(samples, timeMs);
  if (hi === 0) return null;
  return samples[hi - 1];
}

export function recentTrailSamples(
  samples: GazeSample[],
  windowStartMs: number,
  timeMs: number,
  maxPoints = 24,
  maxAgeMs = 2200
): GazeSample[] {
  if (samples.length === 0) return [];
  const trailStart = Math.max(windowStartMs, timeMs - maxAgeMs);
  const lo = lowerBoundByT(samples, trailStart);
  const hi = upperBoundByT(samples, timeMs);
  if (lo >= hi) return [];
  const start = Math.max(lo, hi - maxPoints);
  return samples.slice(start, hi);
}

export function sortCheckpoints(checkpoints: ReplayCheckpoint[]): ReplayCheckpoint[] {
  return [...checkpoints].sort((a, b) => a.t - b.t);
}

export function addCheckpointToList(
  checkpoints: ReplayCheckpoint[],
  t: number,
  label?: string
): ReplayCheckpoint[] {
  const clampedT = Math.max(0, Math.round(t));
  const nextIndex = checkpoints.length + 1;
  const cleanLabel = label?.trim() || `Checkpoint ${nextIndex}`;
  const item: ReplayCheckpoint = {
    id: `cp-${clampedT}-${Math.random().toString(36).slice(2, 7)}`,
    t: clampedT,
    label: cleanLabel
  };
  return sortCheckpoints([...checkpoints, item]);
}

export function removeCheckpointFromList(
  checkpoints: ReplayCheckpoint[],
  id: string
): ReplayCheckpoint[] {
  return checkpoints.filter((cp) => cp.id !== id);
}

export function projectGazePoint(
  point: { x: number; y: number; nx?: number; ny?: number },
  viewportWidth: number,
  viewportHeight: number
): { x: number; y: number } {
  if (
    typeof point.nx === 'number' &&
    Number.isFinite(point.nx) &&
    typeof point.ny === 'number' &&
    Number.isFinite(point.ny) &&
    viewportWidth > 0 &&
    viewportHeight > 0
  ) {
    return {
      x: Math.round(point.nx * viewportWidth),
      y: Math.round(point.ny * viewportHeight)
    };
  }
  return { x: point.x, y: point.y };
}
