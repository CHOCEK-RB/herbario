<script lang="ts">
  import {
    GitFork,
    ImagePlus,
    Leaf,
    Send,
    Square,
    TriangleExclamationPoint,
    WandSparkles,
    X
  } from '@lucide/svelte';
  import {
    MAX_PROMPT_CHARS,
    activeBranch,
    activeNode,
    app,
    childrenOf,
    forkSource,
    promptSpecies,
    send,
    stopGeneration,
    streamingNode,
    suggestAssumptions,
    toast
  } from '#lib/store.svelte';
  import { detectBrief, questionsFor } from '#lib/brief';
  import BriefWizard from './BriefWizard.svelte';

  let briefOpen = $state(false);
  let textarea: HTMLTextAreaElement | undefined = $state();
  let fileInput: HTMLInputElement | undefined = $state();
  let speciesCta: HTMLButtonElement | undefined = $state();
  let dragDepth = $state(0);
  const dragging = $derived(dragDepth > 0);

  const streaming = $derived(streamingNode());
  const branch = $derived(activeBranch());
  const current = $derived(activeNode());
  const children = $derived(childrenOf(current));
  const fork = $derived(forkSource());
  const named = $derived(promptSpecies(app.composer));
  const mismatch = $derived(
    named &&
      branch?.species &&
      branch.species !== 'Selección' &&
      branch.species !== 'Varias especies' &&
      branch.species !== named
      ? named
      : null
  );
  const charCount = $derived(app.composer.length);
  const overLimit = $derived(charCount > MAX_PROMPT_CHARS);
  const canSend = $derived((!!app.composer.trim() || !!app.composerImage) && !streaming && !overLimit);

  function compressImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo leer el archivo de imagen.'));
      };
      img.src = url;
    });
  }

  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Selecciona un archivo de imagen válido.');
      return;
    }
    try {
      app.composerImage = await compressImage(file);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error al procesar la imagen.');
    }
  }

  function onPickImage(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    void handleImageFile(file);
  }

  function hasFiles(e: DragEvent): boolean {
    return Array.from(e.dataTransfer?.types ?? []).includes('Files');
  }

  function onDragEnter(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth += 1;
  }

  function onDragOver(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave(e: DragEvent) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
  }

  function onDrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    const file = e.dataTransfer?.files?.[0];
    void handleImageFile(file);
  }
  const activeGoal = $derived(app.brief.goal || current?.brief?.goal || '');
  const placeholder = $derived(
    activeGoal === 'elegir' || branch?.species === 'Varias especies'
      ? 'Describe tu espacio, luz, riego o si hay mascotas…'
      : activeGoal === 'identificar'
        ? 'Describe hojas, tallo, tamaño o dónde está la planta…'
        : 'Cuéntame qué le pasa a tu planta…'
  );
  const detected = $derived(detectBrief(app.composer));
  const hints = $derived(suggestAssumptions(app.composer, { ...detected, ...app.brief }));
  const visibleHints = $derived(hints.filter((h) => !app.assumptionOff[h.id]));

  function hintValue(id: string, fallback: string) {
    return app.assumptionEdits[id] ?? fallback;
  }

  const customEditsCount = $derived(
    Object.keys(app.assumptionEdits).length + Object.keys(app.assumptionOff).length
  );

  function assumptions() {
    const fromHints = visibleHints.map((h) => ({ text: hintValue(h.id, h.text) }));
    const fromQuestions = questionsFor(app.composer, app.brief).map((q) => ({
      text: q.assumption,
      detail: `No lo respondiste. ${q.detail}`
    }));

    const seen = new Set<string>();
    return [...fromHints, ...fromQuestions]
      .filter((a) => {
        const key = a.text.trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 3);
  }

  function submit() {
    if (!canSend) return;
    if (mismatch) {
      speciesCta?.focus();
      return;
    }
    send(assumptions());
  }

  function sendForSpecies() {
    if (!mismatch) return;
    send(assumptions(), { newSpecies: mismatch });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  $effect(() => {
    if (!app.activeNodeId) textarea?.focus();
  });
</script>

<div class="composer" aria-label="Nueva consulta">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="composer-box"
    class:dragging
    ondragenter={onDragEnter}
    ondragover={onDragOver}
    ondragleave={onDragLeave}
    ondrop={onDrop}
  >
    <BriefWizard bind:open={briefOpen} />

    {#if mismatch}
      <div class="species-warning" role="alert">
        <div>
          <strong><TriangleExclamationPoint size={14} /> Estás en {branch?.name} ({branch?.species})</strong>
          <p>
            Tu mensaje habla de {mismatch}. Si genero aquí, mezclo el contexto de dos plantas.
          </p>
        </div>
        <button bind:this={speciesCta} class="btn primary" onclick={sendForSpecies}>
          Crear hilo de {mismatch.split(' ')[0]}
        </button>
      </div>
    {/if}

    {#if !mismatch && (fork || children.length)}
      <div class="fork-note" role="status">
        {#if fork}
          <strong><GitFork size={14} /> Nueva línea desde «{fork.title}»</strong>
          <span>La respuesta original no cambia. Al generar, esta consulta queda como una línea aparte.</span>
        {:else}
          <strong><GitFork size={14} /> Estás en una respuesta anterior.</strong>
          <span>Lo que generes aquí abre una línea nueva; las demás se conservan.</span>
        {/if}
      </div>
    {/if}

    {#if app.composerImage}
      <div class="img-preview">
        <img src={app.composerImage} alt="Foto adjunta de la planta" />
        <button
          type="button"
          class="icon-btn mini img-remove"
          aria-label="Quitar imagen"
          title="Quitar imagen"
          onclick={() => (app.composerImage = '')}
        >
          <X size={13} />
        </button>
      </div>
    {/if}

    <label class="sr-only" for="prompt">Mensaje</label>
    <textarea
      id="prompt"
      bind:this={textarea}
      bind:value={app.composer}
      rows="1"
      maxlength={MAX_PROMPT_CHARS}
      {placeholder}
      onkeydown={onKey}
    ></textarea>

    <div class="composer-foot">
      <span class="composer-hint">
        <Leaf size={12} />
        {#if branch}<span>{branch.name} · {branch.species}</span>{:else}Nuevo hilo{/if}
        <span class="sep">·</span><kbd>Enter</kbd> para generar
        {#if charCount > MAX_PROMPT_CHARS * 0.75}
          <span class="sep">·</span><span>{charCount}/{MAX_PROMPT_CHARS}</span>
        {/if}
      </span>
      <div class="composer-actions">
        <input
          bind:this={fileInput}
          type="file"
          accept="image/*"
          class="sr-only"
          onchange={onPickImage}
        />
        <button
          type="button"
          class="btn ghost"
          title="Subir foto de la planta"
          onclick={() => fileInput?.click()}
        ><ImagePlus size={15} /> Foto</button>
        <button
          type="button"
          class="btn ghost"
          onclick={() => (briefOpen = !briefOpen)}
        ><WandSparkles size={15} /> Afina la respuesta{#if customEditsCount} ({customEditsCount}){/if}</button>
        {#if streaming}
          <button type="button" class="btn stop" onclick={stopGeneration}><Square size={12} /> Detener</button>
        {:else}
          <button type="button" class="btn primary" disabled={!canSend || !!mismatch} onclick={submit}><Send size={14} /> Generar</button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .img-preview {
    position: relative;
    display: inline-flex;
    align-self: flex-start;
    margin: 4px 0 6px;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--line-strong);
    background: var(--panel-2);
  }
  .img-preview img {
    display: block;
    max-width: 140px;
    max-height: 96px;
    object-fit: cover;
  }
  .img-remove {
    position: absolute;
    top: 4px;
    right: 4px;
    background: color-mix(in srgb, var(--panel) 88%, transparent);
    border-radius: 999px;
  }
  .composer-box.dragging {
    border-color: var(--moss);
    border-style: dashed;
    background: color-mix(in srgb, var(--moss-soft) 45%, var(--panel));
  }
</style>
