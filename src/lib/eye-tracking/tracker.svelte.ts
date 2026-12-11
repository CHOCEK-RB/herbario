import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { toast } from '#lib/store.svelte';
import {
  OneEuroFilter2D,
  extractGazeFeatures,
  fitGazeModel,
  medianFeatureVector,
  predictGaze,
  type CalibrationSample,
  type ExtractedGazeFeatures,
  type GazeModel
} from './mediapipe-gaze';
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

const REGISTERED_AOI_IDS = new Set<string>(REGISTERED_AOIS.map((a) => a.id));
const SAMPLE_INTERVAL_MS = 60;
const FIXATION_RADIUS_PX = 95;
const MIN_FIXATION_MS = 150;
const FOVEA_OFFSET_PX = 36;
const MAX_SAMPLES = 30_000;
const VALIDATION_TARGETS = [
  { nx: 0.2, ny: 0.2 },
  { nx: 0.8, ny: 0.2 },
  { nx: 0.8, ny: 0.8 },
  { nx: 0.2, ny: 0.8 },
  { nx: 0.5, ny: 0.5 }
];
export const VALIDATION_TARGET_COUNT = VALIDATION_TARGETS.length;
const VALIDATION_SETTLE_MS = 450;
const VALIDATION_PER_TARGET_MS = 1200;
const BURST_FRAMES = 5;
const LOST_TRACKING_RECENTER_MS = 650;
const CURSOR_ACTIVE_MS = 2200;
const CURSOR_WEIGHT_ACTIVE = 0.24;
const CURSOR_WEIGHT_IDLE = 0.08;
const MAX_CURSOR_PULL_PX = 240;
const CLICK_RECAL_COOLDOWN_MS = 1200;
const MAX_CALIBRATION_SAMPLES = 90;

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
  worstErrorPx: number;
  errorPctDiagonal: number;
  sampleCount: number;
}

