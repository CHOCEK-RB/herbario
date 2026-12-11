import type { FaceLandmarkerResult, NormalizedLandmark } from '@mediapipe/tasks-vision';

export interface GazeModel {
  wx: number[];
  wy: number[];
  means: number[];
  stds: number[];
  lambda: number;
  sampleCount: number;
  /** Muestras descartadas por residual alto tras el primer ajuste */
  outlierCount: number;
}

export interface CalibrationSample {
  features: number[];
  nx: number;
  ny: number;
  /** Punto de calibración de origen, para validación cruzada agrupada */
  point?: number;
}

export interface ExtractedGazeFeatures {
  features: number[];
  leftIris: { x: number; y: number };
  rightIris: { x: number; y: number };
  faceBox: { minX: number; minY: number; maxX: number; maxY: number };
  blinkScore: number;
  isBlinking: boolean;
}

const BLINK_THRESHOLD = 0.6;

function safeDiv(num: number, den: number): number {
  return Math.abs(den) < 1e-5 ? 0 : num / den;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

/**
 * Extrae 18 características invariantes a escala:
 * iris 3D + términos polinómicos (mx², my², mx·my) + blendshapes oculares + pose de cabeza.
 */
export function extractGazeFeatures(result: FaceLandmarkerResult): ExtractedGazeFeatures | null {
  const lm = result.faceLandmarks?.[0];
  if (!lm || lm.length < 474) return null;

  const get = (idx: number): NormalizedLandmark => lm[idx];

  // Ojo izquierdo
  const lOuter = get(33);
  const lInner = get(133);
  const lTop = get(159);
  const lBottom = get(145);
  const lIris = get(468);

  // Ojo derecho
  const rInner = get(362);
  const rOuter = get(263);
  const rTop = get(386);
  const rBottom = get(374);
  const rIris = get(473);

  // Referencias de cabeza
  const nose = get(1);
  const forehead = get(10);
  const chin = get(152);

  const lx = clamp(safeDiv(lIris.x - lOuter.x, lInner.x - lOuter.x) - 0.5, -0.6, 0.6);
  const ly = clamp(safeDiv(lIris.y - lTop.y, lBottom.y - lTop.y) - 0.5, -0.6, 0.6);

  const rx = clamp(safeDiv(rIris.x - rInner.x, rOuter.x - rInner.x) - 0.5, -0.6, 0.6);
  const ry = clamp(safeDiv(rIris.y - rTop.y, rBottom.y - rTop.y) - 0.5, -0.6, 0.6);

  const mx = (lx + rx) * 0.5;
  const my = (ly + ry) * 0.5;

  // Blendshapes oculares y detección de parpadeo
  const bsMap = new Map<string, number>();
  const categories = result.faceBlendshapes?.[0]?.categories;
  if (categories) {
    for (const c of categories) {
      bsMap.set(c.categoryName, c.score);
    }
  }

  const blinkL = bsMap.get('eyeBlinkLeft') ?? 0;
  const blinkR = bsMap.get('eyeBlinkRight') ?? 0;
  // Exigir ambos ojos cerrados (> 0.6) para no confundir mirar hacia abajo con un parpadeo
  const blinkScore = Math.min(blinkL, blinkR);
  const isBlinking = blinkScore > BLINK_THRESHOLD;

  const bsHorizL = (bsMap.get('eyeLookOutLeft') ?? 0) - (bsMap.get('eyeLookInLeft') ?? 0);
  const bsHorizR = (bsMap.get('eyeLookInRight') ?? 0) - (bsMap.get('eyeLookOutRight') ?? 0);
  const bsVertL = (bsMap.get('eyeLookDownLeft') ?? 0) - (bsMap.get('eyeLookUpLeft') ?? 0);
  const bsVertR = (bsMap.get('eyeLookDownRight') ?? 0) - (bsMap.get('eyeLookUpRight') ?? 0);

  // Pose de cabeza (yaw, pitch y traslación)
  const interEye = Math.hypot(rOuter.x - lOuter.x, rOuter.y - lOuter.y);
  const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y);
  const eyeMidX = (lOuter.x + rOuter.x) * 0.5;
  const faceMidY = (forehead.y + chin.y) * 0.5;

  const headYaw = clamp(safeDiv(nose.x - eyeMidX, interEye), -1, 1);
  const headPitch = clamp(safeDiv(nose.y - faceMidY, faceHeight), -1, 1);
  const faceCx = nose.x - 0.5;
  const faceCy = nose.y - 0.5;

  // Bounding box del rostro para vista previa en calibración
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < 468; i += 6) {
    const p = lm[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  // Vector de 18 características (índice 0 = sesgo constante 1)
  const features = [
    1,
    lx,
    ly,
    rx,
    ry,
    mx,
    my,
    mx * mx,
    my * my,
    mx * my,
    bsHorizL,
    bsHorizR,
    bsVertL,
    bsVertR,
    headYaw,
    headPitch,
    faceCx,
    faceCy
  ];

  return {
    features,
    leftIris: { x: lIris.x, y: lIris.y },
    rightIris: { x: rIris.x, y: rIris.y },
    faceBox: { minX, minY, maxX, maxY },
    blinkScore,
    isBlinking
  };
}

/** Calcula la mediana elemento a elemento de una ráfaga de frames para reducir ruido */
export function medianFeatureVector(frames: number[][]): number[] {
  if (frames.length === 1) return [...frames[0]];
  const d = frames[0].length;
  const out = new Array<number>(d);
  const mid = Math.floor(frames.length / 2);

  for (let i = 0; i < d; i++) {
    const vals = frames.map((f) => f[i]).sort((a, b) => a - b);
    out[i] = frames.length % 2 === 1 ? vals[mid] : (vals[mid - 1] + vals[mid]) * 0.5;
  }
  return out;
}

/** Resuelve A * x = b mediante eliminación gaussiana con pivoteo parcial */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row][col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }
    if (maxVal < 1e-10) return null;

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

