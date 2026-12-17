<script lang="ts">
  import {
    GitFork,
    ImagePlus,
    Plus,
    Send,
    Square,
    TriangleExclamationPoint,
    X
  } from '@lucide/svelte';
  import { appendHintToPrompt, missingPromptHints } from '#lib/prompt-hints';
  import { getDoorGuide, type GuideOption } from '#lib/data/onboarding';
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
    toast
  } from '#lib/store.svelte';

  const SHOW_TONE_SELECTOR = false;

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
  interface ComposerHint {
    id: string;
    label: string;
    question?: string;
    why?: string;
    options: { label: string; snippet: string }[];
  }

  function formatAiSnippet(prefix: string, answer: string): string {
    const cleanPrefix = prefix.replace(/^[¿¡]+|[?:!]+$/g, '').trim();
    const cleanAnswer = answer.trim();
    if (!cleanPrefix) return cleanAnswer;
    // Si la opción ya incluye el contexto (ej. empieza igual), no duplicar
    if (cleanAnswer.toLowerCase().startsWith(cleanPrefix.toLowerCase())) return cleanAnswer;
    return `${cleanPrefix}: ${cleanAnswer}`;
  }

  const activeGoal = $derived(app.brief.goal || current?.brief?.goal || '');
  let openHintId = $state<string | null>(null);
  let lastHintNodeId = $state('');

  $effect(() => {
    const id = current?.id ?? '';
    if (id !== lastHintNodeId) {
      lastHintNodeId = id;
      openHintId = null;
    }
  });

  const aiHints = $derived.by<ComposerHint[]>(() => {
    if (!current?.followUpQuestions?.length) return [];
    const composerLower = app.composer.toLowerCase();
    return current.followUpQuestions
      .filter((q) => q.options.length > 0)
      .map((q) => {
        const chipLabel = q.label?.trim() || q.question;
        const prefix = q.label?.trim() || q.question;
        const options = q.options.slice(0, 4).map((opt) => ({
          label: opt,
          snippet: formatAiSnippet(prefix, opt)
        }));
        return {
          id: q.id,
          label: chipLabel,
          question: q.question,
          why: q.why,
          options
        };
      })
      .filter((h) => !h.options.some((o) => composerLower.includes(o.snippet.toLowerCase())))
      .slice(0, 3);
  });

  const activeGuide = $derived(!current && app.guideDoor ? getDoorGuide(app.guideDoor) : null);
  const activeGuideStep = $derived(
    activeGuide
      ? activeGuide.steps[Math.max(0, Math.min(app.guideStepIdx, activeGuide.steps.length - 1))]
      : null
  );

  function removePhraseFromPrompt(text: string, phrase: string): string {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text
      .replace(new RegExp(`(?:^|[,;]\\s*)${escaped}(?=\\s*[,;.]|$)`, 'i'), '')
      .replace(/^\s*[,;]\s*/, '')
      .replace(/\s*[,;]\s*$/, '')
      .replace(/\s*[,;]\s*([,;])/g, '$1')
      .trim();
  }

  function pickGuideOption(opt: GuideOption) {
    if (!activeGuideStep) return;
    const composerLower = app.composer.toLowerCase();
    const alreadyChosen = composerLower.includes(opt.phrase.toLowerCase());

    // Garantiza máximo 1 opción por pregunta: limpia cualquier opción previa del mismo paso
    let nextText = app.composer;
    for (const candidate of activeGuideStep.options) {
      if (nextText.toLowerCase().includes(candidate.phrase.toLowerCase())) {
        nextText = removePhraseFromPrompt(nextText, candidate.phrase);
      }
    }

    if (alreadyChosen) {
      // Si volvió a pulsar la misma opción, la desmarca sin avanzar
      app.composer = nextText;
      textarea?.focus();
      return;
    }

    app.composer = appendHintToPrompt(nextText, opt.phrase);
    if (opt.brief) {
      app.brief = { ...app.brief, ...opt.brief };
    }
    if (activeGuide && app.guideStepIdx < activeGuide.steps.length - 1) {
      app.guideStepIdx += 1;
    }
    textarea?.focus();
  }

  const hints = $derived<ComposerHint[]>(
    streaming || mismatch || activeGuideStep
      ? []
      : aiHints.length
        ? aiHints
        : missingPromptHints(app.composer, activeGoal)
  );
  const activeHint = $derived(hints.find((h) => h.id === openHintId) ?? null);

  $effect(() => {
    if (openHintId && !hints.some((h) => h.id === openHintId)) {
      openHintId = null;
    }
  });

  function pickHintOption(snippet: string) {
    app.composer = appendHintToPrompt(app.composer, snippet);
    openHintId = null;
    textarea?.focus();
  }

  const placeholder = 'Escribe aquí tu consulta…';
  function submit() {
    if (!canSend) return;
    if (mismatch) {
      speciesCta?.focus();
      return;
    }
    if (app.guideDoor) {
      app.guideDoor = null;
      app.guideStepIdx = 0;
    }
    send();
  }

  function sendForSpecies() {
    if (!mismatch) return;
    send([], { newSpecies: mismatch });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  const MAX_TEXTAREA_PX = 168; // ~7 líneas

  function resizeTextarea() {
    if (!textarea) return;
    textarea.style.height = 'auto';
    const next = Math.min(textarea.scrollHeight, MAX_TEXTAREA_PX);
    textarea.style.height = `${next}px`;
    textarea.style.overflowY = textarea.scrollHeight > MAX_TEXTAREA_PX ? 'auto' : 'hidden';
  }

  $effect(() => {
    void app.composer;
    resizeTextarea();
  });

  $effect(() => {
    if (!app.activeNodeId) textarea?.focus();
  });
</script>

<div class="composer" aria-label="Nueva consulta" data-aoi="barra-cultivo">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="composer-box"
    class:dragging
    ondragenter={onDragEnter}
    ondragover={onDragOver}
    ondragleave={onDragLeave}
    ondrop={onDrop}
  >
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

    {#if !mismatch && fork}
      <div class="fork-note" role="status">
        <strong><GitFork size={14} /> Nueva línea desde «{fork.title}»</strong>
        <span>La respuesta original no cambia. Al generar, esta consulta queda como una línea aparte.</span>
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

    {#if activeGuideStep}
      <div class="live-hints" role="region" aria-label={`Opciones para ${activeGuideStep.question}`}>
        <div class="live-hints-row">
          {#each activeGuideStep.options as opt (opt.id)}
            {@const chosen = app.composer.toLowerCase().includes(opt.phrase.toLowerCase())}
            <button
              type="button"
              class="live-hint-chip"
              class:on={chosen}
              aria-pressed={chosen}
              onclick={() => pickGuideOption(opt)}
            >
              <Plus size={12} /> {opt.label}
            </button>
          {/each}
        </div>
      </div>
    {:else if hints.length}
      <div class="live-hints" role="region" aria-label="Datos sugeridos para precisar tu consulta">
        <div class="live-hints-row">
          <span class="live-hints-label">Precisa con:</span>
          {#each hints as hint (hint.id)}
            <button
              type="button"
              class="live-hint-chip"
              class:on={openHintId === hint.id}
              aria-expanded={openHintId === hint.id}
              onclick={() => (openHintId = openHintId === hint.id ? null : hint.id)}
            >
              <Plus size={12} /> {hint.label}
            </button>
          {/each}
        </div>
        {#if activeHint}
          <div class="live-hints-opts" role="group" aria-label={`Opciones de ${activeHint.label}`}>
            {#if activeHint.question && activeHint.question !== activeHint.label}
              <span class="live-hints-q">{activeHint.question}</span>
            {/if}
            {#if activeHint.why}
              <span class="live-hints-why">{activeHint.why}</span>
            {/if}
            {#each activeHint.options as opt (opt.label)}
              <button
                type="button"
                class="live-hint-opt"
                onclick={() => pickHintOption(opt.snippet)}
              >
                {opt.label}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}

    <div class="composer-foot">
      {#if charCount > 3000}
        <span class="composer-hint" class:over={overLimit}>
          <span>{charCount}/{MAX_PROMPT_CHARS}</span>
        </span>
      {/if}
      <div class="composer-actions">
        {#if SHOW_TONE_SELECTOR}
          <div class="registry-wrap">
            <span class="registry-label">Tono:</span>
            <div class="registry" role="group" aria-label="Tono de la respuesta">
              {#each [
                { id: 'llano', label: 'Simple' },
                { id: 'divulgativo', label: 'Normal' },
                { id: 'experto', label: 'Técnico' }
              ] as opt (opt.id)}
                <button
                  type="button"
                  class:on={app.registry === opt.id}
                  aria-pressed={app.registry === opt.id}
                  onclick={() => (app.registry = opt.id as typeof app.registry)}
                >
                  {opt.label}
                </button>
              {/each}
            </div>
          </div>
        {/if}
        <input
          bind:this={fileInput}
          type="file"
          accept="image/*"
          class="sr-only"
          aria-label="Subir foto de la planta"
          onchange={onPickImage}
        />
        <div class="composer-btns">
          <button
            type="button"
            class="btn photo-btn"
            title="Subir foto de la planta"
            onclick={() => fileInput?.click()}
          ><ImagePlus size={15} /> Foto</button>
          {#if streaming}
            <button type="button" class="btn stop" onclick={stopGeneration}><Square size={12} /> Detener</button>
          {:else}
            <button type="button" class="btn primary" disabled={!canSend || !!mismatch} onclick={submit}><Send size={14} /> Generar</button>
          {/if}
        </div>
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
  .live-hints {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 6px 0 4px;
    padding-top: 8px;
    border-top: 1px dashed var(--line);
    animation: rise 150ms var(--ease);
  }
  .live-hints-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }
  .live-hints-label {
    font-size: var(--text-xs);
    color: var(--muted);
    margin-right: 2px;
  }
  .live-hint-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    background: var(--panel-2);
    color: var(--ink-soft);
    font-size: var(--text-xs);
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms var(--ease), border-color 140ms var(--ease), color 140ms var(--ease);
  }
  .live-hint-chip:hover,
  .live-hint-chip.on {
    border-color: var(--moss);
    background: var(--moss-soft);
    color: var(--moss-dark);
  }
  .live-hints-opts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    animation: rise 130ms var(--ease);
  }
  .live-hints-q {
    flex: 1 1 100%;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--ink);
    margin-bottom: 1px;
  }
  .live-hints-why {
    flex: 1 1 100%;
    font-size: var(--text-xs);
    color: var(--muted);
    margin-bottom: 3px;
  }
  .live-hint-opt {
    padding: 5px 11px;
    border: 1px solid color-mix(in srgb, var(--moss) 32%, transparent);
    border-radius: 8px;
    background: var(--panel);
    color: var(--ink);
    font-size: var(--text-xs);
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms var(--ease), border-color 140ms var(--ease), color 140ms var(--ease);
  }
  .live-hint-opt:hover {
    background: var(--moss-soft);
    border-color: var(--moss);
    color: var(--moss-dark);
  }
</style>
