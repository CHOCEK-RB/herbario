<script lang="ts">
  import {
    ArrowDown,
    ArrowRight,
    Ban,
    BookOpen,
    CalendarDays,
    Check,
    ChevronDown,
    CircleExclamationPoint,
    CirclePause,
    Download,
    Droplets,
    Ellipsis,
    FlaskConical,
    Flower2,
    Gauge,
    Layers,
    Leaf,
    LoaderCircle,
    MessagesSquare,
    Pin,
    PinOff,
    RefreshCw,
    Ruler,
    ScanLine,
    Sprout,
    Square,
    Stethoscope,
    Sun,
    Trash2,
    Undo2,
    Wind,
    X
  } from '@lucide/svelte';
  import type { Candidate, KnowledgeNode, PlantArt as PlantArtKind, Term } from '#lib/types';
  import {
    activeNode,
    allNodes,
    app,
    branchOf,
    chooseCandidate,
    deleteBranch,
    discardDraft,
    findGlossaryTerm,
    lookupTermWithAi,
    openNode,
    recalc,
    reformulate,
    regenerate,
    removeGlossaryTerm,
    replaceTerm,
    restoreTerms,
    resume,
    stopGeneration,
    togglePin,
    toast,
    unconfirmed,
    validateTermSelection
  } from '#lib/store.svelte';
  import { wordAt } from '#lib/words';
  import { formatDate } from '#lib/format';
  import { DOOR_GUIDES, getDoorGuide, type DoorId } from '#lib/data/onboarding';

  const VISIBLE_DOORS = DOOR_GUIDES.filter((d) => d.id !== 'regalo');
  import GuiaInicio from './GuiaInicio.svelte';
  import BotanicalArt from './BotanicalArt.svelte';
  import PlantArt from './PlantArt.svelte';
  import PlateScenery from './PlateScenery.svelte';
  import ScenePlantSvg from './ScenePlantSvg.svelte';
  import SupuestosCriticos from './SupuestosCriticos.svelte';

  const node = $derived(activeNode());
  const parentNode = $derived(
    node?.parentId ? allNodes().find((n) => n.id === node.parentId) : undefined
  );
  let showConfidence = false; // Temporal: oculta el nivel de confianza.
  const generating = $derived(node?.status === 'generando');
  const done = $derived(node?.done ?? 0);
  const total = $derived(node?.milestones.length || 1);
  const percent = $derived(Math.min(100, Math.round((done / total) * 100)));

  let elapsedSec = $state(0);
  $effect(() => {
    if (!generating) {
      elapsedSec = 0;
      return;
    }
    const start = Date.now();
    elapsedSec = 0;
    const timer = setInterval(() => {
      elapsedSec = Math.floor((Date.now() - start) / 1000);
    }, 1000);
    return () => clearInterval(timer);
  });

  let openTerm = $state<{ term: Term; x: number; y: number; below: boolean } | null>(null);
  let lastNodeId = $state('');
  let laminaEl = $state<HTMLElement | null>(null);
  let selPrompt = $state<{ text: string; sentence: string; x: number; y: number; below: boolean; rectLeft: number; rectTop: number; rectBottom: number } | null>(null);
  let selResult = $state<{ term: Term; x: number; y: number; below: boolean } | null>(null);
  let selLoading = $state(false);
  let hoverWord = $state<{ text: string; sentence: string; x: number; y: number; below: boolean } | null>(null);
  let hoverKey = '';
  let hoverTimer: ReturnType<typeof setTimeout> | null = null;
  let hoverHideTimer: ReturnType<typeof setTimeout> | null = null;
  let confirmingDeleteChat = $state(false);

  $effect(() => {
    const id = node?.id ?? '';
    if (id !== lastNodeId) {
      lastNodeId = id;
      selPrompt = null;
      selResult = null;
      openTerm = null;
      clearHover();
      confirmingDeleteChat = false;
      selectedCandIdx = 0;
      stageTab = 'plant';
      branchTargets = [];
      if (id) {
        app.guideDoor = null;
        app.guideStepIdx = 0;
      }
    }
  });

  function closeFloatingTermUi() {
    selPrompt = null;
    selResult = null;
    openTerm = null;
    clearHover();
  }

  function cancelHoverHide() {
    if (hoverHideTimer) {
      clearTimeout(hoverHideTimer);
      hoverHideTimer = null;
    }
  }

  function clearHover() {
    if (hoverTimer) clearTimeout(hoverTimer);
    hoverTimer = null;
    cancelHoverHide();
    hoverKey = '';
    hoverWord = null;
  }

  function scheduleHoverHide(delay = 1400) {
    if (!hoverWord || hoverHideTimer) return;
    hoverHideTimer = setTimeout(() => {
      clearHover();
    }, delay);
  }

  function leaveEssence() {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
    if (hoverWord) {
      scheduleHoverHide(1400);
    } else {
      hoverKey = '';
    }
  }

  /** Palabra bajo el cursor dentro del texto de la respuesta. */
  function pointWord(x: number, y: number) {
    const doc = document as Document & {
      caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      caretRangeFromPoint?: (x: number, y: number) => Range | null;
    };
    let container: Node | null = null;
    let offset = 0;
    const position = doc.caretPositionFromPoint?.(x, y);
    if (position) {
      container = position.offsetNode;
      offset = position.offset;
    } else {
      const range = doc.caretRangeFromPoint?.(x, y);
      if (range) {
        container = range.startContainer;
        offset = range.startOffset;
      }
    }
    if (!container || container.nodeType !== Node.TEXT_NODE) return null;
    const parent = container.parentElement;
    if (!parent?.closest('.essence-text') || parent.closest('.term-wrap')) return null;
    const found = wordAt(container.textContent ?? '', offset);
    if (!found) return null;
    const range = document.createRange();
    range.setStart(container, found.start);
    range.setEnd(container, found.end);
    const rect = range.getBoundingClientRect();
    return { word: found.word, sentence: parent.closest('.essence-text')?.textContent?.trim() ?? '', rect };
  }

  function hoverEssence(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || selPrompt || selResult || openTerm || selLoading) {
      clearHover();
      return;
    }
    const hit = pointWord(e.clientX, e.clientY);
    if (!hit) {
      if (hoverWord) {
        scheduleHoverHide(1400);
      } else {
        clearHover();
      }
      return;
    }
    const key = `${hit.word}:${Math.round(hit.rect.left)}`;
    if (key === hoverKey) {
      cancelHoverHide();
      return;
    }
    if (hoverWord) {
      scheduleHoverHide(1400);
      return;
    }
    clearHover();
    hoverKey = key;
    hoverTimer = setTimeout(() => {
      const above = hit.rect.top > 120;
      hoverWord = {
        text: hit.word,
        sentence: hit.sentence,
        x: Math.min(window.innerWidth - 130, Math.max(130, hit.rect.left + hit.rect.width / 2)),
        y: above ? hit.rect.top - 8 : hit.rect.bottom + 8,
        below: !above
      };
    }, 900);
  }

  function handleWindowPointerDown(e: PointerEvent) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (
      target.closest('.sel-float') ||
      target.closest('.sel-popover') ||
      target.closest('.popover') ||
      target.closest('.term')
    ) {
      return;
    }
    if (selResult || openTerm) {
      selResult = null;
      openTerm = null;
    }
    clearHover();
  }

  function handleWindowKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && (selPrompt || selResult || openTerm || hoverWord)) {
      closeFloatingTermUi();
    }
  }

  function confirmDeleteChat() {
    if (!node) return;
    const b = branchOf(node);
    confirmingDeleteChat = false;
    if (b) deleteBranch(b);
  }

  function handleSelectionEnd() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !laminaEl) {
      selPrompt = null;
      return;
    }
    const range = sel.getRangeAt(0);
    if (!laminaEl.contains(range.commonAncestorContainer)) {
      selPrompt = null;
      return;
    }
    const text = validateTermSelection(sel.toString());
    if (!text) {
      selPrompt = null;
      return;
    }
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    clearHover();
    const centerX = rect.left + rect.width / 2;
    const x = Math.min(window.innerWidth - 108, Math.max(108, centerX));
    const below = rect.top < 110;
    const y = below ? Math.min(window.innerHeight - 56, rect.bottom + 8) : Math.max(64, rect.top - 8);
    const sentence = range.commonAncestorContainer.textContent?.trim() ?? '';
    openTerm = null;
    selResult = null;
    selPrompt = { text, sentence, x, y, below, rectLeft: centerX, rectTop: rect.top, rectBottom: rect.bottom };
  }

  async function consult(
    text: string,
    sentence: string,
    rect: { x: number; top: number; bottom: number }
  ) {
    if (selLoading || !node) return;
    selLoading = true;
    try {
      const { term } = await lookupTermWithAi(text, {
        species: node.species,
        sentence
      });
      const halfPop = Math.min(150, (window.innerWidth - 24) / 2);
      const popX = Math.min(window.innerWidth - halfPop - 12, Math.max(halfPop + 12, rect.x));
      const popBelow = rect.top < 250;
      const popY = popBelow
        ? Math.min(window.innerHeight - 24, rect.bottom + 10)
        : Math.max(64, rect.top - 8);
      selPrompt = null;
      openTerm = null;
      clearHover();
      selResult = { term, x: popX, y: popY, below: popBelow };
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo consultar la definición');
    } finally {
      selLoading = false;
    }
  }

  function consultSelection() {
    if (!selPrompt) return;
    const { text, sentence, rectLeft, rectTop, rectBottom } = selPrompt;
    void consult(text, sentence, { x: rectLeft, top: rectTop, bottom: rectBottom });
  }

  function consultHover() {
    if (!hoverWord) return;
    const { text, sentence, x, y, below } = hoverWord;
    const top = below ? y - 18 : y + 8;
    void consult(text, sentence, { x, top, bottom: top + 12 });
  }

  const doorIcons: Record<DoorId, typeof Stethoscope> = {
    problema: Stethoscope,
    elegir: Flower2,
    cuidar: Droplets,
    regalo: Sprout
  };

  function paramIcon(label: string) {
    const key = label.toLowerCase();
    if (key.startsWith('luz')) return Sun;
    if (key.startsWith('agua')) return Droplets;
    if (key.startsWith('humedad')) return Wind;
    if (key.startsWith('sustrato')) return Layers;
    if (key.startsWith('época') || key.startsWith('epoca')) return CalendarDays;
    if (key.startsWith('corte')) return ScanLine;
    if (key.startsWith('retiro') || key.startsWith('frecuencia')) return RefreshCw;
    if (key.startsWith('npk')) return FlaskConical;
    if (key.startsWith('tamaño') || key.startsWith('tamano')) return Ruler;
    if (key.startsWith('dificultad')) return Gauge;
    return Leaf;
  }

  let selectedCandIdx = $state(0);
  let stageTab = $state<'plant' | 'steps'>('plant');
  let diagramEl = $state<HTMLElement | null>(null);
  let branchTargets = $state<{ x: number; y: number }[]>([]);

  function measureBranchTargets() {
    if (!diagramEl) return;
    const svg = diagramEl.querySelector<SVGSVGElement>('.scene-plant-svg');
    if (!svg) return;
    const svgRect = svg.getBoundingClientRect();
    if (!svgRect.width || !svgRect.height) return;
    const scaleX = 920 / svgRect.width;
    const scaleY = 430 / svgRect.height;
    const eyelets = diagramEl.querySelectorAll<HTMLElement>('.step-callout .step-eyelet');
    const pts: { x: number; y: number }[] = [];
    eyelets.forEach((el) => {
      const r = el.getBoundingClientRect();
      pts.push({
        x: Math.round((r.left + r.width / 2 - svgRect.left) * scaleX),
        y: Math.round((r.top + r.height / 2 - svgRect.top) * scaleY)
      });
    });
    if (pts.length) branchTargets = pts;
  }

  $effect(() => {
    // Re-medir cuando cambia el nodo, el número de pasos o el tamaño del contenedor
    const _id = node?.id;
    const _len = node?.actions.length ?? 0;
    void _id;
    void _len;
    if (!diagramEl) return;
    const raf = requestAnimationFrame(measureBranchTargets);
    const ro = new ResizeObserver(() => measureBranchTargets());
    ro.observe(diagramEl);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  });

  const selectedCandidate = $derived(
    node?.candidates?.length ? node.candidates[Math.min(selectedCandIdx, node.candidates.length - 1)] : null
  );

  type EcoIconKind = 'sun' | 'rain' | 'pot' | 'sundial' | 'leaf' | 'sprout';
  const ECO_FALLBACKS: EcoIconKind[] = ['sun', 'rain', 'pot', 'sundial', 'leaf', 'sprout'];

  function paramEcoKind(label: string, value = ''): EcoIconKind {
    const key = `${label} ${value}`.toLowerCase();
    if (/(luz|sol|iluminac|ventana|claridad|sombra|durante)/.test(key)) return 'sun';
    if (/(agua|riego|regar|lluvia|humedad|encharc|rociar)/.test(key)) return 'rain';
    if (/(plato|maceta|espacio|tamaño|tamano|sustrato|tierra|mascota|drenaje)/.test(key)) return 'pot';
    if (/(antes|vuelta|después|despues|frecuencia|época|epoca|semana|día|dia|tiempo|revisar|valorar)/.test(key))
      return 'sundial';
    if (/(hoja|poda|corte|limpiar|abono|folia)/.test(key)) return 'leaf';
    return 'sprout';
  }

  function distinctParamIcons(params: { label: string; value: string }[]): EcoIconKind[] {
    const used = new Set<EcoIconKind>();
    return params.map((p) => {
      let kind = paramEcoKind(p.label, p.value);
      if (used.has(kind)) {
        kind = ECO_FALLBACKS.find((k) => !used.has(k)) ?? kind;
      }
      used.add(kind);
      return kind;
    });
  }

  const FALLBACK_ARTS: PlantArtKind[] = ['upright', 'stems', 'palm', 'fern', 'rosette', 'trailing'];

  function distinctCandidateArt(candidates: Candidate[], index: number): PlantArtKind {
    const used = new Set<PlantArtKind>();
    for (let i = 0; i <= index; i++) {
      const c = candidates[i];
      let picked: PlantArtKind = c.art;
      const lower = `${c.name} ${c.scientific}`.toLowerCase();
      if (used.has(picked)) {
        if (/zamioculca|ficus|peperomia|pachira/.test(lower) && !used.has('stems')) picked = 'stems';
        else if (/aspidistra|palma|monstera|calathea|espatifilo/.test(lower) && !used.has('palm')) picked = 'palm';
        else if (/helecho/.test(lower) && !used.has('fern')) picked = 'fern';
        else if (/potos|potus|hiedra|colgante/.test(lower) && !used.has('trailing')) picked = 'trailing';
        else if (/suculenta|aloe|haworthia|cebra/.test(lower) && !used.has('rosette')) picked = 'rosette';
        else picked = FALLBACK_ARTS.find((a) => !used.has(a)) ?? c.art;
      }
      used.add(picked);
      if (i === index) return picked;
    }
    return candidates[index]?.art ?? 'palm';
  }

  const showCareParams = $derived(
    Boolean(
      node &&
        done >= 2 &&
        node.params.length &&
        node.brief?.goal !== 'diagnosticar' &&
        !node.candidates?.length
    )
  );
  const unconfirmedCount = $derived(unconfirmed(node).length);
  const hasRootDetails = $derived(
    Boolean(
      unconfirmedCount ||
        (node?.image && node.visualObservations?.length)
    )
  );

  function scrollToAssumptions() {
    laminaEl?.querySelector('#supuestos-raices')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function startWith(doorId: DoorId) {
    const guide = getDoorGuide(doorId);
    app.guideDoor = doorId;
    app.guideStepIdx = 0;
    app.activeNodeId = '';
    app.forkFromId = '';
    app.branchTarget = 'new';
    app.newBranchName = '';
    app.brief = { ...guide.baseBrief };
    app.leftOpen = false;
    app.rightOpen = false;
  }

  function closeGuide(clearComposer = false) {
    app.guideDoor = null;
    app.guideStepIdx = 0;
    if (clearComposer) {
      app.composer = '';
      app.brief = {};
    }
  }

  const petLabel: Record<Candidate['pets'], string> = {
    segura: 'Segura con mascotas',
    precaucion: 'Precaución con mascotas',
    toxica: 'Tóxica para mascotas'
  };

  const statusLabels: Record<KnowledgeNode['status'], string> = {
    lista: 'Lista',
    generando: 'Generando',
    borrador: 'Borrador',
    desactualizada: 'Desactualizada'
  };

  function segmentsOf(text: string) {
    const terms = [...app.glossary].sort((a, b) => b.word.length - a.word.length);
    const out: { text: string; term?: Term }[] = [];
    let rest = text;
    while (rest) {
      const found = terms.find((t) => rest.toLowerCase().includes(t.word.toLowerCase()));
      if (!found) {
        out.push({ text: rest });
        break;
      }
      const index = rest.toLowerCase().indexOf(found.word.toLowerCase());
      if (index > 0) out.push({ text: rest.slice(0, index) });
      out.push({ text: rest.slice(index, index + found.word.length), term: found });
      rest = rest.slice(index + found.word.length);
    }
    return out;
  }

  function segments(n: KnowledgeNode) {
    return segmentsOf(n.esencia);
  }

  function apply(term: Term, scope: 'hilo' | 'especie' | 'global') {
    if (!node) return;
    replaceTerm(node, term, scope);
    openTerm = null;
  }

  function download() {
    if (!node) return;
    const unconfirmed = node.cards.filter((c) => c.type === 'supuesto' && c.state === 'sin_confirmar').length;
    if (node.status !== 'lista' || unconfirmed > 0) {
      const reasons = [
        node.status === 'borrador' ? 'es un borrador incompleto' : '',
        node.status === 'desactualizada' ? 'está desactualizada' : '',
        unconfirmed > 0 ? `tiene ${unconfirmed} supuesto(s) sin confirmar` : ''
      ].filter(Boolean);
      if (!confirm(`Esta respuesta ${reasons.join(' y ')}. ¿Exportar de todos modos?`)) return;
    }
    const context = node.cards
      .map((c) => `- [${c.type}] ${c.text} (${c.source === 'usuario' ? 'tú' : 'IA'})`)
      .join('\n');
    const md = [
      `# ${node.title}`,
      `Especie: ${node.species}`,
      `Fecha: ${formatDate(node.date)}`,
      '',
      '## Lo que pediste',
      node.prompt,
      '',
      '## Respuesta',
      node.esencia,
      '',
      '## Acciones',
      ...node.actions.map((a) => `- ${a}`),
      '',
      '## Parámetros',
      ...node.params.map((p) => `- ${p.label}: ${p.value}`),
      '',
      '## Contexto',
      context,
      '',
      `Modelo: ${node.model}`
    ].join('\n');
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `respuesta-${node.id}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Respuesta exportada');
  }

  $effect(() => {
    const id = node?.id ?? '';
    if (id !== lastNodeId) {
      openTerm = null;
      lastNodeId = id;
    }
  });

  function toggleTermPopover(term: Term, el: HTMLElement) {
    selPrompt = null;
    selResult = null;
    if (openTerm?.term.word === term.word) {
      openTerm = null;
      return;
    }
    const rect = el.getBoundingClientRect();
    const halfPop = Math.min(160, (window.innerWidth - 24) / 2);
    const x = Math.min(window.innerWidth - halfPop - 12, Math.max(halfPop + 12, rect.left + rect.width / 2));
    const spaceBelow = window.innerHeight - rect.bottom;
    const below = spaceBelow >= 230 || rect.top < 230;
    const y = below ? Math.min(window.innerHeight - 24, rect.bottom + 8) : Math.max(64, rect.top - 8);
    openTerm = { term, x, y, below };
  }

  function onWindowClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest('.term-wrap') && !target.closest('.sel-popover')) openTerm = null;
  }
</script>

<svelte:window
  onclick={onWindowClick}
  onpointerdown={handleWindowPointerDown}
  onkeydown={handleWindowKeyDown}
  onresize={() => { selPrompt = null; openTerm = null; selResult = null; clearHover(); }}
/>

{#if !node}
  <section class="empty">
    {#if app.guideDoor}
      <GuiaInicio
        doorId={app.guideDoor}
        onBack={() => closeGuide(true)}
        onSkip={() => closeGuide(false)}
      />
    {:else}
      <h1>¿Cómo te ayudo hoy?</h1>
      <div class="doors">
        {#each VISIBLE_DOORS as door (door.id)}
          {@const DoorIcon = doorIcons[door.id]}
          <button type="button" class="door" onclick={() => startWith(door.id)}>
            <span class="door-icon" aria-hidden="true"><DoorIcon size={20} /></span>
            <strong class="door-title">{door.title}</strong>
            <span class="door-desc">{door.text}</span>
            <span class="door-cta" aria-hidden="true">Empezar <ArrowRight size={14} /></span>
          </button>
        {/each}
      </div>
    {/if}
  </section>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <article
    class="lamina"
    bind:this={laminaEl}
    onmouseup={handleSelectionEnd}
    ontouchend={handleSelectionEnd}
  >
    <header class="lamina-head" data-aoi="lamina-head">
      <div class="titles">
        <p class="eyebrow">
          {node.species || (generating ? 'Analizando…' : 'Sin definir')} · <span class="eyebrow-date">{formatDate(node.date)}</span>
          {#if showConfidence && node.speciesConfidence}
            <span class="species-conf {node.speciesConfidence}">confianza {node.speciesConfidence}</span>
          {/if}
        </p>
        {#if generating && !node.title}
          <h1 class="title-loading" aria-busy="true">
            <span class="title-skeleton"></span>
            <span class="sr-only">Generando título…</span>
          </h1>
        {:else}
          <h1>{node.title || 'Borrador sin título'}</h1>
        {/if}
        {#if node.status !== 'lista' || parentNode}
          <p class="meta">
            {#if node.status !== 'lista'}
              <span class="status {node.status}">{statusLabels[node.status]}</span>
            {/if}
            {#if parentNode}
              <button class="link" onclick={() => openNode(parentNode.id)}>Desde: {parentNode.title}</button>
            {/if}
          </p>
        {/if}
      </div>
      {#if unconfirmedCount > 0}
        <div class="head-actions">
          <button
            type="button"
            class="btn tiny ghost assumptions-jump"
            onclick={scrollToAssumptions}
          >
            {unconfirmedCount} {unconfirmedCount === 1 ? 'supuesto por revisar' : 'supuestos por revisar'}
            <ArrowDown size={13} />
          </button>
        </div>
      {/if}
    </header>

    {#if confirmingDeleteChat}
      {@const currentBranch = branchOf(node)}
      <div class="banner stale" role="alertdialog" aria-label="Confirmar eliminación de chat">
        <Trash2 size={16} />
        <div class="banner-body">
          <strong>¿Eliminar «{currentBranch?.name ?? 'este chat'}»?</strong>
          <span>Se borrarán sus {currentBranch?.nodes.length ?? 1} respuestas de este jardín.</span>
        </div>
        <div class="banner-actions">
          <button class="btn tiny stop" onclick={confirmDeleteChat}>Eliminar</button>
          <button class="btn tiny ghost" onclick={() => (confirmingDeleteChat = false)}>Cancelar</button>
        </div>
      </div>
    {/if}

    {#if generating}
      <div class="gen-state" role="status">
        <div>
          <strong><LoaderCircle class="spin" size={16} /> Generando respuesta</strong>
          <span>
            {done === 0
              ? `Consultando IA · ${elapsedSec}s · puedes detener sin perder nada`
              : `${done} de ${total} · ${elapsedSec}s · puedes detener y conservar lo parcial`}
          </span>
        </div>
        <div class="gen-bar" aria-hidden="true"><span style={`width:${Math.max(percent, 12)}%`}></span></div>
      </div>
    {:else if node.status === 'borrador'}
      <div class="banner">
        <CirclePause size={17} />
        <div class="banner-body">
          <strong>Detenido</strong>
          <span>Lo que ya se generó queda como borrador.</span>
        </div>
        <div class="banner-actions">
          <button class="btn tiny primary" onclick={() => resume(node)}>Reanudar</button>
          <button class="btn tiny ghost" onclick={() => discardDraft(node)}>Descartar</button>
        </div>
      </div>
    {/if}

    {#if !generating && node.model === 'motor-local (fallback)'}
      <div class="banner stale" role="status">
        <CircleExclamationPoint size={17} />
        <div class="banner-body">
          <strong>Modo local (sin conexión a IA)</strong>
          <span>
            {node.image
              ? 'El motor local no analiza fotografías; esta respuesta se basó solo en palabras clave.'
              : 'No se pudo conectar con la API; esta respuesta usa reglas locales básicas.'}
          </span>
        </div>
        <button class="btn tiny primary" onclick={() => recalc(node)}>Reintentar con IA</button>
      </div>
    {/if}

    <div class="living-plate">
      <!-- CIELO BOTÁNICO: Respuesta directa + clima ilustrado + escenario vivo -->
      <div class="plate-sky">
        <PlateScenery />

        {#if node.esencia}
          <section class="plate-answer" aria-label="Respuesta principal" data-aoi="lamina-answer">
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div class="essence" onpointermove={hoverEssence} onpointerleave={leaveEssence}>
              <p class="essence-text">
                {#each segments(node) as part}
                  {#if part.term}
                    <span class="term-wrap">
                      <button
                        class="term"
                        class:replaced={Boolean(node.replaced[part.term.word])}
                        title={node.replaced[part.term.word] ? `Término original: ${part.term.word}` : part.term.def}
                        onclick={(e) => toggleTermPopover(part.term!, e.currentTarget)}
                      >
                        {node.replaced[part.term.word] ?? part.text}<sup>{node.replaced[part.term.word] ? '↺' : '?'}</sup>
                      </button>
                    </span>
                  {:else}
                    {part.text}
                  {/if}
                {/each}
              </p>
            </div>
          </section>
        {/if}

        {#if showCareParams}
          {@const visibleParams = node.params.slice(0, 4)}
          {@const paramIcons = distinctParamIcons(visibleParams)}
          <aside class="plate-climate" aria-label="Condiciones del entorno" data-aoi="lamina-actions">
            {#each visibleParams as p, idx (p.label)}
              {@const ecoKind = paramIcons[idx]}
              <div class="climate-callout eco-kind-{ecoKind}">
                <span class="climate-art"><BotanicalArt kind={ecoKind} /></span>
                <span class="climate-copy">
                  <span class="climate-k">{p.label}</span>
                  <strong class="climate-v">{p.value}</strong>
                </span>
              </div>
            {/each}
          </aside>
        {/if}

        <!-- ESCENARIO VIVO CENTRAL: Se adapta según la tarea -->
        {#if done >= 3 && node.candidates?.length && selectedCandidate}
          <section class="plate-greenhouse" aria-label="Plantas recomendadas" data-aoi="lamina-candidates">
            <div class="greenhouse-shelf" role="tablist" aria-label="Elige una planta para inspeccionar">
              {#each node.candidates as c, idx (c.id)}
                {@const isSelected = idx === Math.min(selectedCandIdx, node.candidates.length - 1)}
                <button
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  class="shelf-pot"
                  class:selected={isSelected}
                  onclick={() => { selectedCandIdx = idx; stageTab = 'plant'; }}
                >
                  <div class="shelf-pot-art">
                    {#if isSelected}
                      <span class="shelf-pot-visitor" aria-hidden="true">
                        <svg viewBox="0 0 36 28">
                          <g transform="translate(18 14)" stroke="#3d2c1e">
                            <path d="M0 0 C-10 -12 -16 -5 -11 2 C-7 6 -2 4 0 0 Z" fill="#ebd07a" opacity="0.86" stroke-width="0.85" />
                            <path d="M0 0 C10 -12 16 -5 11 2 C7 6 2 4 0 0 Z" fill="#dfa94f" opacity="0.86" stroke-width="0.85" />
                            <path d="M0 2 C-7 10 -12 8 -8 2 C-5 0 -1 0 0 2 Z" fill="#c9863c" opacity="0.82" stroke-width="0.8" />
                            <path d="M0 2 C7 10 12 8 8 2 C5 0 1 0 0 2 Z" fill="#ebd07a" opacity="0.82" stroke-width="0.8" />
                            <ellipse cx="0" cy="1" rx="1.1" ry="5" fill="#3d2c1e" stroke="none" />
                          </g>
                        </svg>
                      </span>
                    {/if}
                    <PlantArt bare art={distinctCandidateArt(node.candidates, idx)} color={c.color} />
                  </div>
                  <strong class="shelf-pot-name">{c.name}</strong>
                  <span class="pet {c.pets}">
                    {#if c.pets === 'segura'}
                      <Check size={12} aria-hidden="true" />
                    {:else if c.pets === 'precaucion'}
                      <CircleExclamationPoint size={12} aria-hidden="true" />
                    {:else}
                      <Ban size={12} aria-hidden="true" />
                    {/if}
                    {petLabel[c.pets]}
                  </span>
                </button>
              {/each}
            </div>

            <div class="greenhouse-inspector plant-tag">
              <span class="tag-hole" aria-hidden="true"></span>
              {#if node.actions.length}
                <div class="inspector-tabs" role="tablist" aria-label="Vista de detalle">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={stageTab === 'plant'}
                    class:on={stageTab === 'plant'}
                    onclick={() => (stageTab = 'plant')}
                  >
                    <Leaf size={13} /> Ficha de {selectedCandidate.name}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={stageTab === 'steps'}
                    class:on={stageTab === 'steps'}
                    onclick={() => (stageTab = 'steps')}
                  >
                    <Sprout size={13} /> Qué hacer
                  </button>
                </div>
              {/if}

              {#if stageTab === 'plant' || !node.actions.length}
                <div class="inspector-plant">
                  <div class="inspector-head">
                    <div>
                      <h3>{selectedCandidate.name}</h3>
                      <p class="scientific">{selectedCandidate.scientific}</p>
                    </div>
                    <button class="btn tiny primary" onclick={() => chooseCandidate(selectedCandidate)}>
                      Elegir esta <ArrowRight size={13} />
                    </button>
                  </div>
                  <p class="inspector-fit">{selectedCandidate.fit}</p>
                  <ul class="inspector-specs">
                    <li>
                      <span class="spec-ico"><Sun size={15} /></span>
                      <span><span class="spec-k">Luz</span><strong>{selectedCandidate.light}</strong></span>
                    </li>
                    <li>
                      <span class="spec-ico"><Droplets size={15} /></span>
                      <span><span class="spec-k">Riego</span><strong>{selectedCandidate.water}</strong></span>
                    </li>
                    <li>
                      <span class="spec-ico"><Ruler size={15} /></span>
                      <span><span class="spec-k">Tamaño</span><strong>{selectedCandidate.size}</strong></span>
                    </li>
                  </ul>
                </div>
              {:else}
                <div class="inspector-steps" data-aoi="lamina-actions">
                  <ol class="step-leaf-list">
                    {#each node.actions as action, i (action)}
                      <li>
                        <div class="step-leaf-item">
                          <span class="num" aria-hidden="true">{i + 1}</span>
                          <span class="step-text">
                            {#each segmentsOf(action) as part}
                              {#if part.term}
                                <span class="term-wrap">
                                  <button
                                    type="button"
                                    class="term"
                                    class:replaced={Boolean(node.replaced[part.term.word])}
                                    title={node.replaced[part.term.word] ? `Término original: ${part.term.word}` : part.term.def}
                                    onclick={(e) => toggleTermPopover(part.term!, e.currentTarget)}
                                  >
                                    {node.replaced[part.term.word] ?? part.text}<sup>{node.replaced[part.term.word] ? '↺' : '?'}</sup>
                                  </button>
                                </span>
                              {:else}
                                {part.text}
                              {/if}
                            {/each}
                          </span>
                        </div>
                      </li>
                    {/each}
                  </ol>
                </div>
              {/if}
            </div>
          </section>
        {:else if done >= 1 && node.actions.length}
          <section class="plate-specimen-stage" aria-label="Pasos recomendados" data-aoi="lamina-actions">
            <div class="steps-diagram" bind:this={diagramEl}>
              <div class="diagram-plant">
                <ScenePlantSvg stepCount={node.actions.length} targets={branchTargets} />
              </div>

              {#each node.actions as action, i (action)}
                {#if i < 4}
                  <div
                    class="step-callout"
                    class:side-left={i % 2 === 0}
                    class:side-right={i % 2 === 1}
                    style={`grid-column:${i % 2 === 0 ? 1 : 3};grid-row:${Math.floor(i / 2) + 1};`}
                  >
                    <span class="step-eyelet" aria-hidden="true"></span>
                    <span class="num" aria-hidden="true">{i + 1}</span>
                    <span class="step-text">
                      {#each segmentsOf(action) as part}
                        {#if part.term}
                          <span class="term-wrap">
                            <button
                              type="button"
                              class="term"
                              class:replaced={Boolean(node.replaced[part.term.word])}
                              title={node.replaced[part.term.word] ? `Término original: ${part.term.word}` : part.term.def}
                              onclick={(e) => toggleTermPopover(part.term!, e.currentTarget)}
                            >
                              {node.replaced[part.term.word] ?? part.text}<sup>{node.replaced[part.term.word] ? '↺' : '?'}</sup>
                            </button>
                          </span>
                        {:else}
                          {part.text}
                        {/if}
                      {/each}
                    </span>
                  </div>
                {/if}
              {/each}
            </div>

            {#if node.actions.length > 4}
              <ol class="steps-extra">
                {#each node.actions as action, i (action)}
                  {#if i >= 4}
                    <li>
                      <div class="step-callout">
                        <span class="num" aria-hidden="true">{i + 1}</span>
                        <span class="step-text">{action}</span>
                      </div>
                    </li>
                  {/if}
                {/each}
              </ol>
            {/if}
          </section>
        {/if}

      </div>

      <!-- SUBSUELO BOTÁNICO: Corte estratigráfico (mantillo, sustrato con arena/perlita, grava de drenaje) -->
      <section id="supuestos-raices" class="info-soil" aria-label="Raíces: base de esta respuesta">
        <svg class="soil-edge-svg" viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0 32 L0 16 C85 6 165 24 260 14 C355 4 435 22 520 12 C610 2 700 22 795 14 C880 6 945 20 1000 12 L1000 32 Z"
            fill="#472f1e"
          />
          <path
            d="M0 16 C85 6 165 24 260 14 C355 4 435 22 520 12 C610 2 700 22 795 14 C880 6 945 20 1000 12"
            fill="none"
            stroke="#3d2c1e"
            stroke-width="1.2"
          />
        </svg>

        <!-- Capas de sustrato en grabado botánico: mantillo → arena/perlita → grava de drenaje -->
        <svg class="soil-strata-svg" viewBox="0 0 1200 340" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <!-- Grano fino de arena (punteado ocre) -->
            <pattern id="sandStipple" width="28" height="24" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="5" r="0.9" fill="#d9b784" opacity="0.34" />
              <circle cx="15" cy="11" r="0.7" fill="#c79f68" opacity="0.28" />
              <circle cx="23" cy="4" r="0.8" fill="#e6cfa6" opacity="0.26" />
              <circle cx="9" cy="19" r="0.75" fill="#d9b784" opacity="0.3" />
              <circle cx="21" cy="18" r="0.9" fill="#b88d56" opacity="0.25" />
            </pattern>
            <!-- Textura de perlita porosa (granulitos claros de aireación) -->
            <pattern id="perlitePattern" width="96" height="64" patternUnits="userSpaceOnUse">
              <path d="M18 20 Q22 17 24 21 Q22 25 18 24 Q15 22 18 20 Z" fill="#e8dfcc" opacity="0.72" stroke="#3d2c1e" stroke-width="0.6" />
              <path d="M64 14 Q67 12 69 15 Q67 18 63 17 Z" fill="#efe7d6" opacity="0.68" stroke="#3d2c1e" stroke-width="0.55" />
              <path d="M42 46 Q46 43 49 47 Q47 51 42 50 Q39 48 42 46 Z" fill="#e5dcc8" opacity="0.7" stroke="#3d2c1e" stroke-width="0.6" />
              <path d="M82 42 Q85 40 87 43 Q85 46 81 45 Z" fill="#efe7d6" opacity="0.64" stroke="#3d2c1e" stroke-width="0.55" />
              <circle cx="12" cy="48" r="1.8" fill="#dfd5bf" opacity="0.65" stroke="#3d2c1e" stroke-width="0.5" />
            </pattern>
            <!-- Lecho de grava y piedritas de drenaje en el fondo -->
            <pattern id="gravelBed" width="140" height="44" patternUnits="userSpaceOnUse">
              <ellipse cx="18" cy="24" rx="13" ry="7.5" transform="rotate(-8 18 24)" fill="#8e7d69" stroke="#2b1b10" stroke-width="0.9" />
              <ellipse cx="44" cy="29" rx="11" ry="6.5" transform="rotate(10 44 29)" fill="#7a6a58" stroke="#2b1b10" stroke-width="0.9" />
              <ellipse cx="68" cy="21" rx="14" ry="7" transform="rotate(-5 68 21)" fill="#a1907b" stroke="#2b1b10" stroke-width="0.9" />
              <ellipse cx="96" cy="28" rx="12" ry="7" transform="rotate(7 96 28)" fill="#857461" stroke="#2b1b10" stroke-width="0.9" />
              <ellipse cx="124" cy="22" rx="13" ry="7.2" transform="rotate(-11 124 22)" fill="#968571" stroke="#2b1b10" stroke-width="0.9" />
              <ellipse cx="32" cy="14" rx="6.5" ry="4" transform="rotate(14 32 14)" fill="#aba08e" stroke="#2b1b10" stroke-width="0.75" />
              <ellipse cx="84" cy="13" rx="7" ry="4.2" transform="rotate(-12 84 13)" fill="#726251" stroke="#2b1b10" stroke-width="0.75" />
              <ellipse cx="112" cy="36" rx="8" ry="4.5" transform="rotate(4 112 36)" fill="#6b5c4c" stroke="#2b1b10" stroke-width="0.75" />
              <ellipse cx="14" cy="37" rx="7.5" ry="4" transform="rotate(-4 14 37)" fill="#786857" stroke="#2b1b10" stroke-width="0.75" />
            </pattern>
          </defs>

          <!-- Estrato 1: Mantillo orgánico oscuro (arriba) -->
          <rect x="0" y="0" width="1200" height="72" fill="#472f1e" />
          <!-- Hojitas y ramitas finas descompuestas en el mantillo -->
          <g stroke="#8a6848" stroke-width="0.9" stroke-linecap="round" opacity="0.45">
            <path d="M52 18 L68 22 M194 34 L212 30 M330 20 L346 25 M470 36 L488 32 M690 22 L708 26 M860 32 L878 27 M1040 19 L1058 24" />
            <path d="M126 48 L138 52 M412 52 L426 48 M768 46 L782 51 M962 44 L976 49 M1130 38 L1144 43" />
          </g>

          <!-- Estrato 2: Sustrato arenoso con perlita (zona media) -->
          <path
            d="M0 68 C180 56 360 80 560 66 C760 52 960 76 1200 62 L1200 286 L0 286 Z"
            fill="#5e412b"
            stroke="#362315"
            stroke-width="1"
          />
          <path
            d="M0 68 C180 56 360 80 560 66 C760 52 960 76 1200 62 L1200 286 L0 286 Z"
            fill="url(#sandStipple)"
          />
          <path
            d="M0 82 C200 72 400 94 620 80 C840 66 1020 88 1200 76 L1200 278 L0 278 Z"
            fill="url(#perlitePattern)"
          />

          <!-- Estrato 3: Lecho de grava y piedritas de drenaje (fondo) -->
          <path
            d="M0 282 C220 272 440 292 680 280 C900 270 1060 286 1200 276 L1200 340 L0 340 Z"
            fill="#422e1f"
            stroke="#2b1b10"
            stroke-width="1"
          />
          <rect x="0" y="288" width="1200" height="52" fill="url(#gravelBed)" opacity="0.92" />
        </svg>
        <div class="soil-life" aria-hidden="true">
          <span class="soil-sprout"><BotanicalArt kind="sprout" /></span>
          <span class="soil-beetle"><BotanicalArt kind="beetle" /></span>
          <span class="soil-worm"><BotanicalArt kind="worm" /></span>
        </div>
        <div class="soil-top-row">
          <div class="eco-roots-art" aria-hidden="true">
            <BotanicalArt kind="roots" />
          </div>
          {#if !hasRootDetails}
            <p class="soil-note">Todos los datos principales de esta respuesta están confirmados.</p>
          {/if}
        </div>

        {#if hasRootDetails}
          <div class="soil-content">
            <SupuestosCriticos />
            {#if node.image && node.visualObservations?.length}
              <div class="sections soil-sections" data-aoi="lamina-details">
                <details class="section visual-obs-section" open>
                  <summary>
                    <span class="section-title visual-obs-title"><ScanLine size={14} /> Lo que observé en la foto</span>
                    <span class="section-cue">
                      <span>{node.visualObservations.length} {node.visualObservations.length === 1 ? 'rasgo' : 'rasgos'}</span>
                      <span class="chevron-chip"><ChevronDown class="chevron" size={15} /></span>
                    </span>
                  </summary>
                  <ul class="visual-obs-list">
                    {#each node.visualObservations as obs (obs)}
                      {#if obs.toLowerCase().startsWith('incierto:')}
                        <li class="obs-uncertain">
                          <span class="obs-tag">Incierto</span>
                          <span>{obs.slice(9).trim()}</span>
                        </li>
                      {:else}
                        <li>{obs}</li>
                      {/if}
                    {/each}
                  </ul>
                </details>
              </div>
            {/if}
          </div>
        {/if}
      </section>
    </div>
  </article>

  {#if selPrompt}
    {@const known = findGlossaryTerm(selPrompt.text)}
    <div class="sel-float" class:below={selPrompt.below} style={`left:${selPrompt.x}px;top:${selPrompt.y}px;`}>
      <button
        type="button"
        class="btn tiny primary"
        disabled={selLoading}
        onclick={consultSelection}
      >
        {#if selLoading}
          <LoaderCircle size={13} class="spin" /> Consultando…
        {:else}
          <BookOpen size={13} /> {known ? 'Ver en glosario' : 'Consultar significado'}
        {/if}
      </button>
    </div>
  {/if}

  {#if hoverWord}
    <div
      class="sel-float"
      class:below={hoverWord.below}
      role="group"
      aria-label="Consultar término"
      style={`left:${hoverWord.x}px;top:${hoverWord.y}px;`}
      onpointerenter={cancelHoverHide}
      onpointerleave={() => scheduleHoverHide(500)}
    >
      <button
        type="button"
        class="btn tiny primary hover-ask"
        disabled={selLoading}
        title={`Consultar «${hoverWord.text}» en el glosario`}
        onclick={consultHover}
      >
        {#if selLoading}
          <LoaderCircle size={13} class="spin" /> Consultando…
        {:else}
          <BookOpen size={13} /> Consultar «{hoverWord.text}»
        {/if}
      </button>
    </div>
  {/if}

  {#if openTerm}
    <div
      class="sel-popover"
      class:below={openTerm.below}
      style={`left:${openTerm.x}px;top:${openTerm.y}px;`}
      role="dialog"
      aria-label="Definición del término"
    >
      <button type="button" class="icon-btn mini pop-close" aria-label="Cerrar" onclick={() => (openTerm = null)}>
        <X size={12} />
      </button>
      <strong>{openTerm.term.word}</strong>
      <span class="def">{openTerm.term.def}</span>
      <span class="popover-label">Cambiar por lenguaje llano en:</span>
      <span class="popover-actions">
        <button type="button" class="btn tiny" onclick={() => openTerm && apply(openTerm.term, 'hilo')}>Esta respuesta</button>
        <button type="button" class="btn tiny" onclick={() => openTerm && apply(openTerm.term, 'especie')}>Esta planta</button>
        <button type="button" class="btn tiny" onclick={() => openTerm && apply(openTerm.term, 'global')}>Siempre</button>
      </span>
    </div>
  {/if}

  {#if selResult}
    <div
      class="sel-popover"
      class:below={selResult.below}
      style={`left:${selResult.x}px;top:${selResult.y}px;`}
      role="dialog"
      aria-label="Definición del término"
    >
      <button type="button" class="icon-btn mini pop-close" aria-label="Cerrar" onclick={() => (selResult = null)}>
        <X size={12} />
      </button>
      <strong>{selResult.term.word}</strong>
      <span class="sel-plain">Llano: {selResult.term.plain}</span>
      <span class="def">{selResult.term.def}</span>
      <span class="popover-label">Cambiar por lenguaje llano en:</span>
      <span class="popover-actions">
        <button type="button" class="btn tiny" onclick={() => { if (selResult) { apply(selResult.term, 'hilo'); selResult = null; } }}>Esta respuesta</button>
        <button type="button" class="btn tiny" onclick={() => { if (selResult) { apply(selResult.term, 'especie'); selResult = null; } }}>Esta planta</button>
        <button type="button" class="btn tiny" onclick={() => { if (selResult) { apply(selResult.term, 'global'); selResult = null; } }}>Siempre</button>
      </span>
      <div class="sel-pop-actions">
        <button
          type="button"
          class="btn tiny ghost"
          onclick={() => {
            if (!selResult) return;
            removeGlossaryTerm(selResult.term.word);
            selResult = null;
          }}
        >Quitar del glosario</button>
      </div>
    </div>
  {/if}
{/if}

<style>
  .sel-float {
    position: fixed;
    z-index: 65;
    transform: translate(-50%, -100%);
    filter: drop-shadow(0 6px 14px color-mix(in srgb, var(--ink) 20%, transparent));
  }
  .sel-float.below {
    transform: translate(-50%, 0);
  }
  .sel-popover {
    position: fixed;
    z-index: 65;
    transform: translate(-50%, -100%);
    width: min(320px, calc(100vw - 24px));
    padding: 13px 14px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: var(--panel);
    box-shadow: var(--shadow-lg);
    font-size: var(--text-sm);
    line-height: 1.45;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .sel-popover.below {
    transform: translate(-50%, 0);
  }
  .sel-popover .pop-close {
    position: absolute;
    top: 6px;
    right: 6px;
  }
  .sel-popover strong {
    display: block;
    padding-right: 24px;
    font-family: var(--serif);
    font-size: var(--text-base);
    color: var(--moss-dark);
  }
  .sel-popover .def {
    display: block;
    margin: 2px 0 6px;
    color: var(--muted);
  }
  .sel-plain {
    align-self: flex-start;
    font-size: var(--text-xs);
    padding: 2px 8px;
    border-radius: 999px;
    background: var(--moss-soft);
    color: var(--moss-dark);
  }
  @media (max-width: 860px) {
    .sel-popover,
    .sel-popover.below {
      left: 12px !important;
      right: 12px !important;
      bottom: 12px !important;
      top: auto !important;
      transform: none;
      width: auto;
      z-index: 70;
    }
  }
  .sel-pop-actions {
    display: flex;
    justify-content: flex-end;
  }
  .eyebrow-date {
    white-space: nowrap;
  }
  .species-conf {
    margin-left: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: var(--text-xs);
    text-transform: lowercase;
    white-space: nowrap;
    flex-shrink: 0;
    background: var(--panel-2);
    border: 1px solid var(--line);
    color: var(--muted);
  }
  .species-conf.alta {
    background: var(--moss-soft);
    color: var(--moss);
  }
  .species-conf.baja {
    background: color-mix(in srgb, var(--amber, #b45309) 14%, transparent);
    color: var(--amber, #b45309);
  }
  .visual-obs-section {
    --section-tone: var(--olive);
    --section-soft: var(--olive-soft);
  }
  .visual-obs-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .visual-obs-title :global(svg) {
    color: var(--olive);
  }
  .visual-obs-list {
    margin: 0;
    padding: 12px 14px 14px 30px;
    font-size: var(--text-sm);
    color: var(--ink-soft);
    line-height: 1.55;
    display: grid;
    gap: 6px;
    animation: rise 160ms var(--ease);
  }
  .visual-obs-list .obs-uncertain {
    list-style: none;
    margin-left: -16px;
    padding: 7px 10px;
    border-radius: 8px;
    background: var(--ochre-soft, color-mix(in srgb, var(--honey) 12%, transparent));
    border: 1px solid color-mix(in srgb, var(--honey) 25%, transparent);
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: var(--text-sm);
  }
  .obs-tag {
    flex-shrink: 0;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--ochre, #b45309);
    background: var(--panel);
    border: 1px solid color-mix(in srgb, var(--honey) 35%, transparent);
  }
  .title-loading {
    display: flex;
    align-items: center;
    min-height: 1.3em;
  }
  .title-skeleton {
    display: inline-block;
    width: min(280px, 70%);
    height: 1.05em;
    border-radius: 8px;
    background: linear-gradient(
      90deg,
      var(--panel-2) 25%,
      var(--line) 50%,
      var(--panel-2) 75%
    );
    background-size: 200% 100%;
    animation: title-shimmer 1.3s infinite linear;
  }
  @keyframes title-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
  .head-more {
    display: inline-block;
  }
  .head-more-menu {
    left: auto;
    right: 0;
    min-width: 185px;
  }
  .chevron-chip {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    border: 1px solid var(--line-strong);
    background: var(--panel);
    color: var(--muted);
  }
  .chevron-chip :global(.chevron) {
    color: var(--muted);
  }
  .hover-ask {
    max-width: 260px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