function solveRidgeOnStandardized(
  Z: number[][],
  ysX: number[],
  ysY: number[],
  lambda: number
): { wx: number[]; wy: number[] } | null {
  const d = Z[0].length;
  const XtX: number[][] = Array.from({ length: d }, () => Array(d).fill(0));
  const XtyX: number[] = Array(d).fill(0);
  const XtyY: number[] = Array(d).fill(0);

  for (let n = 0; n < Z.length; n++) {
    const f = Z[n];
    const tx = ysX[n];
    const ty = ysY[n];
    for (let i = 0; i < d; i++) {
      XtyX[i] += f[i] * tx;
      XtyY[i] += f[i] * ty;
      for (let j = 0; j < d; j++) {
        XtX[i][j] += f[i] * f[j];
      }
    }
  }

  for (let i = 1; i < d; i++) {
    XtX[i][i] += lambda;
  }

  const wx = solveLinearSystem(XtX, XtyX);
  const wy = solveLinearSystem(XtX, XtyY);
  if (!wx || !wy) return null;
  return { wx, wy };
}

function computeStandardization(samples: CalibrationSample[]): {
  means: number[];
  stds: number[];
} {
  const d = samples[0].features.length;
  const n = samples.length;
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  for (let i = 1; i < d; i++) {
    let sum = 0;
    for (let k = 0; k < n; k++) sum += samples[k].features[i];
    const mean = sum / n;
    means[i] = mean;

    let sq = 0;
    for (let k = 0; k < n; k++) {
      const diff = samples[k].features[i] - mean;
      sq += diff * diff;
    }
    stds[i] = Math.max(Math.sqrt(sq / n), 1e-4);
  }
  return { means, stds };
}

function standardizeFeatures(
  features: number[],
  means: number[],
  stds: number[]
): number[] {
  return features.map((v, i) => (i === 0 ? 1 : (v - means[i]) / stds[i]));
}

/**
 * Asigna pliegues por punto de calibración: las 3 muestras de un mismo punto
 * caen siempre en el mismo pliegue, evitando que la validación cruzada las
 * reparta entre train y test y estime un error artificialmente bajo.
 */
function foldAssignments(samples: CalibrationSample[], folds: number): number[] {
  const groups = new Map<string, number[]>();
  samples.forEach((s, k) => {
    const key = s.point === undefined ? `suelta-${k}` : `punto-${s.point}`;
    const arr = groups.get(key);
    if (arr) arr.push(k);
    else groups.set(key, [k]);
  });

  const assignments = new Array<number>(samples.length).fill(0);
  let fold = 0;
  for (const indexes of groups.values()) {
    for (const k of indexes) assignments[k] = fold;
    fold = (fold + 1) % folds;
  }
  return assignments;
}

/**
 * Estandariza características (Z-score) y selecciona el mejor λ mediante
 * validación cruzada agrupada por punto, antes de entrenar el modelo final.
 * Un segundo ajuste descarta muestras con residual muy alto.
 */