export const gaze = $state({
  status: 'idle' as TrackingStatus,
  panelOpen: false,
  heatmapVisible: false,
  dotVisible: true,
  cursorAssist: true,
  calibrated: false,
  faceDetected: false,
  validationProgress: 0,
  validationResult: null as ValidationResult | null,
  validationTarget: null as { nx: number; ny: number } | null,
  validationTargetIndex: 0,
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

let landmarker: FaceLandmarker | null = null;
let mediaStream: MediaStream | null = null;
let videoEl: HTMLVideoElement | null = null;
let previewCanvasEl: HTMLCanvasElement | null = null;
let rafId: number | null = null;
let lastVideoTime = -1;

let latestExtracted: ExtractedGazeFeatures | null = null;
let recentBurstFrames: number[][] = [];
let calibrationSamples: CalibrationSample[] = [];
let gazeModel: GazeModel | null = null;

const gazeFilter = new OneEuroFilter2D(0.85, 0.007, 1.0);
let lastSampleAt = 0;
let lastValidEyeAt = 0;
let wasPausedByBlinkOrLoss = false;
let mousePos: { x: number; y: number; at: number } | null = null;
let lastPassiveClickAt = 0;
let pointerListenersAttached = false;
let elapsedTimer: ReturnType<typeof setInterval> | null = null;
let validationTimer: ReturnType<typeof setInterval> | null = null;
let validationStartAt = 0;
let validationTargetStartedAt = 0;
let validationTargetIndex = 0;
let validationErrors: number[] = [];
let validationTargetErrors: number[] = [];
let validationTargetMeans: number[] = [];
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

export function bindGazeVideoElements(
  video: HTMLVideoElement | null,
  overlayCanvas: HTMLCanvasElement | null
) {
  videoEl = video;
  previewCanvasEl = overlayCanvas;
  if (videoEl && mediaStream && videoEl.srcObject !== mediaStream) {
    videoEl.srcObject = mediaStream;
    void videoEl.play().catch(() => undefined);
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), max);
}

function pointToAoi(x: number, y: number): AoiId {
  if (typeof document === 'undefined') return 'fuera';
  const el = document.elementFromPoint(x, y);
  if (!el) return 'fuera';
  const aoiEl = el.closest<HTMLElement>('[data-aoi]');
  const attr = aoiEl?.dataset.aoi;
  if (attr && (attr === 'modal' || REGISTERED_AOI_IDS.has(attr))) {
    return attr as AoiId;
  }
  if (el.closest('.overlay')) return 'modal';
  return 'fuera';
}

function resolveAoi(x: number, y: number): AoiId {
  if (typeof window === 'undefined') return 'fuera';
  const w = Math.max(window.innerWidth - 1, 1);
  const h = Math.max(window.innerHeight - 1, 1);
  const probes = [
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

function drawPreviewOverlay(extracted: ExtractedGazeFeatures | null) {
  if (!previewCanvasEl || !videoEl || gaze.status !== 'calibrating') return;
  const cw = videoEl.videoWidth || 320;
  const ch = videoEl.videoHeight || 240;
  if (previewCanvasEl.width !== cw) previewCanvasEl.width = cw;
  if (previewCanvasEl.height !== ch) previewCanvasEl.height = ch;

  const ctx = previewCanvasEl.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, cw, ch);

  if (!extracted) return;

  const { faceBox, leftIris, rightIris } = extracted;
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(
    faceBox.minX * cw,
    faceBox.minY * ch,
    (faceBox.maxX - faceBox.minX) * cw,
    (faceBox.maxY - faceBox.minY) * ch
  );

  ctx.fillStyle = '#38bdf8';
  for (const iris of [leftIris, rightIris]) {
    ctx.beginPath();
    ctx.arc(iris.x * cw, iris.y * ch, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function onWindowPointerMove(e: PointerEvent) {
  mousePos = { x: e.clientX, y: e.clientY, at: Date.now() };
}

function onWindowClick(e: MouseEvent) {
  if (gaze.status !== 'tracking' || !gaze.cursorAssist) return;
  if (!latestExtracted || latestExtracted.isBlinking) return;
  const target = e.target as HTMLElement | null;
  if (target?.closest('.gaze-pill, .gaze-cal-overlay, .gaze-modal')) return;

  const now = Date.now();
  if (now - lastPassiveClickAt < CLICK_RECAL_COOLDOWN_MS) return;
  lastPassiveClickAt = now;

  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const burst = recentBurstFrames.length > 0 ? recentBurstFrames : [latestExtracted.features];
  calibrationSamples.push({
    features: medianFeatureVector(burst),
    nx: clamp(e.clientX / w, 0, 1),
    ny: clamp(e.clientY / h, 0, 1)
  });
  if (calibrationSamples.length > MAX_CALIBRATION_SAMPLES) {
    calibrationSamples.shift();
  }
  const updated = fitGazeModel(calibrationSamples);
  if (updated) gazeModel = updated;
}

function attachPointerAssist() {
  if (typeof window === 'undefined' || pointerListenersAttached) return;
  window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
  window.addEventListener('click', onWindowClick, true);
  pointerListenersAttached = true;
}

function detachPointerAssist() {
  if (typeof window === 'undefined' || !pointerListenersAttached) return;
  window.removeEventListener('pointermove', onWindowPointerMove);
  window.removeEventListener('click', onWindowClick, true);
  pointerListenersAttached = false;
}

function applyCursorStabilization(rawX: number, rawY: number): { x: number; y: number } {
  if (!gaze.cursorAssist || !mousePos) return { x: rawX, y: rawY };
  const age = Date.now() - mousePos.at;
  const weight = age <= CURSOR_ACTIVE_MS ? CURSOR_WEIGHT_ACTIVE : CURSOR_WEIGHT_IDLE;
  const dx = mousePos.x - rawX;
  const dy = mousePos.y - rawY;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { x: rawX, y: rawY };

  const pull = Math.min(dist * weight, MAX_CURSOR_PULL_PX * weight);
  return {
    x: rawX + (dx / dist) * pull,
    y: rawY + (dy / dist) * pull
  };
}

function handlePredictedPoint(rawX: number, rawY: number) {
  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);

  if (gaze.status === 'validating' && !gaze.validationResult) {
    const target = VALIDATION_TARGETS[validationTargetIndex];
    const elapsed = Date.now() - validationTargetStartedAt;
    if (target && elapsed >= VALIDATION_SETTLE_MS && elapsed <= VALIDATION_PER_TARGET_MS) {
      const err = Math.hypot(rawX - target.nx * w, rawY - target.ny * h);
      validationErrors.push(err);
      validationTargetErrors.push(err);
    }
    return;
  }

  if (gaze.status !== 'tracking' || gaze.startedAt === null) return;

  const now = Date.now();
  if (now - lastSampleAt < SAMPLE_INTERVAL_MS) return;
  lastSampleAt = now;

  const stabilized = applyCursorStabilization(rawX, rawY);
  const filtered = gazeFilter.filter(stabilized.x, stabilized.y, performance.now());
  const x = Math.round(clamp(filtered.x, 0, w - 1));
  const y = Math.round(clamp(filtered.y, 0, h - 1));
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

function detectionLoop() {
  if (
    gaze.status !== 'calibrating' &&
    gaze.status !== 'validating' &&
    gaze.status !== 'tracking'
  ) {
    rafId = null;
    return;
  }

  if (landmarker && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const currentTime = videoEl.currentTime;
    if (currentTime !== lastVideoTime) {
      lastVideoTime = currentTime;
      try {
        const result = landmarker.detectForVideo(videoEl, performance.now());
        const extracted = extractGazeFeatures(result);
        latestExtracted = extracted;
        gaze.faceDetected = Boolean(extracted);

        drawPreviewOverlay(extracted);

        if (extracted && !extracted.isBlinking) {
          lastValidEyeAt = Date.now();
          if (wasPausedByBlinkOrLoss) {
            gazeFilter.reset();
            wasPausedByBlinkOrLoss = false;
          }

          // Ráfaga rodante: mediana de los últimos frames para calibrar y reajustar con clics
          recentBurstFrames.push(extracted.features);
          if (recentBurstFrames.length > BURST_FRAMES) {
            recentBurstFrames.shift();
          }

          if (gazeModel && (gaze.status === 'tracking' || gaze.status === 'validating')) {
            const pred = predictGaze(gazeModel, extracted.features);
            handlePredictedPoint(pred.nx * window.innerWidth, pred.ny * window.innerHeight);
          }
        } else if (gaze.status === 'tracking') {
          wasPausedByBlinkOrLoss = true;
          // Si se pierde el rostro o hay un parpadeo prolongado, recentrar el halo sin grabar ruido
          if (lastValidEyeAt > 0 && Date.now() - lastValidEyeAt >= LOST_TRACKING_RECENTER_MS) {
            commitActiveFixation();
            gazeFilter.reset();
            const cx = Math.round(window.innerWidth / 2);
            const cy = Math.round(window.innerHeight / 2);
            gaze.currentPoint = { x: cx, y: cy, aoi: resolveAoi(cx, cy) };
          }
        }
      } catch {
        // Ignorar errores transitorios de frame
      }
    }
  }

  rafId = requestAnimationFrame(detectionLoop);
}

function startDetectionLoop() {
  stopDetectionLoop();
  lastVideoTime = -1;
  rafId = requestAnimationFrame(detectionLoop);
}

function stopDetectionLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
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
  gazeFilter.reset();
  lastSampleAt = 0;
  lastValidEyeAt = Date.now();
  wasPausedByBlinkOrLoss = false;
  activeFixation = null;
  nextFixationId = 1;
}

export function resetCalibrationBurst() {
  recentBurstFrames = [];
}

async function ensureFaceLandmarker(): Promise<FaceLandmarker> {
  if (landmarker) return landmarker;
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
  landmarker = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: {
      modelAssetPath: '/mediapipe/face_landmarker.task',
      delegate: 'GPU'
    },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: false
  });
  return landmarker;
}

async function startCameraStream(): Promise<MediaStream> {
  if (mediaStream && mediaStream.active) return mediaStream;
  mediaStream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: 'user',
      width: { ideal: 640 },
      height: { ideal: 480 }
    },
    audio: false
  });
  if (videoEl) {
    videoEl.srcObject = mediaStream;
    await videoEl.play();
  }
  return mediaStream;
}

