<script lang="ts">
  import {
    ArrowRight,
    ArrowUpRight,
    BookOpen,
    CalendarDays,
    ChevronDown,
    CircleExclamationPoint,
    CirclePause,
    Download,
    Droplets,
    Ellipsis,
    FlaskConical,
    Flower2,
    Gauge,
    Info,
    Layers,
    Leaf,
    LoaderCircle,
    MessagesSquare,
    Pin,
    PinOff,
    RefreshCw,
    Ruler,
    ScanLine,
    ScrollText,
    Sprout,
    Square,
    Stethoscope,
    Sun,
    Trash2,
    Undo2,
    UserRound,
    Wind,
    X
  } from '@lucide/svelte';
  import type { Candidate, KnowledgeNode, Term } from '#lib/types';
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
    openLedger,
    openNode,
    recalc,
    refineWithAnswers,
    reformulate,
    regenerate,
    removeGlossaryTerm,
    replaceTerm,
    restoreTerms,
    resume,
    stopGeneration,
    togglePin,
    toast,
    validateTermSelection
  } from '#lib/store.svelte';
  import { formatDate } from '#lib/format';
  import { DOOR_GUIDES, type DoorId } from '#lib/data/onboarding';
  import GuiaInicio from './GuiaInicio.svelte';
  import PlantArt from './PlantArt.svelte';
  import SupuestosCriticos from './SupuestosCriticos.svelte';

  const node = $derived(activeNode());
  const parentNode = $derived(
    node?.parentId ? allNodes().find((n) => n.id === node.parentId) : undefined
  );
  const parentDiff = $derived.by(() => {
    if (!node || !parentNode) return [];
    const out: string[] = [];
    if (node.species !== parentNode.species) {
      out.push(`Especie: ${parentNode.species} → ${node.species}`);
    }
    if (node.actions.length !== parentNode.actions.length) {
      out.push(`Pasos: ${parentNode.actions.length} → ${node.actions.length}`);
    }
    const parentAssumed = new Set(
      parentNode.cards.filter((c) => c.type === 'supuesto').map((c) => c.text)
    );
    const newAssumed = node.cards.filter(
      (c) => c.type === 'supuesto' && !parentAssumed.has(c.text)
    ).length;
    if (newAssumed) out.push(`${newAssumed} ${newAssumed === 1 ? 'suposición nueva' : 'suposiciones nuevas'}`);
    if (node.esencia !== parentNode.esencia && !out.length) {
      out.push('Síntesis reformulada respecto al original');
    }
    return out;
  });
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

  let openTerm = $state<Term | null>(null);
  let lastNodeId = $state('');
  let laminaEl = $state<HTMLElement | null>(null);
  let selPrompt = $state<{ text: string; sentence: string; x: number; y: number; below: boolean; rectLeft: number; rectTop: number; rectBottom: number } | null>(null);
  let selResult = $state<{ term: Term; x: number; y: number; below: boolean } | null>(null);
  let selLoading = $state(false);
  let refineAnswers = $state<Record<string, string>>({});
  let refineOpen = $state(false);
  let refineStep = $state(0);
  let confirmingDeleteChat = $state(false);
  let promptExpanded = $state(false);
  let promptOverflow = $state(false);
  let askTextEl = $state<HTMLParagraphElement | null>(null);

  $effect(() => {
    const id = node?.id ?? '';
    if (id !== lastNodeId) {
      lastNodeId = id;
      refineOpen = false;
      refineStep = 0;
      selPrompt = null;
      selResult = null;
      openTerm = null;
      confirmingDeleteChat = false;
      promptExpanded = false;
      promptOverflow = false;
      if (id) activeDoor = null;
    }
  });

  $effect(() => {
    const el = askTextEl;
    const promptText = node?.prompt ?? '';
    if (!el || !promptText) {
      promptOverflow = false;
      return;
    }
    const measure = () => {
      if (!promptExpanded) {
        promptOverflow = el.scrollHeight > el.clientHeight + 1;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });

  function closeFloatingTermUi() {
    selPrompt = null;
    selResult = null;
    openTerm = null;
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
  }

  function handleWindowKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape' && (selPrompt || selResult || openTerm)) {
      closeFloatingTermUi();
    }
  }

  function toggleRefineOption(qId: string, option: string) {
    refineAnswers = {
      ...refineAnswers,
      [qId]: refineAnswers[qId] === option ? '' : option
    };
  }

  function submitRefine() {
    if (!node?.followUpQuestions?.length) return;
    const payload = node.followUpQuestions
      .map((q) => ({ question: q.question, answer: (refineAnswers[q.id] ?? '').trim() }))
      .filter((x) => x.answer);
    if (!payload.length) return;
    if (refineWithAnswers(node, payload)) {
      refineAnswers = {};
      refineOpen = false;
      refineStep = 0;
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
    const centerX = rect.left + rect.width / 2;
    const x = Math.min(window.innerWidth - 108, Math.max(108, centerX));
    const below = rect.top < 110;
    const y = below ? Math.min(window.innerHeight - 56, rect.bottom + 8) : Math.max(64, rect.top - 8);
    const sentence = range.commonAncestorContainer.textContent?.trim() ?? '';
    openTerm = null;
    selResult = null;
    selPrompt = { text, sentence, x, y, below, rectLeft: centerX, rectTop: rect.top, rectBottom: rect.bottom };
  }

  async function consultSelection() {
    if (!selPrompt || selLoading || !node) return;
    const { text, sentence, rectLeft, rectTop, rectBottom } = selPrompt;
    selLoading = true;
    try {
      const { term } = await lookupTermWithAi(text, {
        species: node.species,
        sentence
      });
      const halfPop = Math.min(150, (window.innerWidth - 24) / 2);
      const popX = Math.min(window.innerWidth - halfPop - 12, Math.max(halfPop + 12, rectLeft));
      const popBelow = rectTop < 250;
      const popY = popBelow
        ? Math.min(window.innerHeight - 24, rectBottom + 10)
        : Math.max(64, rectTop - 8);
      selPrompt = null;
      openTerm = null;
      selResult = { term, x: popX, y: popY, below: popBelow };
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo consultar la definición');
    } finally {
      selLoading = false;
    }
  }

  let activeDoor = $state<DoorId | null>(null);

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

  function startWith(doorId: DoorId) {
    activeDoor = doorId;
    app.activeNodeId = '';
    app.forkFromId = '';
    app.branchTarget = 'new';
    app.newBranchName = '';
    app.leftOpen = false;
    app.rightOpen = false;
  }

  function closeGuide(clearComposer = false) {
    activeDoor = null;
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

  function segments(n: KnowledgeNode) {
    const terms = [...app.glossary].sort((a, b) => b.word.length - a.word.length);
    const out: { text: string; term?: Term }[] = [];
    let rest = n.esencia;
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
      refineAnswers = {};
      lastNodeId = id;
    }
  });

  function onWindowClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest('.term-wrap')) openTerm = null;
  }
