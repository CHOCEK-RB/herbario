<script lang="ts">
  import { CheckCircle2, Download, Eye, EyeOff, Flame, Play, RotateCcw, Square, X } from '@lucide/svelte';
  import {
    beginRecordingPhase,
    bindGazeVideoElements,
    buildGazeReport,
    cancelCalibration,
    closeGazePanel,
    downloadReportJson,
    gaze,
    openGazePanel,
    recordCalibrationClick,
    resetCalibrationBurst,
    restartCalibration,
    startEyeTracking,
    startValidationPhase,
    stopEyeTracking,
    VALIDATION_TARGET_COUNT
  } from '#lib/eye-tracking/tracker.svelte';
  import { dwellWeights } from '#lib/eye-tracking/dwell';
  import { REGISTERED_AOIS, type AoiId } from '#lib/eye-tracking/types';

  const CLICKS_PER_POINT = 3;
  const CAL_POINTS = [
    { id: 0, left: 6, top: 8 },
    { id: 1, left: 50, top: 8 },
    { id: 2, left: 94, top: 8 },
    { id: 3, left: 94, top: 50 },
    { id: 4, left: 94, top: 92 },
    { id: 5, left: 50, top: 92 },
    { id: 6, left: 6, top: 92 },
    { id: 7, left: 6, top: 50 },
    { id: 8, left: 26, top: 28 },
    { id: 9, left: 74, top: 28 },
    { id: 10, left: 74, top: 72 },
    { id: 11, left: 26, top: 72 }
  ];

  let activeStep = $state(0);
  let stepClicks = $state(0);
  let heatmapCanvas = $state<HTMLCanvasElement | null>(null);
  let videoEl = $state<HTMLVideoElement | null>(null);
  let previewCanvas = $state<HTMLCanvasElement | null>(null);

  $effect(() => {
    bindGazeVideoElements(videoEl, previewCanvas);
  });

  const liveReport = $derived.by(() => {
    if (gaze.status === 'tracking') {
      void gaze.samples.length;
      void gaze.fixations.length;
      return buildGazeReport();
    }
    return gaze.lastReport;
  });

  $effect(() => {
    if (gaze.status === 'calibrating') {
      activeStep = 0;
      stepClicks = 0;
      resetCalibrationBurst();
    }
  });

  function clickActiveCalPoint(event: MouseEvent) {
    const ok = recordCalibrationClick(event.clientX, event.clientY, activeStep);
    if (!ok) return;
    const nextClicks = stepClicks + 1;
    if (nextClicks >= CLICKS_PER_POINT) {
      resetCalibrationBurst();
      if (activeStep + 1 >= CAL_POINTS.length) {
        startValidationPhase();
      } else {
        activeStep += 1;
        stepClicks = 0;
      }
    } else {
      stepClicks = nextClicks;
    }
  }

  function aoiLabel(id: AoiId | null): string {
    if (!id) return 'Sin datos';
    const found = REGISTERED_AOIS.find((a) => a.id === id);
    if (found) return found.label;
    return id === 'modal' ? 'Ventanas modales' : 'Fuera de zonas';
  }

  function formatDuration(ms: number): string {
    const sec = ms / 1000;
    if (sec < 60) return `${sec.toFixed(1)} s`;
    const m = Math.floor(sec / 60);
    const r = Math.round(sec % 60);
    return `${m}m ${String(r).padStart(2, '0')}s`;
  }

  function formatTimer(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function levelLabel(level: string): string {
    if (level === 'alta') return 'Alta atención';
    if (level === 'media') return 'Atención media';
    if (level === 'baja') return 'Poca atención';
    return 'Ignorada';
  }

  /** Paleta térmica de 256 niveles (azul -> cian -> verde -> amarillo -> naranja -> rojo) */
  let thermalLut: Uint8ClampedArray | null = null;
  function getThermalLut(): Uint8ClampedArray {
    if (thermalLut) return thermalLut;
    const gradCanvas = document.createElement('canvas');
    gradCanvas.width = 256;
    gradCanvas.height = 1;
    const gctx = gradCanvas.getContext('2d')!;
    const grad = gctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0.0, 'rgba(37, 99, 235, 0)');
    grad.addColorStop(0.18, 'rgba(37, 99, 235, 0.55)');
    grad.addColorStop(0.38, 'rgba(6, 182, 212, 0.68)');
    grad.addColorStop(0.56, 'rgba(34, 197, 94, 0.74)');
    grad.addColorStop(0.74, 'rgba(250, 204, 21, 0.82)');
    grad.addColorStop(0.88, 'rgba(249, 115, 22, 0.88)');
    grad.addColorStop(1.0, 'rgba(220, 38, 38, 0.94)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 1);
    thermalLut = gctx.getImageData(0, 0, 256, 1).data;
    return thermalLut;
  }

  $effect(() => {
    if (!gaze.heatmapVisible || !heatmapCanvas) return;

    const sampleCount = gaze.samples.length;
    const fixationCount = gaze.fixations.length;
    void sampleCount;
    void fixationCount;

    const canvas = heatmapCanvas;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Renderizado a escala 0.5x para máxima fluidez y suavizado natural
    const scale = 0.5;
    const sw = Math.max(1, Math.round(w * scale));
    const sh = Math.max(1, Math.round(h * scale));
    if (canvas.width !== sw) canvas.width = sw;
    if (canvas.height !== sh) canvas.height = sh;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, sw, sh);

    if (sampleCount === 0 && fixationCount === 0) return;

    // Paso 1: acumular intensidad en canal alfa, ponderada por tiempo de permanencia
    const weights = dwellWeights(gaze.samples);
    for (let i = 0; i < gaze.samples.length; i++) {
      const s = gaze.samples[i];
      const px = s.x * scale;
      const py = s.y * scale;
      const r = 105 * scale;
      const alpha = 0.04 * weights[i];
      const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
      grad.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${alpha * 0.46})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Las fijaciones se enfatizan de forma relativa: la más larga pesa más
    let maxFixationMs = 1;
    for (const f of gaze.fixations) {
      if (f.durationMs > maxFixationMs) maxFixationMs = f.durationMs;
    }
    for (const f of gaze.fixations) {
      const px = f.x * scale;
      const py = f.y * scale;
      const dwell = f.durationMs / maxFixationMs;
      const r = (112 + dwell * 30) * scale;
      const strength = 0.18 + dwell * 0.42;
      const grad = ctx.createRadialGradient(px, py, 3, px, py, r);
      grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      grad.addColorStop(0.5, `rgba(0, 0, 0, ${strength * 0.5})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Paso 2: normalizar contra el pico máximo y aplicar LUT térmica
    const img = ctx.getImageData(0, 0, sw, sh);
    const data = img.data;
    let maxAlpha = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > maxAlpha) maxAlpha = data[i];
    }
    if (maxAlpha === 0) return;

    const lut = getThermalLut();
    const norm = 255 / Math.max(maxAlpha, 80);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 8) {
        data[i + 3] = 0;
        continue;
      }
      const idx = Math.min(255, Math.round(a * norm)) * 4;
      data[i] = lut[idx];
      data[i + 1] = lut[idx + 1];
      data[i + 2] = lut[idx + 2];
      data[i + 3] = Math.round(lut[idx + 3] * 0.78);
    }

    ctx.putImageData(img, 0, 0);
  });
</script>

<!-- Video siempre montado sin display:none para que MediaPipe reciba frames en vivo -->
<div
  class="gaze-video-box"
  class:visible={gaze.status === 'calibrating'}
  aria-hidden={gaze.status !== 'calibrating'}
>
  <video bind:this={videoEl} autoplay playsinline muted></video>
  <canvas bind:this={previewCanvas}></canvas>
  {#if gaze.status === 'calibrating'}
    <span class="gaze-face-tag" class:ok={gaze.faceDetected}>
      {gaze.faceDetected ? 'Rostro e iris detectados' : 'Buscando rostro…'}
    </span>
  {/if}
</div>

{#if gaze.heatmapVisible}
  <canvas class="gaze-heatmap" bind:this={heatmapCanvas} aria-hidden="true"></canvas>
{/if}

{#if gaze.status === 'tracking' && gaze.dotVisible && gaze.currentPoint}
  <div
    class="gaze-dot"
    style:left={`${gaze.currentPoint.x}px`}
    style:top={`${gaze.currentPoint.y}px`}
    aria-hidden="true"
  >
    <span class="gaze-dot-core"></span>
  </div>
{/if}

{#if gaze.status === 'tracking'}
  <div class="gaze-pill" role="status" aria-live="polite">
    <span class="gaze-pill-dot" aria-hidden="true"></span>
    <strong>Mirada</strong>
    <span class="gaze-pill-meta">
      <span>{formatTimer(gaze.elapsedSec)}</span>
      <span class="gaze-pill-aoi">{aoiLabel(gaze.currentPoint?.aoi ?? null)}</span>
    </span>
    <button
      class="btn tiny ghost"
      onclick={() => (gaze.heatmapVisible = !gaze.heatmapVisible)}
      title="Mostrar u ocultar mapa de calor"
    >
      <Flame size={13} /> {gaze.heatmapVisible ? 'Ocultar calor' : 'Mapa de calor'}
    </button>
    <button class="btn tiny ghost" onclick={openGazePanel} title="Ver métricas en vivo">
      Panel
    </button>
    <button class="btn tiny primary" onclick={() => void stopEyeTracking(true)} title="Detener y guardar JSON">
      <Square size={12} /> Detener
    </button>
  </div>
{/if}

{#if gaze.status === 'calibrating'}
  {@const pt = CAL_POINTS[activeStep]}
  <div class="gaze-cal-overlay" role="dialog" aria-modal="true" aria-label="Calibración ocular guiada">
    <div class="gaze-cal-banner">
      <div>
        <p>
          <strong>Calibración guiada · Punto {activeStep + 1} de {CAL_POINTS.length}</strong>
          <span class="gaze-cal-count">({stepClicks}/{CLICKS_PER_POINT} clics)</span>
        </p>
        <small>Luz frontal · No muevas la cabeza · Mira el centro exacto del punto al hacer clic.</small>
      </div>
      <button class="btn tiny ghost" onclick={beginRecordingPhase}>Omitir</button>
      <button class="btn tiny ghost" onclick={cancelCalibration}>Cancelar</button>
    </div>

    {#each CAL_POINTS as donePt, i}
      {#if i < activeStep}
        <span
          class="gaze-cal-done-dot"
          style:left={`${donePt.left}%`}
          style:top={`${donePt.top}%`}
          aria-hidden="true"
        ></span>
      {/if}
    {/each}

    <button
      type="button"
      class="gaze-cal-point active"
      style:left={`${pt.left}%`}
      style:top={`${pt.top}%`}
      onclick={clickActiveCalPoint}
      aria-label={`Punto de calibración ${activeStep + 1}, ${stepClicks} de ${CLICKS_PER_POINT} clics`}
    >
      <span class="gaze-cal-ring"></span>
      <span class="gaze-cal-core">{CLICKS_PER_POINT - stepClicks}</span>
    </button>
  </div>
{/if}

{#if gaze.status === 'validating'}
  <div class="gaze-cal-overlay" role="dialog" aria-modal="true" aria-label="Validación de precisión">
    {#if !gaze.validationResult}
      <div class="gaze-cal-banner">
        <div>
          <p>
            <strong>Validando precisión · Punto {gaze.validationTargetIndex + 1} de {VALIDATION_TARGET_COUNT}</strong>
            <span class="gaze-cal-count">({gaze.validationProgress}%)</span>
          </p>
          <small>Sigue el punto con la mirada, sin mover la cabeza ni hacer clic.</small>
        </div>
        <button class="btn tiny ghost" onclick={cancelCalibration}>Cancelar</button>
      </div>
      {#if gaze.validationTarget}
        <div
          class="gaze-val-target"
          style:left={`${gaze.validationTarget.nx * 100}%`}
          style:top={`${gaze.validationTarget.ny * 100}%`}
          aria-hidden="true"
        >
          <span class="gaze-val-inner"></span>
        </div>
      {/if}
    {:else}
      {@const res = gaze.validationResult}
      <div class="gaze-val-card">
        <div class="gaze-val-head">
          <CheckCircle2 size={22} />
          <div>
            <strong>Error medio: {res.meanErrorPx} px · {res.errorPctDiagonal}% de la diagonal</strong>
            <small>Peor punto: {res.worstErrorPx} px · {res.sampleCount} muestras en {VALIDATION_TARGET_COUNT} puntos</small>
          </div>
        </div>
        <p class="gaze-note">
          {#if res.sampleCount === 0}
            No se capturaron muestras. Revisa que tu rostro se vea completo y repite la calibración.
          {:else if res.errorPctDiagonal <= 7}
            Buena calibración (error ≤ 7% de la diagonal). Ya puedes iniciar la sesión de seguimiento ocular.
          {:else}
            Precisión insuficiente (error &gt; 7% de la diagonal). Mejora la iluminación frontal y repite la calibración.
          {/if}
        </p>
        <div class="gaze-controls">
          <button
            class="btn"
            class:primary={res.sampleCount > 0 && res.errorPctDiagonal <= 7}
            class:ghost={res.sampleCount === 0 || res.errorPctDiagonal > 7}
            onclick={beginRecordingPhase}
          >
            <Play size={14} /> Comenzar grabación
          </button>
          <button
            class="btn"
            class:primary={res.sampleCount === 0 || res.errorPctDiagonal > 7}
            class:ghost={res.sampleCount > 0 && res.errorPctDiagonal <= 7}
            onclick={restartCalibration}
          >
            <RotateCcw size={14} /> Recalibrar
          </button>
          <button class="btn ghost" onclick={cancelCalibration}>Cancelar</button>
        </div>
      </div>
    {/if}
  </div>
{/if}

{#if gaze.panelOpen}
  <div class="overlay" data-aoi="modal">
    <button class="scrim" aria-label="Cerrar seguimiento ocular" onclick={closeGazePanel}></button>
    <div class="modal gaze-modal" role="dialog" aria-modal="true" aria-label="Seguimiento ocular">
      <header class="modal-head">
        <span class="modal-icon" aria-hidden="true"><Eye /></span>
        <div class="modal-head-titles">
          <p class="eyebrow">Evaluación IHC · Webcam local</p>
          <h2>Seguimiento ocular</h2>
        </div>
        <button class="icon-btn" aria-label="Cerrar" onclick={closeGazePanel}><X size={18} /></button>
      </header>

      <div class="gaze-body">
        <p class="gaze-note">
          Se activa solo bajo demanda (nunca graba en segundo plano). Al detener la sesión, se genera un JSON separado por día y hora en <code>data/gaze/</code> y también puedes descargarlo.
        </p>

        {#if gaze.error}
          <div class="gaze-error" role="alert">{gaze.error}</div>
        {/if}

        <div class="gaze-controls">
          {#if gaze.status === 'tracking'}
            <button class="btn primary" onclick={() => void stopEyeTracking(true)}>
              <Square size={14} /> Detener y guardar JSON
            </button>
          {:else}
            <button
              class="btn primary"
              disabled={gaze.status === 'starting'}
              onclick={() => void startEyeTracking(false)}
            >
              <Play size={14} /> {gaze.status === 'starting' ? 'Iniciando cámara…' : 'Iniciar seguimiento'}
            </button>
          {/if}

          <button
            class="btn ghost"
            disabled={gaze.status === 'starting' || gaze.status === 'tracking'}
            onclick={() => void startEyeTracking(true)}
          >
            <RotateCcw size={14} /> Recalibrar ({CAL_POINTS.length} pts)
          </button>

          <button class="btn ghost" onclick={() => (gaze.heatmapVisible = !gaze.heatmapVisible)}>
            <Flame size={14} /> {gaze.heatmapVisible ? 'Ocultar mapa de calor' : 'Ver mapa de calor'}
          </button>

          <button class="btn ghost" onclick={() => (gaze.dotVisible = !gaze.dotVisible)}>
            {#if gaze.dotVisible}<Eye size={14} /> Área visible{:else}<EyeOff size={14} /> Área oculta{/if}
          </button>

          <button
            class="btn ghost"
            onclick={() => (gaze.cursorAssist = !gaze.cursorAssist)}
            title="Atrae suavemente el campo de visión hacia el cursor y ajusta la deriva al hacer clic"
          >
            {gaze.cursorAssist ? 'Estabilizar con cursor: Sí' : 'Estabilizar con cursor: No'}
          </button>

          {#if liveReport}
            <button class="btn ghost" onclick={() => downloadReportJson(liveReport)}>
              <Download size={14} /> Descargar JSON
            </button>
          {/if}
        </div>

        {#if gaze.lastSavedPath}
          <p class="gaze-note">
            Último archivo guardado en el proyecto: <code>{gaze.lastSavedPath}</code>
          </p>
        {/if}

        {#if liveReport}
          <div class="gaze-kpis">
            <div class="gaze-kpi">
              <small>Duración</small>
              <strong>{formatDuration(liveReport.durationMs)}</strong>
            </div>
            <div class="gaze-kpi">
              <small>Fijaciones</small>
              <strong>{liveReport.summary.totalFixations}</strong>
            </div>
            <div class="gaze-kpi">
              <small>Zona más atendida</small>
              <strong>{aoiLabel(liveReport.summary.mostFocusedAoi)}</strong>
            </div>
            <div class="gaze-kpi">
              <small>Precisión / Ignoradas</small>
              <strong>
                {liveReport.calibrationAccuracyPct !== null ? `${liveReport.calibrationAccuracyPct}%` : '—'}
                · {liveReport.summary.ignoredAois.length}
              </strong>
            </div>
          </div>

          <div class="gaze-aoi-list">
            {#each liveReport.aois as aoi}
              <div class="gaze-aoi-row">
                <div class="gaze-aoi-top">
                  <strong>{aoi.label}</strong>
                  <span class={`gaze-badge level-${aoi.level}`}>{levelLabel(aoi.level)} · {aoi.attentionPct}%</span>
                </div>
                <div class="gaze-aoi-bar">
                  <div
                    class={`gaze-aoi-fill level-${aoi.level}`}
                    style:width={`${Math.max(aoi.attentionPct, aoi.dwellMs > 0 ? 3 : 0)}%`}
                  ></div>
                </div>
                <div class="gaze-aoi-sub">
                  <span>Tiempo: {formatDuration(aoi.dwellMs)}</span>
                  <span>Fijaciones: {aoi.fixationCount}</span>
                  <span>Muestras: {aoi.sampleCount}</span>
                  <span>1.ª fijación (TTFF): {aoi.ttffMs === null ? '—' : formatDuration(aoi.ttffMs)}</span>
                </div>
              </div>
            {/each}
          </div>
        {/if}

        {#if gaze.savedFiles.length > 0}
          <div>
            <p class="eyebrow">Registros guardados en data/gaze/</p>
            <div class="gaze-saved-list">
              {#each gaze.savedFiles.slice(0, 8) as file}
                <div class="gaze-saved-item">
                  <span>{file.filename}</span>
                  <span>{(file.sizeBytes / 1024).toFixed(1)} KB</span>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <footer class="modal-foot">
        <span>Atajo: <kbd>O</kbd> abrir panel · <kbd>Esc</kbd> cerrar</span>
        <span>Privacidad: el video se procesa solo en tu navegador</span>
      </footer>
    </div>
  </div>
{/if}
