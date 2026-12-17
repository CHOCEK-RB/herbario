<script lang="ts">
  import {
    CheckCircle2,
    Download,
    Eye,
    EyeOff,
    Flag,
    Flame,
    Pause,
    Play,
    RotateCcw,
    Route,
    SkipBack,
    SkipForward,
    Square,
    Trash2,
    Upload,
    X
  } from '@lucide/svelte';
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
    refreshSavedGazeFiles,
    resetCalibrationBurst,
    restartCalibration,
    startEyeTracking,
    startValidationPhase,
    stopEyeTracking,
    VALIDATION_TARGET_COUNT
  } from '#lib/eye-tracking/tracker.svelte';
  import { dwellWeights } from '#lib/eye-tracking/dwell';
  import {
    getHeatmapWindow,
    projectGazePoint,
    recentTrailSamples,
    sampleAtTime,
    sliceFixationsByWindow,
    sliceSamplesByWindow
  } from '#lib/eye-tracking/replay';
  import {
    addReplayCheckpoint,
    clearReplayCheckpoints,
    closeReplay,
    jumpToCheckpoint,
    jumpToNextCheckpoint,
    jumpToPrevCheckpoint,
    loadReplayFile,
    loadReplayFromUpload,
    pauseReplay,
    REPLAY_SPEEDS,
    removeReplayCheckpoint,
    replay,
    seekReplay,
    setReplaySpeed,
    toggleReplayPlayback
  } from '#lib/eye-tracking/replay.svelte';
  import { REGISTERED_AOIS, type AoiId, type Fixation, type GazeSample } from '#lib/eye-tracking/types';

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
  let checkpointLabelInput = $state('');
  let fileInputEl = $state<HTMLInputElement | null>(null);
  let viewportW = $state(typeof window !== 'undefined' ? window.innerWidth : 1280);
  let viewportH = $state(typeof window !== 'undefined' ? window.innerHeight : 720);

  $effect(() => {
    bindGazeVideoElements(videoEl, previewCanvas);
  });

  $effect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      viewportW = window.innerWidth;
      viewportH = window.innerHeight;
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  });

  const studyFiles = $derived(gaze.savedFiles.filter((f) => f.source === 'study'));
  const recordedFiles = $derived(gaze.savedFiles.filter((f) => f.source !== 'study'));

  const liveReport = $derived.by(() => {
    if (gaze.status === 'tracking') {
      void gaze.samples.length;
      void gaze.fixations.length;
      return buildGazeReport();
    }
    if (replay.active && replay.report) {
      return replay.report;
    }
    return gaze.lastReport;
  });

  const replayWindow = $derived.by(() => {
    if (!replay.active) return null;
    return getHeatmapWindow(replay.checkpoints, replay.currentTimeMs);
  });

  const replayCurrentSample = $derived.by(() => {
    if (!replay.active || !replay.report) return null;
    return sampleAtTime(replay.report.samples, replay.currentTimeMs);
  });

  const replayCurrentPoint = $derived.by(() => {
    if (!replayCurrentSample) return null;
    const pos = projectGazePoint(replayCurrentSample, viewportW, viewportH);
    return { x: pos.x, y: pos.y, aoi: replayCurrentSample.aoi };
  });

  const replayTrailPoints = $derived.by(() => {
    if (!replay.active || !replay.showTrail || !replay.report || !replayWindow) return [];
    const recent = recentTrailSamples(
      replay.report.samples,
      replayWindow.startMs,
      replay.currentTimeMs,
      26,
      2400
    );
    return recent.map((s) => projectGazePoint(s, viewportW, viewportH));
  });

  const replayTrailPolyline = $derived(
    replayTrailPoints.map((p) => `${p.x},${p.y}`).join(' ')
  );

  const shouldShowHeatmap = $derived(
    (replay.active && replay.showHeatmap) || (!replay.active && gaze.heatmapVisible)
  );

  const visibleDotPoint = $derived.by(() => {
    if (replay.active) {
      return replay.showDot ? replayCurrentPoint : null;
    }
    if (gaze.status === 'tracking' && gaze.dotVisible) {
      return gaze.currentPoint;
    }
    return null;
  });

  $effect(() => {
    if (gaze.status === 'calibrating') {
      activeStep = 0;
      stepClicks = 0;
      resetCalibrationBurst();
    }
  });

  $effect(() => {
    if (replay.active && gaze.savedFiles.length === 0) {
      void refreshSavedGazeFiles();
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

  function formatMsClock(ms: number): string {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function levelLabel(level: string): string {
    if (level === 'alta') return 'Alta atención';
    if (level === 'media') return 'Atención media';
    if (level === 'baja') return 'Poca atención';
    return 'Ignorada';
  }

  async function startReplayForFile(filename: string, source: 'study' | 'saved') {
    if (gaze.status === 'tracking') {
      await stopEyeTracking(false);
    }
    await loadReplayFile(filename, source);
    if (replay.active) {
      closeGazePanel();
    }
  }

  async function onUploadJson(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (gaze.status === 'tracking') {
      await stopEyeTracking(false);
    }
    await loadReplayFromUpload(file);
    input.value = '';
    if (replay.active) {
      closeGazePanel();
    }
  }

  function handleAddCheckpoint() {
    addReplayCheckpoint(checkpointLabelInput);
    checkpointLabelInput = '';
  }

  function handleTimelineInput(event: Event) {
    const value = Number((event.currentTarget as HTMLInputElement).value);
    if (Number.isFinite(value)) {
      seekReplay(value);
    }
  }

  function handleQuickSwitch(event: Event) {
    const raw = (event.currentTarget as HTMLSelectElement).value;
    if (!raw) return;
    const [source, ...rest] = raw.split(':');
    const filename = rest.join(':');
    if (filename && (source === 'study' || source === 'saved')) {
      void loadReplayFile(filename, source);
    }
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (!replay.active || gaze.panelOpen) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      toggleReplayPlayback();
    } else if (event.key.toLowerCase() === 'c') {
      event.preventDefault();
      handleAddCheckpoint();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      seekReplay(replay.currentTimeMs + 5000);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      seekReplay(replay.currentTimeMs - 5000);
    }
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

  /** Sello radial pre-renderizado para acelerar el dibujado con miles de muestras */
  let radialStamp: HTMLCanvasElement | null = null;
  function getRadialStamp(): HTMLCanvasElement {
    if (radialStamp) return radialStamp;
    const size = 128;
    const half = size / 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d')!;
    const grad = sctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.46)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, size, size);
    radialStamp = c;
    return radialStamp;
  }

  function renderHeatmap(
    canvas: HTMLCanvasElement,
    samples: GazeSample[],
    fixations: Fixation[],
    projectToViewport: boolean,
    w: number,
    h: number
  ) {
    const scale = 0.5;
    const sw = Math.max(1, Math.round(w * scale));
    const sh = Math.max(1, Math.round(h * scale));
    if (canvas.width !== sw) canvas.width = sw;
    if (canvas.height !== sh) canvas.height = sh;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, sw, sh);

    if (samples.length === 0 && fixations.length === 0) return;

    const stamp = getRadialStamp();
    const weights = dwellWeights(samples);
    const sampleRadius = 105 * scale;
    const sampleDiam = sampleRadius * 2;

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const pt = projectToViewport ? projectGazePoint(s, w, h) : s;
      const px = pt.x * scale;
      const py = pt.y * scale;
      ctx.globalAlpha = Math.min(1, 0.04 * weights[i]);
      ctx.drawImage(stamp, px - sampleRadius, py - sampleRadius, sampleDiam, sampleDiam);
    }

    let maxFixationMs = 1;
    for (const f of fixations) {
      if (f.durationMs > maxFixationMs) maxFixationMs = f.durationMs;
    }
    for (const f of fixations) {
      const pt = projectToViewport ? projectGazePoint(f, w, h) : f;
      const px = pt.x * scale;
      const py = pt.y * scale;
      const dwell = f.durationMs / maxFixationMs;
      const r = (112 + dwell * 30) * scale;
      ctx.globalAlpha = Math.min(1, 0.18 + dwell * 0.42);
      ctx.drawImage(stamp, px - r, py - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;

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
  }

  let lastHeatmapDrawAt = 0;
  let lastHeatmapKey = '';

  $effect(() => {
    if (!shouldShowHeatmap || !heatmapCanvas) return;

    const w = viewportW;
    const h = viewportH;

    if (replay.active && replay.report && replayWindow) {
      const startMs = replayWindow.startMs;
      const endMs = replayWindow.endMs;
      // Cuantizamos el tiempo al reproducir para evitar redibujar 60 veces/s con 20k puntos
      const quantEnd = replay.playing ? Math.floor(endMs / 100) * 100 : endMs;
      const key = `replay:${replay.filename}:${startMs}:${quantEnd}:${w}x${h}`;
      const now = performance.now();
      if (key === lastHeatmapKey && replay.playing && now - lastHeatmapDrawAt < 90) {
        return;
      }
      lastHeatmapKey = key;
      lastHeatmapDrawAt = now;

      const winSamples = sliceSamplesByWindow(replay.report.samples, startMs, endMs);
      const winFixations = sliceFixationsByWindow(replay.report.fixations, startMs, endMs);
      renderHeatmap(heatmapCanvas, winSamples, winFixations, true, w, h);
      return;
    }

    const sampleCount = gaze.samples.length;
    const fixationCount = gaze.fixations.length;
    void sampleCount;
    void fixationCount;
    renderHeatmap(heatmapCanvas, gaze.samples, gaze.fixations, false, w, h);
  });

  const timelineProgressPct = $derived(
    replay.durationMs > 0 ? Math.min(100, (replay.currentTimeMs / replay.durationMs) * 100) : 0
  );

  const windowStartPct = $derived(
    replay.durationMs > 0 && replayWindow
      ? Math.min(100, (replayWindow.startMs / replay.durationMs) * 100)
      : 0
  );
</script>

<svelte:window onkeydown={onWindowKeydown} />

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

{#if shouldShowHeatmap}
  <canvas class="gaze-heatmap" bind:this={heatmapCanvas} aria-hidden="true"></canvas>
{/if}

{#if replay.active && replay.showTrail && replayTrailPoints.length > 1}
  <svg
    class="gaze-trail"
    viewBox={`0 0 ${viewportW} ${viewportH}`}
    width={viewportW}
    height={viewportH}
    aria-hidden="true"
  >
    <polyline points={replayTrailPolyline} class="gaze-trail-line" />
    {#each replayTrailPoints as pt, i}
      <circle
        cx={pt.x}
        cy={pt.y}
        r={i === replayTrailPoints.length - 1 ? 5 : 2.6}
        opacity={(i + 1) / replayTrailPoints.length}
        class="gaze-trail-dot"
      />
    {/each}
  </svg>
{/if}

{#if visibleDotPoint}
  <div
    class="gaze-dot"
    class:replay-mode={replay.active}
    style:left={`${visibleDotPoint.x}px`}
    style:top={`${visibleDotPoint.y}px`}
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

{#if replay.active && gaze.status !== 'tracking'}
  <section class="gaze-replay-bar" aria-label="Reproductor de recorrido ocular">
    <div class="gaze-replay-top">
      <div class="gaze-replay-title">
        <span class="gaze-replay-badge">Recorrido</span>
        {#if studyFiles.length > 0 || recordedFiles.length > 0}
          <select
            class="gaze-replay-select"
            aria-label="Seleccionar archivo JSON"
            value={replay.source === 'upload' ? '' : `${replay.source}:${replay.filename}`}
            onchange={handleQuickSwitch}
          >
            {#if replay.source === 'upload'}
              <option value="">{replay.filename} (local)</option>
            {/if}
            {#if studyFiles.length > 0}
              <optgroup label="Sesiones de estudio (gaze/)">
                {#each studyFiles as file}
                  <option value={`study:${file.filename}`}>{file.filename}</option>
                {/each}
              </optgroup>
            {/if}
            {#if recordedFiles.length > 0}
              <optgroup label="Grabaciones (data/gaze/)">
                {#each recordedFiles.slice(0, 12) as file}
                  <option value={`saved:${file.filename}`}>{file.filename}</option>
                {/each}
              </optgroup>
            {/if}
          </select>
        {:else}
          <strong>{replay.filename}</strong>
        {/if}

        <span class="gaze-pill-aoi">{aoiLabel(replayCurrentPoint?.aoi ?? null)}</span>
        {#if replayWindow}
          <span class="gaze-window-tag" title="El mapa de calor acumula únicamente desde este inicio">
            <Flame size={12} />
            {#if replayWindow.checkpoint}
              Desde {replayWindow.checkpoint.label} ({formatMsClock(replayWindow.startMs)})
            {:else}
              Desde inicio (00:00)
            {/if}
          </span>
        {/if}
      </div>

      <div class="gaze-replay-toggles">
        <button
          class="btn tiny"
          class:primary={replay.showHeatmap}
          class:ghost={!replay.showHeatmap}
          onclick={() => (replay.showHeatmap = !replay.showHeatmap)}
          title="Mostrar u ocultar mapa de calor"
        >
          <Flame size={13} /> Calor
        </button>
        <button
          class="btn tiny"
          class:primary={replay.showTrail}
          class:ghost={!replay.showTrail}
          onclick={() => (replay.showTrail = !replay.showTrail)}
          title="Mostrar u ocultar estela de recorrido"
        >
          <Route size={13} /> Estela
        </button>
        <button
          class="btn tiny"
          class:primary={replay.showDot}
          class:ghost={!replay.showDot}
          onclick={() => (replay.showDot = !replay.showDot)}
          title="Mostrar u ocultar punto de mirada"
        >
          {#if replay.showDot}<Eye size={13} />{:else}<EyeOff size={13} />{/if} Punto
        </button>
        <button class="btn tiny ghost" onclick={openGazePanel} title="Abrir panel de seguimiento ocular">
          Panel
        </button>
        <button class="icon-btn" onclick={closeReplay} aria-label="Cerrar reproductor" title="Cerrar reproductor">
          <X size={16} />
        </button>
      </div>
    </div>

    <div class="gaze-timeline-row">
      <span class="gaze-time-mono">{formatMsClock(replay.currentTimeMs)}</span>
      <div class="gaze-timeline-track">
        <div
          class="gaze-timeline-window"
          style:left={`${windowStartPct}%`}
          style:width={`${Math.max(0, timelineProgressPct - windowStartPct)}%`}
          aria-hidden="true"
        ></div>
        <input
          type="range"
          class="gaze-timeline-slider"
          min="0"
          max={Math.max(1, replay.durationMs)}
          step="50"
          value={replay.currentTimeMs}
          oninput={handleTimelineInput}
          aria-label="Línea de tiempo del recorrido ocular"
        />
        {#each replay.checkpoints as cp}
          {@const pct = replay.durationMs > 0 ? (cp.t / replay.durationMs) * 100 : 0}
          <button
            type="button"
            class="gaze-cp-marker"
            class:active={replayWindow?.checkpoint?.id === cp.id}
            style:left={`${pct}%`}
            onclick={() => jumpToCheckpoint(cp)}
            title={`${cp.label} · ${formatMsClock(cp.t)} (clic para ir)`}
            aria-label={`Ir a ${cp.label} en ${formatMsClock(cp.t)}`}
          ></button>
        {/each}
      </div>
      <span class="gaze-time-mono">{formatMsClock(replay.durationMs)}</span>
    </div>

    <div class="gaze-replay-bottom">
      <div class="gaze-transport">
        <button
          class="btn tiny primary"
          onclick={toggleReplayPlayback}
          title="Reproducir o pausar (Espacio)"
        >
          {#if replay.playing}<Pause size={13} /> Pausar{:else}<Play size={13} /> Reproducir{/if}
        </button>
        <button
          class="btn tiny ghost"
          onclick={() => {
            pauseReplay();
            seekReplay(0);
          }}
          title="Volver al inicio"
        >
          <RotateCcw size={13} />
        </button>
        <button class="btn tiny ghost" onclick={jumpToPrevCheckpoint} title="Checkpoint anterior">
          <SkipBack size={13} />
        </button>
        <button class="btn tiny ghost" onclick={jumpToNextCheckpoint} title="Siguiente checkpoint">
          <SkipForward size={13} />
        </button>

        <div class="gaze-speed-group" role="group" aria-label="Velocidad de reproducción">
          {#each REPLAY_SPEEDS as spd}
            <button
              type="button"
              class="gaze-speed-btn"
              class:active={replay.speed === spd}
              onclick={() => setReplaySpeed(spd)}
            >
              {spd}x
            </button>
          {/each}
        </div>
      </div>

      <div class="gaze-cp-controls">
        <input
          type="text"
          class="gaze-cp-input"
          placeholder="Nombre checkpoint (ej. Tarea 2)"
          bind:value={checkpointLabelInput}
          onkeydown={(e) => {
            if (e.key === 'Enter') handleAddCheckpoint();
          }}
        />
        <button
          class="btn tiny primary"
          onclick={handleAddCheckpoint}
          title="Crear checkpoint en el tiempo actual (tecla C). El mapa de calor se reinicia a partir de este punto."
        >
          <Flag size={12} /> + Checkpoint
        </button>
        {#if replay.checkpoints.length > 0}
          <button
            class="btn tiny ghost"
            onclick={clearReplayCheckpoints}
            title="Borrar todos los checkpoints de este archivo"
          >
            <Trash2 size={12} />
          </button>
        {/if}
      </div>
    </div>

    {#if replay.checkpoints.length > 0}
      <div class="gaze-cp-list" aria-label="Lista de checkpoints">
        {#each replay.checkpoints as cp}
          <div class="gaze-cp-chip" class:active={replayWindow?.checkpoint?.id === cp.id}>
            <button type="button" class="gaze-cp-jump" onclick={() => jumpToCheckpoint(cp)}>
              <Flag size={11} />
              <span>{cp.label}</span>
              <small>{formatMsClock(cp.t)}</small>
            </button>
            <button
              type="button"
              class="gaze-cp-del"
              onclick={() => removeReplayCheckpoint(cp.id)}
              aria-label={`Eliminar ${cp.label}`}
              title="Eliminar checkpoint"
            >
              <X size={11} />
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </section>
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
          <p class="eyebrow">Evaluación IHC · Webcam local y recorrido JSON</p>
          <h2>Seguimiento ocular</h2>
        </div>
        <button class="icon-btn" aria-label="Cerrar" onclick={closeGazePanel}><X size={18} /></button>
      </header>

      <div class="gaze-body">
        <p class="gaze-note">
          Graba una nueva sesión bajo demanda o reproduce los recorridos JSON guardados en <code>gaze/</code> y <code>data/gaze/</code> con línea de tiempo y checkpoints (el mapa de calor se reinicia tras cada checkpoint).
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
              onclick={() => {
                closeReplay();
                void startEyeTracking(false);
              }}
            >
              <Play size={14} /> {gaze.status === 'starting' ? 'Iniciando cámara…' : 'Iniciar seguimiento'}
            </button>
          {/if}

          <button
            class="btn ghost"
            disabled={gaze.status === 'starting' || gaze.status === 'tracking'}
            onclick={() => {
              closeReplay();
              void startEyeTracking(true);
            }}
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

          <button class="btn ghost" onclick={() => fileInputEl?.click()}>
            <Upload size={14} /> Cargar JSON…
          </button>
          <input
            bind:this={fileInputEl}
            type="file"
            accept=".json,application/json"
            style="display:none"
            onchange={onUploadJson}
          />

          {#if liveReport}
            <button class="btn ghost" onclick={() => downloadReportJson(liveReport)}>
              <Download size={14} /> Descargar JSON
            </button>
          {/if}
        </div>

        {#if studyFiles.length > 0}
          <div>
            <p class="eyebrow">Sesiones de estudio (gaze/ · {studyFiles.length} archivos)</p>
            <div class="gaze-saved-list">
              {#each studyFiles as file}
                <div class="gaze-saved-item">
                  <span>{file.filename}</span>
                  <div class="gaze-saved-actions">
                    <span>{(file.sizeBytes / 1024).toFixed(1)} KB</span>
                    <button
                      class="btn tiny primary"
                      disabled={replay.loading}
                      onclick={() => void startReplayForFile(file.filename, 'study')}
                    >
                      <Play size={12} /> Reproducir
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}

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

        {#if recordedFiles.length > 0}
          <div>
            <p class="eyebrow">Registros guardados en data/gaze/</p>
            <div class="gaze-saved-list">
              {#each recordedFiles.slice(0, 8) as file}
                <div class="gaze-saved-item">
                  <span>{file.filename}</span>
                  <div class="gaze-saved-actions">
                    <span>{(file.sizeBytes / 1024).toFixed(1)} KB</span>
                    <button
                      class="btn tiny ghost"
                      disabled={replay.loading}
                      onclick={() => void startReplayForFile(file.filename, 'saved')}
                    >
                      <Play size={12} /> Ver
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <footer class="modal-foot">
        <span>Atajos: <kbd>O</kbd> panel · <kbd>Espacio</kbd> reproducir/pausar · <kbd>C</kbd> checkpoint</span>
        <span>Privacidad: todo se procesa en tu navegador</span>
      </footer>
    </div>
  </div>
{/if}
