import type { WebGazerInstance } from 'webgazer';
import { toast } from '#lib/store.svelte';
import {
  REGISTERED_AOIS,
  formatGazeFilename,
  type AoiId,
  type AoiMetrics,
  type AttentionLevel,
  type Fixation,
  type GazeSample,
  type GazeSessionReport,
  type SavedGazeFile
} from './types';

const SAMPLE_INTERVAL_MS = 60;
const FIXATION_RADIUS_PX = 95;
const MIN_FIXATION_MS = 150;
const SMOOTHING_ALPHA = 0.32;
const FOVEA_OFFSET_PX = 36;
const MAX_SAMPLES = 30_000;
const VALIDATION_DURATION_MS = 2800;
const VALIDATION_SETTLE_MS = 600;

export type TrackingStatus =
  | 'idle'
  | 'starting'
  | 'calibrating'
  | 'validating'
  | 'tracking'
  | 'error';

export interface ValidationResult {
  accuracyPct: number;
  meanErrorPx: number;
  sampleCount: number;
}

export const gaze = $state({
  status: 'idle' as TrackingStatus,
  panelOpen: false,
  heatmapVisible: false,
  dotVisible: true,
  calibrated: false,
  validationProgress: 0,
  validationResult: null as ValidationResult | null,
  startedAt: null as number | null,
  endedAt: null as number | null,
  elapsedSec: 0,
  currentPoint: null as { x: number; y: number; aoi: AoiId } | null,
  samples: [] as GazeSample[],
  fixations: [] as Fixation[],
  lastReport: null as GazeSessionReport | null,
  lastSavedPath: '',
  savedFiles: [] as SavedGazeFile[],
  saving: false,
  error: ''
});

let wg: WebGazerInstance | null = null;
let lastSampleAt = 0;
let smoothX: number | null = null;
let smoothY: number | null = null;
let elapsedTimer: ReturnType<typeof setInterval> | null = null;
let validationTimer: ReturnType<typeof setInterval> | null = null;
let validationStartAt = 0;
let validationErrors: number[] = [];
let nextFixationId = 1;

interface ActiveFixation {
  startMs: number;
  lastMs: number;
  sumX: number;
  sumY: number;
  count: number;
  aoiCounts: Record<string, number>;
}

let activeFixation: ActiveFixation | null = null;

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

function setFacePreviewVisible(visible: boolean) {
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('gaze-show-video', visible);
  }
  if (wg) {
    try {
      // Mantener showVideoPreview(true) para que Chrome no congele el <video> con display:none
      wg.showVideoPreview(true).showFaceOverlay(visible).showFaceFeedbackBox(visible);
    } catch {
      // Ignorar si los nodos internos aún no existen
    }
  }
}

function pointToAoi(x: number, y: number): AoiId {
  if (typeof document === 'undefined') return 'fuera';
  const el = document.elementFromPoint(x, y);
  if (!el) return 'fuera';
  const aoiEl = el.closest<HTMLElement>('[data-aoi]');
  const attr = aoiEl?.dataset.aoi;
  if (
    attr === 'topbar' ||
    attr === 'herbario' ||
    attr === 'lamina' ||
    attr === 'barra-cultivo' ||
    attr === 'modal'
  ) {
    return attr;
  }
  if (el.closest('.overlay')) return 'modal';
  return 'fuera';
}

/** Resuelve el AOI usando un radio foveal (±36 px) para tolerar el jitter de webcam */
function resolveAoi(x: number, y: number): AoiId {
  if (typeof window === 'undefined') return 'fuera';
  const w = Math.max(window.innerWidth - 1, 1);
  const h = Math.max(window.innerHeight - 1, 1);
  const probes: Array<{ px: number; py: number; weight: number }> = [
    { px: x, py: y, weight: 2 },
    { px: clamp(x - FOVEA_OFFSET_PX, 0, w), py: y, weight: 1 },
    { px: clamp(x + FOVEA_OFFSET_PX, 0, w), py: y, weight: 1 },
    { px: x, py: clamp(y - FOVEA_OFFSET_PX, 0, h), weight: 1 },
    { px: x, py: clamp(y + FOVEA_OFFSET_PX, 0, h), weight: 1 }
  ];

  const scores: Partial<Record<AoiId, number>> = {};
  for (const p of probes) {
    const aoi = pointToAoi(p.px, p.py);
    scores[aoi] = (scores[aoi] ?? 0) + p.weight;
  }

  let best: AoiId = 'fuera';
  let bestScore = -1;
  for (const [k, score] of Object.entries(scores)) {
    const id = k as AoiId;
    if (id === 'fuera') continue;
    if ((score ?? 0) > bestScore) {
      bestScore = score ?? 0;
      best = id;
    }
  }
  return bestScore > 0 ? best : 'fuera';
}