function stopCameraSilently() {
  stopElapsedTicker();
  stopValidationTimer();
  stopDetectionLoop();
  detachPointerAssist();
  gaze.faceDetected = false;
  latestExtracted = null;

  if (mediaStream) {
    for (const track of mediaStream.getTracks()) {
      track.stop();
    }
    mediaStream = null;
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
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

    await Promise.all([ensureFaceLandmarker(), startCameraStream()]);

    const needsCal = forceCalibration || !gaze.calibrated || !gazeModel;
    if (needsCal) {
      calibrationSamples = [];
      gazeModel = null;
      gaze.validationTarget = null;
      gaze.validationTargetIndex = 0;
      gaze.status = 'calibrating';
      startDetectionLoop();
    } else {
      beginRecordingPhase();
    }
  } catch (err) {
    stopCameraSilently();
    gaze.status = 'error';
    gaze.error =
      err instanceof Error
        ? err.message
        : 'No se pudo iniciar MediaPipe o la cámara. Revisa permisos.';
    gaze.panelOpen = true;
  }
}

export function recordCalibrationClick(x: number, y: number, pointIndex?: number): boolean {
  if (!latestExtracted) {
    toast('Rostro no detectado. Centra tu cara en la cámara.');
    return false;
  }
  if (latestExtracted.isBlinking) {
    toast('Parpadeo detectado. Mira el punto y haz clic otra vez.');
    return false;
  }
  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const burst =
    recentBurstFrames.length > 0 ? recentBurstFrames : [latestExtracted.features];
  calibrationSamples.push({
    features: medianFeatureVector(burst),
    nx: clamp(x / w, 0, 1),
    ny: clamp(y / h, 0, 1),
    point: pointIndex
  });
  return true;
}

