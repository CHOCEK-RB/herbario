import { toast } from '#lib/store.svelte';
import {
  addCheckpointToList,
  getHeatmapWindow,
  getReportDurationMs,
  removeCheckpointFromList,
  sortCheckpoints
} from './replay';
import type { GazeFileSource, GazeSessionReport, ReplayCheckpoint } from './types';

const STORAGE_PREFIX = 'herbario:gaze-checkpoints:';
export const REPLAY_SPEEDS = [0.5, 1, 2, 4, 8, 16, 32] as const;

export const replay = $state({
  active: false,
  loading: false,
  error: '',
  filename: '',
  source: 'study' as GazeFileSource | 'upload',
  report: null as GazeSessionReport | null,
  durationMs: 0,
  playing: false,
  currentTimeMs: 0,
  speed: 1 as number,
  showHeatmap: true,
  showDot: true,
  showTrail: true,
  checkpoints: [] as ReplayCheckpoint[]
});

let rafId: number | null = null;
let lastFrameAt = 0;

function loadStoredCheckpoints(filename: string): ReplayCheckpoint[] {
  if (typeof localStorage === 'undefined' || !filename) return [];
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + filename);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is ReplayCheckpoint =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ReplayCheckpoint).id === 'string' &&
        typeof (item as ReplayCheckpoint).t === 'number' &&
        typeof (item as ReplayCheckpoint).label === 'string'
    );
    return sortCheckpoints(valid);
  } catch {
    return [];
  }
}

function persistCheckpoints(filename: string, checkpoints: ReplayCheckpoint[]) {
  if (typeof localStorage === 'undefined' || !filename) return;
  try {
    localStorage.setItem(STORAGE_PREFIX + filename, JSON.stringify(checkpoints));
  } catch {
    // Ignorar errores de cuota de almacenamiento
  }
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function tick(now: number) {
  if (!replay.playing || !replay.active) {
    rafId = null;
    return;
  }
  const dt = Math.min(100, Math.max(0, now - lastFrameAt));
  lastFrameAt = now;
  const next = replay.currentTimeMs + dt * replay.speed;
  if (next >= replay.durationMs) {
    replay.currentTimeMs = replay.durationMs;
    replay.playing = false;
    rafId = null;
    return;
  }
  replay.currentTimeMs = next;
  rafId = requestAnimationFrame(tick);
}

export function playReplay() {
  if (!replay.active || !replay.report || replay.durationMs <= 0) return;
  if (replay.currentTimeMs >= replay.durationMs) {
    replay.currentTimeMs = 0;
  }
  replay.playing = true;
  lastFrameAt = performance.now();
  stopLoop();
  rafId = requestAnimationFrame(tick);
}

export function pauseReplay() {
  replay.playing = false;
  stopLoop();
}

export function toggleReplayPlayback() {
  if (replay.playing) pauseReplay();
  else playReplay();
}

export function seekReplay(timeMs: number) {
  const clamped = Math.min(Math.max(0, Math.round(timeMs)), replay.durationMs);
  replay.currentTimeMs = clamped;
}

export function setReplaySpeed(speed: number) {
  replay.speed = speed;
}

export function addReplayCheckpoint(label?: string, atMs?: number) {
  if (!replay.active || !replay.report) return;
  const t = atMs ?? replay.currentTimeMs;
  replay.checkpoints = addCheckpointToList(replay.checkpoints, t, label);
  persistCheckpoints(replay.filename, replay.checkpoints);
}

export function removeReplayCheckpoint(id: string) {
  replay.checkpoints = removeCheckpointFromList(replay.checkpoints, id);
  persistCheckpoints(replay.filename, replay.checkpoints);
}

export function clearReplayCheckpoints() {
  replay.checkpoints = [];
  persistCheckpoints(replay.filename, []);
}

export function jumpToCheckpoint(cp: ReplayCheckpoint) {
  seekReplay(cp.t);
}

export function jumpToPrevCheckpoint() {
  const prev = [...replay.checkpoints].reverse().find((cp) => cp.t < replay.currentTimeMs - 300);
  seekReplay(prev ? prev.t : 0);
}

export function jumpToNextCheckpoint() {
  const next = replay.checkpoints.find((cp) => cp.t > replay.currentTimeMs + 300);
  if (next) seekReplay(next.t);
}

export function openReplayFromReport(
  report: GazeSessionReport,
  filename: string,
  source: GazeFileSource | 'upload' = 'study'
) {
  stopLoop();
  replay.error = '';
  replay.filename = filename;
  replay.source = source;
  replay.report = report;
  replay.durationMs = getReportDurationMs(report);
  replay.currentTimeMs = 0;
  replay.playing = false;
  replay.showHeatmap = true;
  replay.showDot = true;
  replay.showTrail = true;
  replay.checkpoints = loadStoredCheckpoints(filename);
  replay.active = true;
}

export async function loadReplayFile(filename: string, source: GazeFileSource = 'study') {
  replay.loading = true;
  replay.error = '';
  try {
    const params = new URLSearchParams({ file: filename, source });
    const res = await fetch(`/api/gaze?${params.toString()}`);
    const data = (await res.json()) as { report?: GazeSessionReport; error?: string };
    if (!res.ok || !data.report) {
      throw new Error(data.error ?? `No se pudo cargar ${filename}`);
    }
    openReplayFromReport(data.report, filename, source);
    toast(`Recorrido cargado: ${filename}`);
  } catch (err) {
    replay.error = err instanceof Error ? err.message : 'Error al cargar el archivo JSON.';
    toast(replay.error);
  } finally {
    replay.loading = false;
  }
}

export async function loadReplayFromUpload(file: File) {
  replay.loading = true;
  replay.error = '';
  try {
    const text = await file.text();
    const parsed = JSON.parse(text) as GazeSessionReport;
    if (!parsed || !Array.isArray(parsed.samples)) {
      throw new Error('El JSON no tiene el formato de registro ocular (falta samples).');
    }
    openReplayFromReport(parsed, file.name, 'upload');
    toast(`Recorrido cargado: ${file.name}`);
  } catch (err) {
    replay.error = err instanceof Error ? err.message : 'Archivo JSON inválido.';
    toast(replay.error);
  } finally {
    replay.loading = false;
  }
}

export function closeReplay() {
  stopLoop();
  replay.playing = false;
  replay.active = false;
}

export function activeReplayWindow() {
  return getHeatmapWindow(replay.checkpoints, replay.currentTimeMs);
}