function dominantAoi(counts: Record<string, number>): AoiId {
  let best: AoiId = 'fuera';
  let max = -1;
  for (const [k, v] of Object.entries(counts)) {
    if (v > max) {
      max = v;
      best = k as AoiId;
    }
  }
  return best;
}

function commitActiveFixation() {
  if (!activeFixation) return;
  const durationMs = activeFixation.lastMs - activeFixation.startMs;
  if (durationMs >= MIN_FIXATION_MS && activeFixation.count > 0) {
    const cx = Math.round(activeFixation.sumX / activeFixation.count);
    const cy = Math.round(activeFixation.sumY / activeFixation.count);
    const w = Math.max(window.innerWidth, 1);
    const h = Math.max(window.innerHeight, 1);
    gaze.fixations.push({
      id: nextFixationId++,
      startMs: activeFixation.startMs,
      endMs: activeFixation.lastMs,
      durationMs,
      x: cx,
      y: cy,
      nx: Number((cx / w).toFixed(4)),
      ny: Number((cy / h).toFixed(4)),
      aoi: dominantAoi(activeFixation.aoiCounts),
      sampleCount: activeFixation.count
    });
  }
  activeFixation = null;
}

function updateFixation(t: number, x: number, y: number, aoi: AoiId) {
  if (!activeFixation) {
    activeFixation = {
      startMs: t,
      lastMs: t,
      sumX: x,
      sumY: y,
      count: 1,
      aoiCounts: { [aoi]: 1 }
    };
    return;
  }

  const cx = activeFixation.sumX / activeFixation.count;
  const cy = activeFixation.sumY / activeFixation.count;
  const dist = Math.hypot(x - cx, y - cy);

  if (dist <= FIXATION_RADIUS_PX) {
    activeFixation.lastMs = t;
    activeFixation.sumX += x;
    activeFixation.sumY += y;
    activeFixation.count += 1;
    activeFixation.aoiCounts[aoi] = (activeFixation.aoiCounts[aoi] ?? 0) + 1;
  } else {
    commitActiveFixation();
    activeFixation = {
      startMs: t,
      lastMs: t,
      sumX: x,
      sumY: y,
      count: 1,
      aoiCounts: { [aoi]: 1 }
    };
  }
}