export function fitGazeModel(samples: CalibrationSample[]): GazeModel | null {
  if (samples.length < 6) return null;
  const d = samples[0].features.length;
  const n = samples.length;

  const { means, stds } = computeStandardization(samples);
  const ysX = samples.map((s) => s.nx);
  const ysY = samples.map((s) => s.ny);

  const candidates = [0.05, 0.2, 0.6, 1.5, 4.0, 10.0];
  const folds = Math.min(5, n);
  const assignments = foldAssignments(samples, folds);
  let bestLambda = 0.6;
  let bestMse = Infinity;

  for (const lam of candidates) {
    let errSum = 0;
    let errCount = 0;

    for (let fold = 0; fold < folds; fold++) {
      const trainIdx: number[] = [];
      const valIdx: number[] = [];

      for (let k = 0; k < n; k++) {
        if (assignments[k] === fold) valIdx.push(k);
        else trainIdx.push(k);
      }

      if (trainIdx.length < 4 || valIdx.length === 0) continue;

      const trainSamples = trainIdx.map((k) => samples[k]);
      const trainStats = computeStandardization(trainSamples);
      const trainZ = trainSamples.map((s) =>
        standardizeFeatures(s.features, trainStats.means, trainStats.stds)
      );
      const sol = solveRidgeOnStandardized(
        trainZ,
        trainIdx.map((k) => ysX[k]),
        trainIdx.map((k) => ysY[k]),
        lam
      );
      if (!sol) continue;

      for (const idx of valIdx) {
        const f = standardizeFeatures(samples[idx].features, trainStats.means, trainStats.stds);
        let px = 0;
        let py = 0;
        for (let i = 0; i < d; i++) {
          px += f[i] * sol.wx[i];
          py += f[i] * sol.wy[i];
        }
        const dx = clamp(px, 0, 1) - ysX[idx];
        const dy = clamp(py, 0, 1) - ysY[idx];
        errSum += dx * dx + dy * dy;
        errCount += 1;
      }
    }

    if (errCount > 0) {
      const mse = errSum / errCount;
      if (mse < bestMse) {
        bestMse = mse;
        bestLambda = lam;
      }
    }
  }

  const fitOn = (indices: number[]): GazeModel | null => {
    const subset = indices.map((k) => samples[k]);
    if (subset.length < 6) return null;

    const stats = computeStandardization(subset);
    const Z = subset.map((s) => standardizeFeatures(s.features, stats.means, stats.stds));
    const sol = solveRidgeOnStandardized(
      Z,
      subset.map((s) => s.nx),
      subset.map((s) => s.ny),
      bestLambda
    );
    if (!sol) return null;

    return {
      wx: sol.wx,
      wy: sol.wy,
      means: stats.means,
      stds: stats.stds,
      lambda: bestLambda,
      sampleCount: subset.length,
      outlierCount: n - subset.length
    };
  };

  const indices = samples.map((_, k) => k);
  const initial = fitOn(indices);
  if (!initial) return null;

  // Descarta clics claramente erróneos antes del ajuste final (máx. 10%).
  const residuals = samples.map((s) => {
    const p = predictGaze(initial, s.features);
    return Math.hypot(p.nx - s.nx, p.ny - s.ny);
  });
  const sorted = [...residuals].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const cutoff = Math.max(median * 3, 0.08);
  let keep = indices.filter((k) => residuals[k] <= cutoff);

  const maxDrop = Math.floor(n * 0.1);
  if (n - keep.length > maxDrop) {
    const order = [...indices].sort((a, b) => residuals[b] - residuals[a]);
    const dropped = new Set(order.slice(0, maxDrop));
    keep = indices.filter((k) => !dropped.has(k));
  }

  if (keep.length === n) return initial;
  return fitOn(keep) ?? initial;
}

export function predictGaze(
  model: GazeModel,
  features: number[]
): { nx: number; ny: number } {
  let nx = 0;
  let ny = 0;
  for (let i = 0; i < features.length; i++) {
    const z = i === 0 ? 1 : (features[i] - model.means[i]) / model.stds[i];
    nx += z * model.wx[i];
    ny += z * model.wy[i];
  }
  return {
    nx: clamp(nx, 0, 1),
    ny: clamp(ny, 0, 1)
  };
}

/** Filtro One-Euro 1D (Casiez et al., CHI 2012): estable en fijaciones, rápido en sacadas */
class OneEuro1D {
  private prevX: number | null = null;
  private prevDx = 0;
  private prevTimeSec: number | null = null;

  constructor(
    private minCutoff: number,
    private beta: number,
    private dCutoff: number
  ) {}

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x: number, timeMs: number): number {
    const t = timeMs / 1000;
    if (this.prevX === null || this.prevTimeSec === null) {
      this.prevX = x;
      this.prevDx = 0;
      this.prevTimeSec = t;
      return x;
    }

    const dt = Math.max(t - this.prevTimeSec, 1 / 120);
    const dx = (x - this.prevX) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const edx = aD * dx + (1 - aD) * this.prevDx;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const aX = this.alpha(cutoff, dt);
    const filtered = aX * x + (1 - aX) * this.prevX;

    this.prevX = filtered;
    this.prevDx = edx;
    this.prevTimeSec = t;
    return filtered;
  }

  reset() {
    this.prevX = null;
    this.prevDx = 0;
    this.prevTimeSec = null;
  }
}

export class OneEuroFilter2D {
  private fx: OneEuro1D;
  private fy: OneEuro1D;

  constructor(minCutoff = 0.85, beta = 0.007, dCutoff = 1.0) {
    this.fx = new OneEuro1D(minCutoff, beta, dCutoff);
    this.fy = new OneEuro1D(minCutoff, beta, dCutoff);
  }

  filter(x: number, y: number, timeMs: number): { x: number; y: number } {
    return {
      x: this.fx.filter(x, timeMs),
      y: this.fy.filter(y, timeMs)
    };
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }
}