</script>

<svelte:window
  onclick={onWindowClick}
  onpointerdown={handleWindowPointerDown}
  onkeydown={handleWindowKeyDown}
  onresize={() => (selPrompt = null)}
/>

{#if !node}
  <section class="empty">
    {#if activeDoor}
      <GuiaInicio
        doorId={activeDoor}
        onBack={() => closeGuide(true)}
        onSkip={() => closeGuide(false)}
      />
    {:else}
      <h1>¿Qué quieres entender hoy?</h1>
      <p class="empty-lead">
        No necesitas saber botánica ni saber cómo explicarlo. Cuéntame lo que ves y te pregunto lo que falte.
      </p>
      <div class="doors">
        {#each DOOR_GUIDES as door (door.id)}
          {@const DoorIcon = doorIcons[door.id]}
          <button class="door" onclick={() => startWith(door.id)}>
            <span class="door-icon" aria-hidden="true"><DoorIcon size={20} /></span>
            <strong>{door.title}</strong>
            <span>{door.text}</span>
            <span class="door-arrow" aria-hidden="true"><ArrowUpRight size={17} /></span>
          </button>
        {/each}
      </div>
      <p class="empty-note"><Info size={13} /> También puedes subir o arrastrar una foto de tu planta abajo.</p>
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
      <div class="head-actions">
        <button
          class="btn tiny ghost"
          aria-label={node.pinned ? 'Quitar de fijadas' : 'Fijar respuesta'}
          aria-pressed={node.pinned}
          onclick={() => togglePin(node)}
        >
          {#if node.pinned}<PinOff size={14} /> Fijada{:else}<Pin size={14} /> Fijar{/if}
        </button>
        <details class="more head-more">
          <summary class="btn tiny ghost" aria-label="Más acciones">
            <Ellipsis size={15} /> Más
          </summary>
          <div class="more-menu head-more-menu">
            <button class="btn tiny ghost" onclick={() => regenerate(node)}><RefreshCw size={13} /> Otra versión</button>
            <button class="btn tiny ghost" onclick={download}><Download size={13} /> Exportar respuesta</button>
            <button class="btn tiny ghost" onclick={() => (confirmingDeleteChat = true)}><Trash2 size={13} /> Eliminar chat</button>
          </div>
        </details>
      </div>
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
    {:else if node.status === 'desactualizada'}
      <div class="banner stale">
        <CircleExclamationPoint size={17} />
        <div class="banner-body">
          <strong>El contexto cambió</strong>
          <span>{node.staleReason ?? 'Esta respuesta puede estar desactualizada.'}</span>
        </div>
        <button class="btn tiny primary" onclick={() => recalc(node)}>Recalcular</button>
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

    {#if node.prompt}
      <section class="ask" aria-label="Tu mensaje" data-aoi="lamina-prompt">
        <span class="ask-icon" aria-hidden="true"><UserRound size={15} /></span>
        <div>
          <span class="ask-label">Tu mensaje</span>
          <p bind:this={askTextEl} class="ask-text" class:clamped={!promptExpanded}>{node.prompt}</p>
          {#if promptOverflow || promptExpanded}
            <button
              type="button"
              class="link ask-toggle"
              aria-expanded={promptExpanded}
              onclick={() => (promptExpanded = !promptExpanded)}
            >
              {promptExpanded ? 'Mostrar menos' : 'Ver mensaje completo'}
            </button>
          {/if}
          {#if node.image}
            <img class="ask-image" src={node.image} alt="Foto de la planta enviada" />
          {/if}
        </div>
      </section>
    {/if}

    {#if node.esencia}
      <section class="essence" aria-label="Respuesta" data-aoi="lamina-answer">
        <p class="eyebrow">Respuesta</p>
        <p class="essence-text">
          {#each segments(node) as part}
            {#if part.term}
              <span class="term-wrap">
                <button
                  class="term"
                  class:replaced={Boolean(node.replaced[part.term.word])}
                  title={node.replaced[part.term.word] ? `Término original: ${part.term.word}` : part.term.def}
                  onclick={() => {
                    selPrompt = null;
                    selResult = null;
                    openTerm = openTerm?.word === part.term?.word ? null : part.term!;
                  }}
                >
                  {node.replaced[part.term.word] ?? part.text}<sup>{node.replaced[part.term.word] ? '↺' : '?'}</sup>
                </button>
                {#if openTerm?.word === part.term.word}
                  <span class="popover">
                    <button class="icon-btn mini pop-close" aria-label="Cerrar" onclick={() => (openTerm = null)}><X size={12} /></button>
                    <strong>{part.term.word}</strong>
                    <span class="def">{part.term.def}</span>
                    <span class="popover-label">Cambiar por lenguaje llano en:</span>
                    <span class="popover-actions">
                      <button class="btn tiny" onclick={() => apply(part.term!, 'hilo')}>Esta respuesta</button>
                      <button class="btn tiny" onclick={() => apply(part.term!, 'especie')}>Esta planta</button>
                      <button class="btn tiny" onclick={() => apply(part.term!, 'global')}>Siempre</button>
                    </span>
                  </span>
                {/if}
              </span>
            {:else}
              {part.text}
            {/if}
          {/each}
        </p>
      </section>
    {/if}

    {#if node.image && node.visualObservations?.length}
      <details class="section visual-obs-section" data-aoi="lamina-details">
        <summary>
          <span class="section-title visual-obs-title"><ScanLine size={14} /> Lo que observé en la foto</span>
          <span class="section-cue">
            <span>{node.visualObservations.length} {node.visualObservations.length === 1 ? 'rasgo' : 'rasgos'}</span>
            <ChevronDown class="chevron" size={15} />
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
    {/if}

    {#if done >= 3 && node.candidates?.length}
      <section class="candidates" aria-label="Plantas candidatas" data-aoi="lamina-candidates">
        {#each node.candidates as c (c.id)}
          <article class="cand">
            <div class="cand-art"><PlantArt art={c.art} color={c.color} /></div>
            <div class="cand-body">
              <h3>{c.name}</h3>
              <p class="scientific">{c.scientific}</p>
              <p class="fit">{c.fit}</p>
              <p class="needs">{c.needs}</p>
              <div class="cand-meta">
                <span><Sun size={10} /> {c.light}</span>
                <span><Droplets size={10} /> {c.water}</span>
                <span><Ruler size={10} /> {c.size}</span>
              </div>
              <p class="pet {c.pets}">{petLabel[c.pets]}</p>
              <button class="btn tiny primary" onclick={() => chooseCandidate(c)}>Elegir esta <ArrowRight size={13} /></button>
            </div>
          </article>
        {/each}
      </section>
      {#if node.brief?.pets === 'mascotas' || node.candidates.some((c) => c.pets !== 'segura')}
        <p class="safety-note" role="note" data-aoi="lamina-candidates">
          Orientación botánica general: si convives con mascotas o niños pequeños, confirma la toxicidad exacta antes de llevarla a casa.
        </p>
      {/if}
    {/if}

    {#if done >= 1 && node.actions.length}
      <section class="actions" aria-label="Acciones" data-aoi="lamina-actions">
        <h2>Qué hacer</h2>
        <ol>
          {#each node.actions as action, i (action)}
            <li><span class="num">{i + 1}</span>{action}</li>
          {/each}
        </ol>
      </section>
    {/if}

    {#if done >= 2 && node.params.length && node.brief?.goal !== 'diagnosticar'}
      <section class="params-block" aria-labelledby="params-title" data-aoi="lamina-actions">
        <h2 id="params-title">Datos de cuidado</h2>
        <div class="params">
          {#each node.params.slice(0, 4) as p (p.label)}
            {@const ParamIcon = paramIcon(p.label)}
            <div class="param"><span class="k"><ParamIcon size={12} /> {p.label}</span><strong class="v">{p.value}</strong></div>
          {/each}
        </div>
      </section>
    {/if}

    <SupuestosCriticos />

    {#if done >= 3 && node.sections.length}
      <section class="sections" data-aoi="lamina-details">
        {#if parentNode && parentDiff.length}
          <details class="section section-diff" open>
            <summary>
              <span class="section-title">Qué cambió desde «{parentNode.title}»</span>
              <span class="section-cue">
                <span class="cue-closed">Comparar</span>
                <span class="cue-open">Ocultar</span>
                <ChevronDown class="chevron" size={15} />
              </span>
            </summary>
            <p class="body">
              {parentDiff.join(' · ')}.
              <button class="link" onclick={() => openNode(parentNode.id)}>Abrir original</button>
            </p>
          </details>
        {/if}
        {#each node.sections as s, i (s.title + i)}
          <details class="section">
            <summary>
              <span class="section-title">{s.title}</span>
              <span class="section-cue">
                <span class="cue-closed">Ver detalles</span>
                <span class="cue-open">Ocultar</span>
                <ChevronDown class="chevron" size={15} />
              </span>
            </summary>
            <p class="body">{s.body}</p>
          </details>
        {/each}
      </section>
    {/if}

    {#if !generating && node.followUpQuestions?.length}
      {@const questions = node.followUpQuestions}
      {@const answeredCount = questions.filter((q) => (refineAnswers[q.id] ?? '').trim()).length}
      {@const activeQ = questions[Math.min(refineStep, questions.length - 1)]}
      <section class="refine-box" class:open={refineOpen} aria-label="Afina esta respuesta" data-aoi="lamina-refine">
        <button
          type="button"
          class="refine-toggle"
          aria-expanded={refineOpen}
          onclick={() => (refineOpen = !refineOpen)}
        >
          <span class="refine-toggle-left">
            <span class="refine-toggle-title">Afina esta respuesta</span>
            <span class="refine-toggle-sub">
              {#if refineOpen}
                Pregunta {refineStep + 1} de {questions.length}{answeredCount ? ` · ${answeredCount} ${answeredCount === 1 ? 'respondida' : 'respondidas'}` : ''}
              {:else if answeredCount}
                {answeredCount} de {questions.length} respondidas
              {:else}
                {questions.length} preguntas rápidas
              {/if}
            </span>
          </span>
          <span class="refine-toggle-cta">
            {refineOpen ? 'Ocultar' : 'Responder'}
            <ChevronDown class="chevron" size={14} />
          </span>
        </button>

        {#if refineOpen && activeQ}
          <div class="refine-stepper">
            <div class="refine-steps" role="tablist" aria-label="Preguntas para afinar">
              {#each questions as q, i (q.id)}
                {@const isAnswered = Boolean((refineAnswers[q.id] ?? '').trim())}
                <button
                  type="button"
                  role="tab"
                  aria-selected={i === refineStep}
                  aria-label={`Pregunta ${i + 1}: ${q.question}${isAnswered ? ', respondida' : ''}`}
                  class="refine-step-tab"
                  class:active={i === refineStep}
                  class:answered={isAnswered}
                  onclick={() => (refineStep = i)}
                >
                  <span>Pregunta {i + 1}</span>
                  {#if isAnswered}<span class="refine-step-check" aria-hidden="true">✓</span>{/if}
                </button>
              {/each}
              <span class="sr-only" aria-live="polite">Pregunta {refineStep + 1} de {questions.length}: {activeQ.question}</span>
            </div>

            <div class="refine-q">
              <p class="refine-question">{activeQ.question}</p>
              {#if activeQ.why}<p class="refine-why">{activeQ.why}</p>{/if}
              {#if activeQ.options.length}
                <div class="refine-opts" role="group" aria-label="Sugerencias de respuesta">
                  {#each activeQ.options as opt (opt)}
                    {@const checked = refineAnswers[activeQ.id] === opt}
                    <button
                      type="button"
                      class="refine-opt"
                      class:on={checked}
                      aria-pressed={checked}
                      onclick={() => toggleRefineOption(activeQ.id, opt)}
                    >
                      <span class="refine-check" aria-hidden="true">{#if checked}✓{/if}</span>
                      <span class="refine-opt-text">{opt}</span>
                    </button>
                  {/each}
                </div>
              {/if}
              {#if !activeQ.options.includes(refineAnswers[activeQ.id] ?? '')}
                <input
                  class="refine-custom"
                  type="text"
                  aria-label="Tu respuesta"
                  placeholder="O escribe tu propio dato…"
                  value={refineAnswers[activeQ.id] ?? ''}
                  oninput={(e) => {
                    refineAnswers = { ...refineAnswers, [activeQ.id]: (e.currentTarget as HTMLInputElement).value };
                  }}
                />
              {/if}
            </div>

            <div class="refine-foot">
              <div class="refine-nav">
                <button
                  type="button"
                  class="btn tiny ghost"
                  disabled={refineStep === 0}
                  onclick={() => (refineStep = Math.max(0, refineStep - 1))}
                >
                  Anterior
                </button>
                {#if refineStep < questions.length - 1}
                  <button
                    type="button"
                    class="btn tiny ghost"
                    onclick={() => (refineStep = Math.min(questions.length - 1, refineStep + 1))}
                  >
                    Siguiente <ArrowRight size={12} />
                  </button>
                {/if}
              </div>
              <button
                type="button"
                class="btn tiny primary"
                disabled={answeredCount === 0}
                onclick={submitRefine}
              >
                Generar respuesta afinada{answeredCount ? ` (${answeredCount})` : ''} <ArrowRight size={13} />
              </button>
            </div>
          </div>
        {/if}
      </section>
    {/if}

    <footer class="provenance" data-aoi="lamina-refine">
      <span>{node.model}</span>
      <div class="prov-actions">
        <button class="link" onclick={() => openLedger('lamina')}><ScrollText size={13} /> Ver datos guardados</button>
        <button class="link" onclick={() => reformulate(node)}><RefreshCw size={13} /> Reformular</button>
        {#if Object.keys(node.replaced).length}
          <button class="link" onclick={() => restoreTerms(node)}><Undo2 size={13} /> Restaurar términos</button>
        {/if}
      </div>
    </footer>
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
    width: min(300px, calc(100vw - 24px));
    padding: 12px 13px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: var(--panel);
    box-shadow: var(--shadow-lg);
    font-size: 12.5px;
    line-height: 1.45;
    display: flex;
    flex-direction: column;
    gap: 5px;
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
    font-size: 14px;
    color: var(--moss-dark);
  }
  .sel-popover .def {
    display: block;
    margin: 2px 0 6px;
    color: var(--muted);
  }
  .sel-plain {
    align-self: flex-start;
    font-size: 11px;
    padding: 2px 7px;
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
  .ask-image {
    display: block;
    margin-top: 8px;
    max-width: min(260px, 100%);
    max-height: 180px;
    border-radius: 10px;
    border: 1px solid var(--line-strong);
    object-fit: cover;
  }
  .eyebrow-date {
    white-space: nowrap;
  }
  .species-conf {
    margin-left: 4px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 11px;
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
    margin: 14px 0 6px;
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
    font-size: 13.5px;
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
    font-size: 13px;
  }
  .obs-tag {
    flex-shrink: 0;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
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
  .refine-box {
    margin: 14px 0;
    border-radius: 10px;
    background: var(--panel);
    border: 1px solid var(--line);
    border-left: 3px solid var(--plum);
    overflow: hidden;
    transition: border-color 140ms var(--ease), box-shadow 160ms var(--ease);
  }
  .refine-box:hover {
    border-color: var(--line-strong);
    box-shadow: var(--shadow-sm);
  }
  .refine-box.open {
    border-color: var(--line-strong);
  }
  .refine-toggle {
    width: 100%;
    min-height: 44px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 14px;
    border: 0;
    background: transparent;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
    transition: background 140ms var(--ease);
  }
  .refine-toggle:hover {
    background: var(--panel-2);
  }
  .refine-box.open .refine-toggle {
    border-bottom: 1px solid var(--line);
  }
  .refine-toggle-left {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .refine-toggle-title {
    font-size: 13.5px;
    font-weight: 600;
  }
  .refine-toggle-sub {
    font-size: 12px;
    color: var(--muted);
  }
  .refine-toggle-cta {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  .refine-toggle:hover .refine-toggle-cta {
    color: var(--moss-dark);
  }
  .refine-toggle-cta :global(.chevron) {
    color: var(--muted);
    transition: transform 160ms var(--ease);
  }
  .refine-box.open .refine-toggle-cta :global(.chevron) {
    transform: rotate(180deg);
  }
  .refine-stepper {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px;
    background: var(--panel);
    animation: rise 160ms var(--ease);
  }
  .refine-steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
    gap: 3px;
    padding: 3px;
    border-radius: 9px;
    background: var(--panel-2);
    border: 1px solid var(--line);
  }
  .refine-step-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms var(--ease), color 140ms var(--ease), box-shadow 140ms var(--ease);
  }
  .refine-step-tab:hover {
    color: var(--ink);
  }
  .refine-step-tab.active {
    background: var(--panel);
    color: var(--ink);
    font-weight: 600;
    box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent);
  }
  .refine-step-tab.answered:not(.active) {
    color: var(--moss-dark);
  }
  .refine-step-check {
    display: inline-grid;
    place-items: center;
    width: 15px;
    height: 15px;
    border-radius: 999px;
    background: var(--moss);
    color: #fff;
    font-size: 9px;
    line-height: 1;
  }
  .refine-q {
    padding: 0;
    background: transparent;
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .refine-question {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--ink);
  }
  .refine-why {
    margin: -2px 0 2px;
    font-size: 12px;
    color: var(--muted);
  }
  .refine-opts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .refine-opt {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--ink);
    border-radius: 8px;
    padding: 9px 12px;
    min-height: 40px;
    font-size: 13px;
    cursor: pointer;
    transition: border-color 140ms var(--ease), background 140ms var(--ease);
  }
  .refine-opt:hover {
    border-color: var(--line-strong);
    background: var(--panel);
  }
  .refine-opt.on {
    background: var(--moss-soft);
    border-color: var(--moss);
    color: var(--moss-dark);
    font-weight: 500;
  }
  .refine-check {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 17px;
    height: 17px;
    border-radius: 4px;
    border: 1.5px solid var(--line-strong);
    background: var(--panel);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    transition: background 140ms var(--ease), border-color 140ms var(--ease);
  }
  .refine-opt.on .refine-check {
    background: var(--moss);
    border-color: var(--moss);
  }
  .refine-opt-text {
    min-width: 0;
    line-height: 1.35;
  }
  .refine-custom {
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--ink);
    border-radius: 8px;
    padding: 8px 11px;
    font-size: 12.5px;
  }
  .refine-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 2px;
  }
  .refine-nav {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .head-more {
    display: inline-block;
  }
  .head-more-menu {
    left: auto;
    right: 0;
    min-width: 175px;
  }
</style>