function onGazeData(data: { x: number; y: number } | null) {
  if (!data || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;

  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const rawX = clamp(data.x, 0, w - 1);
  const rawY = clamp(data.y, 0, h - 1);

  if (gaze.status === 'validating' && !gaze.validationResult) {
    const elapsed = Date.now() - validationStartAt;
    if (elapsed >= VALIDATION_SETTLE_MS && elapsed <= VALIDATION_DURATION_MS) {
      const targetX = w / 2;
      const targetY = h / 2;
      validationErrors.push(Math.hypot(rawX - targetX, rawY - targetY));
    }
    return;
  }

  if (gaze.status !== 'tracking' || gaze.startedAt === null) return;

  const now = Date.now();
  if (now - lastSampleAt < SAMPLE_INTERVAL_MS) return;
  lastSampleAt = now;

  smoothX = smoothX === null ? rawX : smoothX + SMOOTHING_ALPHA * (rawX - smoothX);
  smoothY = smoothY === null ? rawY : smoothY + SMOOTHING_ALPHA * (rawY - smoothY);

  const x = Math.round(smoothX);
  const y = Math.round(smoothY);
  const aoi = resolveAoi(x, y);
  const t = now - gaze.startedAt;

  gaze.currentPoint = { x, y, aoi };

  if (gaze.samples.length < MAX_SAMPLES) {
    gaze.samples.push({
      t,
      x,
      y,
      nx: Number((x / w).toFixed(4)),
      ny: Number((y / h).toFixed(4)),
      aoi
    });
  }

  updateFixation(t, x, y, aoi);
}

function startElapsedTicker() {
  stopElapsedTicker();
  elapsedTimer = setInterval(() => {
    if (gaze.startedAt && gaze.status === 'tracking') {
      gaze.elapsedSec = Math.floor((Date.now() - gaze.startedAt) / 1000);
    }
  }, 1000);
}

function stopElapsedTicker() {
  if (elapsedTimer) {
    clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
}

function stopValidationTimer() {
  if (validationTimer) {
    clearInterval(validationTimer);
    validationTimer = null;
  }
}

function resetSessionBuffers() {
  gaze.samples = [];
  gaze.fixations = [];
  gaze.currentPoint = null;
  gaze.elapsedSec = 0;
  gaze.lastSavedPath = '';
  smoothX = null;
  smoothY = null;
  lastSampleAt = 0;
  activeFixation = null;
  nextFixationId = 1;
}

async function loadWebGazer(): Promise<WebGazerInstance> {
  if (wg) return wg;
  const win = window as unknown as { webgazer?: WebGazerInstance };
  if (win.webgazer) {
    wg = win.webgazer;
    return wg;
  }

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-webgazer]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('No se pudo cargar /vendor/webgazer.js')),
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = '/vendor/webgazer.js';
    script.async = true;
    script.dataset.webgazer = '1';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar /vendor/webgazer.js'));
    document.head.appendChild(script);
  });

  if (!win.webgazer) {
    throw new Error('No se pudo inicializar WebGazer en este navegador.');
  }
  wg = win.webgazer;
  return wg;
}

export async function startEyeTracking(forceCalibration = false) {
  if (typeof window === 'undefined') return;
  if (
    gaze.status === 'starting' ||
    gaze.status === 'tracking' ||
    gaze.status === 'calibrating' ||
    gaze.status === 'validating'
  ) {
    return;
  }

  gaze.error = '';
  gaze.status = 'starting';
  gaze.panelOpen = false;
  gaze.validationResult = null;
  gaze.validationProgress = 0;
  resetSessionBuffers();

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Tu navegador no soporta acceso a cámara (getUserMedia).');
    }

    const instance = await loadWebGazer();
    if (instance.params) {
      instance.params.faceMeshSolutionPath = '/vendor/mediapipe/face_mesh';
    }
    if (forceCalibration) {
      instance.clearData?.();
    }

    const needsCal = forceCalibration || !gaze.calibrated;

    instance
      .setRegression('ridge')
      .saveDataAcrossSessions(false)
      .showVideoPreview(true)
      .showFaceOverlay(needsCal)
      .showFaceFeedbackBox(needsCal)
      .showPredictionPoints(false)
      .setGazeListener((data) => onGazeData(data));

    instance.applyKalmanFilter?.(true);

    await instance.begin();
    // Evita que WebGazer use los clics y movimientos del mouse como entrenamiento continuo
    instance.removeMouseEventListeners?.();

    if (needsCal) {
      setFacePreviewVisible(true);
      gaze.status = 'calibrating';
    } else {
      setFacePreviewVisible(false);
      beginRecordingPhase();
    }
  } catch (err) {
    setFacePreviewVisible(false);
    gaze.status = 'error';
    gaze.error =
      err instanceof Error
        ? err.message
        : 'No se pudo iniciar la cámara. Revisa los permisos del navegador.';
    gaze.panelOpen = true;
  }
}

export function recordCalibrationClick(x: number, y: number) {
  if (!wg) return;
  try {
    wg.recordScreenPosition(x, y, 'click');
  } catch {
    // Ignorar fallos puntuales de muestra en calibración
  }
}