function finishValidation() {
  stopValidationTimer();

  const w = Math.max(window.innerWidth, 1);
  const h = Math.max(window.innerHeight, 1);
  const count = validationErrors.length;
  const meanErrorPx =
    validationTargetMeans.length > 0
      ? Math.round(validationTargetMeans.reduce((a, b) => a + b, 0) / validationTargetMeans.length)
      : 0;
  const worstErrorPx =
    validationTargetMeans.length > 0 ? Math.round(Math.max(...validationTargetMeans)) : 0;
  const refRadius = Math.max(Math.min(w, h) * 0.5, 1);
  const accuracyPct =
    count > 0 ? Math.round(clamp(100 * (1 - meanErrorPx / refRadius), 0, 100)) : 0;
  const errorPctDiagonal = Number(((meanErrorPx / Math.hypot(w, h)) * 100).toFixed(1));

  gaze.validationTarget = null;
  gaze.validationProgress = 100;
  gaze.validationResult = {
    accuracyPct,
    meanErrorPx,
    worstErrorPx,
    errorPctDiagonal,
    sampleCount: count
  };
}

function advanceValidationTarget() {
  if (validationTargetErrors.length > 0) {
    validationTargetMeans.push(
      validationTargetErrors.reduce((a, b) => a + b, 0) / validationTargetErrors.length
    );
  }
  validationTargetErrors = [];

  if (validationTargetIndex + 1 < VALIDATION_TARGETS.length) {
    validationTargetIndex += 1;
    validationTargetStartedAt = Date.now();
    gaze.validationTargetIndex = validationTargetIndex;
    gaze.validationTarget = { ...VALIDATION_TARGETS[validationTargetIndex] };
    return;
  }
  finishValidation();
}

export function startValidationPhase() {
  const fitted = fitGazeModel(calibrationSamples);
  if (!fitted) {
    toast('Faltan muestras de calibración. Repite mirando cada punto.');
    restartCalibration();
    return;
  }
  gazeModel = fitted;

  stopValidationTimer();
  gaze.status = 'validating';
  gaze.validationProgress = 0;
  gaze.validationResult = null;
  validationStartAt = Date.now();
  validationTargetStartedAt = validationStartAt;
  validationTargetIndex = 0;
  validationErrors = [];
  validationTargetErrors = [];
  validationTargetMeans = [];
  gaze.validationTargetIndex = 0;
  gaze.validationTarget = { ...VALIDATION_TARGETS[0] };

  const total = VALIDATION_PER_TARGET_MS * VALIDATION_TARGETS.length;
  validationTimer = setInterval(() => {
    const elapsed = Date.now() - validationStartAt;
    gaze.validationProgress = Math.min(100, Math.round((elapsed / total) * 100));

    if (Date.now() - validationTargetStartedAt >= VALIDATION_PER_TARGET_MS) {
      advanceValidationTarget();
    }
  }, 80);
}

export function restartCalibration() {
  stopValidationTimer();
  calibrationSamples = [];
  recentBurstFrames = [];
  gazeModel = null;
  gaze.validationResult = null;
  gaze.validationProgress = 0;
  gaze.validationTarget = null;
  gaze.validationTargetIndex = 0;
  gaze.status = 'calibrating';
  startDetectionLoop();
}

export function beginRecordingPhase() {
  if (!gazeModel && calibrationSamples.length >= 6) {
    gazeModel = fitGazeModel(calibrationSamples);
  }
  stopValidationTimer();
  gaze.validationTarget = null;
  resetSessionBuffers();
  gaze.calibrated = Boolean(gazeModel);
  gaze.startedAt = Date.now();
  gaze.endedAt = null;
  gaze.status = 'tracking';
  attachPointerAssist();
  startDetectionLoop();
  startElapsedTicker();
  toast('Seguimiento ocular activo (MediaPipe)');
}

export function cancelCalibration() {
  stopCameraSilently();
  gaze.status = 'idle';
  gaze.validationTarget = null;
  gaze.panelOpen = true;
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
  if (totalDwellMs === 0 && gaze.samples.length > 0) {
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
    version: '1.1',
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
    cursorAssistEnabled: gaze.cursorAssist,
    calibrationAccuracyPct: gaze.validationResult?.accuracyPct ?? null,
    calibrationErrorPx: gaze.validationResult?.meanErrorPx ?? null,
    calibrationErrorPctDiagonal: gaze.validationResult?.errorPctDiagonal ?? null,
    calibrationWorstErrorPx: gaze.validationResult?.worstErrorPx ?? null,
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