export function startValidationPhase() {
  stopValidationTimer();
  setFacePreviewVisible(false);
  gaze.status = 'validating';
  gaze.validationProgress = 0;
  gaze.validationResult = null;
  validationStartAt = Date.now();
  validationErrors = [];

  validationTimer = setInterval(() => {
    const elapsed = Date.now() - validationStartAt;
    gaze.validationProgress = Math.min(100, Math.round((elapsed / VALIDATION_DURATION_MS) * 100));

    if (elapsed >= VALIDATION_DURATION_MS) {
      stopValidationTimer();
      const count = validationErrors.length;
      const meanErrorPx =
        count > 0 ? Math.round(validationErrors.reduce((a, b) => a + b, 0) / count) : 0;
      const refRadius = Math.max(Math.min(window.innerWidth, window.innerHeight) * 0.5, 1);
      const accuracyPct =
        count > 0 ? Math.round(clamp(100 * (1 - meanErrorPx / refRadius), 0, 100)) : 0;
      gaze.validationResult = {
        accuracyPct,
        meanErrorPx,
        sampleCount: count
      };
    }
  }, 80);
}

export function restartCalibration() {
  stopValidationTimer();
  if (wg) {
    try {
      wg.clearData?.();
    } catch {
      // Ignorar
    }
  }
  gaze.validationResult = null;
  gaze.validationProgress = 0;
  setFacePreviewVisible(true);
  gaze.status = 'calibrating';
}

export function beginRecordingPhase() {
  stopValidationTimer();
  setFacePreviewVisible(false);
  resetSessionBuffers();
  gaze.calibrated = true;
  gaze.startedAt = Date.now();
  gaze.endedAt = null;
  gaze.status = 'tracking';
  startElapsedTicker();
  toast('Seguimiento ocular activo');
}

export function cancelCalibration() {
  stopValidationTimer();
  setFacePreviewVisible(false);
  stopCameraSilently();
  gaze.status = 'idle';
  gaze.panelOpen = true;
}

function stopCameraSilently() {
  stopElapsedTicker();
  stopValidationTimer();
  setFacePreviewVisible(false);
  if (wg) {
    try {
      wg.clearGazeListener();
      wg.end();
    } catch {
      // WebGazer puede lanzar si el video aún no estaba listo
    }
  }
}

function classifyAttention(pct: number, dwellMs: number): AttentionLevel {
  if (dwellMs === 0 || pct < 1) return 'ignorada';
  if (pct < 8) return 'baja';
  if (pct < 28) return 'media';
  return 'alta';
}

export function buildGazeReport(filename?: string): GazeSessionReport {
  const startMs = gaze.startedAt ?? Date.now();
  const endMs = gaze.endedAt ?? Date.now();
  const durationMs = Math.max(0, endMs - startMs);
  const finalName = filename ?? formatGazeFilename(new Date(endMs));

  const byAoi = new Map<
    AoiId,
    { label: string; dwellMs: number; fixationCount: number; sampleCount: number; ttffMs: number | null }
  >();

  for (const def of REGISTERED_AOIS) {
    byAoi.set(def.id, {
      label: def.label,
      dwellMs: 0,
      fixationCount: 0,
      sampleCount: 0,
      ttffMs: null
    });
  }

  for (const s of gaze.samples) {
    if (!byAoi.has(s.aoi)) {
      byAoi.set(s.aoi, {
        label: s.aoi === 'modal' ? 'Ventanas modales' : 'Fuera de zonas',
        dwellMs: 0,
        fixationCount: 0,
        sampleCount: 0,
        ttffMs: null
      });
    }
    byAoi.get(s.aoi)!.sampleCount += 1;
  }

  for (const f of gaze.fixations) {
    if (!byAoi.has(f.aoi)) {
      byAoi.set(f.aoi, {
        label: f.aoi === 'modal' ? 'Ventanas modales' : 'Fuera de zonas',
        dwellMs: 0,
        fixationCount: 0,
        sampleCount: 0,
        ttffMs: null
      });
    }
    const entry = byAoi.get(f.aoi)!;
    entry.dwellMs += f.durationMs;
    entry.fixationCount += 1;
    if (entry.ttffMs === null || f.startMs < entry.ttffMs) {
      entry.ttffMs = f.startMs;
    }
  }

  let totalDwellMs = 0;
  for (const entry of byAoi.values()) totalDwellMs += entry.dwellMs;
  const fallbackBySamples = totalDwellMs === 0 && gaze.samples.length > 0;
  if (fallbackBySamples) {
    for (const entry of byAoi.values()) {
      entry.dwellMs = entry.sampleCount * SAMPLE_INTERVAL_MS;
      totalDwellMs += entry.dwellMs;
    }
  }

  const aois: AoiMetrics[] = Array.from(byAoi.entries())
    .map(([id, data]) => {
      const attentionPct =
        totalDwellMs > 0 ? Number(((data.dwellMs / totalDwellMs) * 100).toFixed(1)) : 0;
      return {
        id,
        label: data.label,
        dwellMs: data.dwellMs,
        attentionPct,
        fixationCount: data.fixationCount,
        sampleCount: data.sampleCount,
        ttffMs: data.ttffMs,
        level: classifyAttention(attentionPct, data.dwellMs)
      };
    })
    .sort((a, b) => b.dwellMs - a.dwellMs);

  const registeredIds = new Set<AoiId>(REGISTERED_AOIS.map((a) => a.id));
  const focused = aois.find((a) => registeredIds.has(a.id) && a.dwellMs > 0) ?? null;
  const ignoredAois = aois
    .filter((a) => registeredIds.has(a.id) && a.level === 'ignorada')
    .map((a) => a.id);
  const lowAttentionAois = aois
    .filter((a) => registeredIds.has(a.id) && a.level === 'baja')
    .map((a) => a.id);

  return {
    version: '1.0',
    filename: finalName,
    startedAt: new Date(startMs).toISOString(),
    endedAt: new Date(endMs).toISOString(),
    durationMs,
    viewport: {
      width: typeof window !== 'undefined' ? window.innerWidth : 0,
      height: typeof window !== 'undefined' ? window.innerHeight : 0
    },
    route: typeof location !== 'undefined' ? location.pathname + location.search : '/',
    calibrated: gaze.calibrated,
    calibrationAccuracyPct: gaze.validationResult?.accuracyPct ?? null,
    calibrationErrorPx: gaze.validationResult?.meanErrorPx ?? null,
    summary: {
      totalSamples: gaze.samples.length,
      totalFixations: gaze.fixations.length,
      totalDwellMs,
      mostFocusedAoi: focused?.id ?? null,
      ignoredAois,
      lowAttentionAois
    },
    aois,
    fixations: [...gaze.fixations],
    samples: [...gaze.samples]
  };
}

export async function refreshSavedGazeFiles() {
  if (typeof fetch === 'undefined') return;
  try {
    const res = await fetch('/api/gaze');
    if (!res.ok) return;
    const data = (await res.json()) as { files?: SavedGazeFile[] };
    gaze.savedFiles = data.files ?? [];
  } catch {
    // Silencioso si el servidor no responde
  }
}

export async function saveReportToServer(report: GazeSessionReport): Promise<string | null> {
  gaze.saving = true;
  try {
    const res = await fetch('/api/gaze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: report.filename, report })
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { relativePath?: string; filename?: string };
    gaze.lastSavedPath = data.relativePath ?? `data/gaze/${report.filename}`;
    await refreshSavedGazeFiles();
    return gaze.lastSavedPath;
  } catch {
    return null;
  } finally {
    gaze.saving = false;
  }
}

export function downloadReportJson(report?: GazeSessionReport) {
  const target = report ?? gaze.lastReport ?? buildGazeReport();
  const blob = new Blob([JSON.stringify(target, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = target.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function stopEyeTracking(autoSave = true) {
  commitActiveFixation();
  stopCameraSilently();
  gaze.endedAt = Date.now();
  gaze.status = 'idle';
  gaze.currentPoint = null;

  const report = buildGazeReport();
  gaze.lastReport = report;
  gaze.panelOpen = true;

  if (autoSave && (report.samples.length > 0 || report.fixations.length > 0)) {
    const saved = await saveReportToServer(report);
    if (saved) {
      toast(`Registro guardado: ${report.filename}`);
    } else {
      toast('Sesión finalizada. Puedes descargar el JSON.');
    }
  }
}

export function openGazePanel() {
  gaze.panelOpen = true;
  void refreshSavedGazeFiles();
}

export function closeGazePanel() {
  gaze.panelOpen = false;
}
