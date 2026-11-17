<script lang="ts">
  import {
    ArrowRight,
    ArrowUpRight,
    BookOpen,
    CalendarDays,
    ChevronDown,
    CircleExclamationPoint,
    CirclePause,
    CircleQuestionMark,
    Cpu,
    Download,
    Droplets,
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
    Sparkles,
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
    lineCount,
    lookupTermWithAi,
    openLedger,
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
    validateTermSelection
  } from '#lib/store.svelte';
  import Contexto from './Contexto.svelte';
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
    if (newAssumed) out.push(`${newAssumed} suposición${newAssumed === 1 ? '' : 'es'} nueva${newAssumed === 1 ? '' : 's'}`);
    if (node.esencia !== parentNode.esencia && !out.length) {
      out.push('Síntesis reformulada respecto al original');
    }
    return out;
  });
  const lines = $derived(node ? lineCount(node) : 0);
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
  let selPrompt = $state<{ text: string; sentence: string; x: number; y: number } | null>(null);
  let selResult = $state<{ term: Term; x: number; y: number } | null>(null);
  let selLoading = $state(false);

  function removeCurrentChat() {
    if (!node) return;
    const b = branchOf(node);
    if (!b) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`¿Eliminar el chat «${b.name}» y sus ${b.nodes.length} respuestas?`)
    ) {
      return;
    }
    deleteBranch(b);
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
    const x = Math.min(window.innerWidth - 110, Math.max(110, rect.left + rect.width / 2));
    const y = Math.max(56, rect.top - 8);
    const sentence = range.commonAncestorContainer.textContent?.trim() ?? '';
    selResult = null;
    selPrompt = { text, sentence, x, y };
  }

  async function consultSelection() {
    if (!selPrompt || selLoading || !node) return;
    const { text, sentence, x, y } = selPrompt;
    selLoading = true;
    try {
      const { term } = await lookupTermWithAi(text, {
        species: node.species,
        sentence
      });
      selPrompt = null;
      selResult = { term, x, y };
      window.getSelection()?.removeAllRanges();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo consultar la definición');
    } finally {
      selLoading = false;
    }
  }

  const doors = [
    {
      title: 'Elegir una planta',
      text: 'Dime cómo es tu espacio y qué buscas.',
      goal: 'elegir' as const,
      prompt: 'Quiero elegir una planta para interior. Tengo poca luz y riego poco.'
    },
    {
      title: 'Identificar una planta',
      text: 'Describe sus hojas, porte y luz para descartar confusiones.',
      goal: 'identificar' as const,
      prompt: 'Quiero identificar mi planta observando sus hojas y porte.'
    },
    {
      title: 'Resolver un problema',
      text: 'Hojas, manchas, riego, plagas…',
      goal: 'diagnosticar' as const,
      prompt: 'Mi planta tiene hojas amarillas y el sustrato está húmedo.'
    },
    {
      title: 'No sé qué pedir',
      text: 'Te pregunto una cosa a la vez.',
      goal: 'diagnosticar' as const,
      prompt: 'No sé qué le pasa a mi planta. Ayúdame a averiguarlo.'
    }
  ];

  const doorIcons = [Flower2, Stethoscope, ScanLine, CircleQuestionMark];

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

  function startWith(door: (typeof doors)[number]) {
    app.composer = door.prompt;
    app.brief = { goal: door.goal };
    app.activeNodeId = '';
    app.forkFromId = '';
    app.branchTarget = 'new';
    app.newBranchName = '';
    app.leftOpen = false;
    app.rightOpen = false;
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
      `Fecha: ${node.date}`,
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

  function onWindowClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    if (!target.closest('.term-wrap')) openTerm = null;
  }
</script>

<svelte:window onclick={onWindowClick} />

{#if !node}
  <section class="empty">
    <div class="empty-badge" aria-hidden="true"><Sprout size={34} /></div>
    <p class="eyebrow"><Leaf size={12} /> Herbario · asistente botánico</p>
    <h1>¿Qué quieres entender hoy?</h1>
    <p class="empty-lead">
      No necesitas saber botánica ni escribir un prompt perfecto. Cuéntame lo que ves y te pregunto lo que falte.
    </p>
    <div class="doors">
      {#each doors as door, i (door.title)}
        {@const DoorIcon = doorIcons[i]}
        <button class="door" onclick={() => startWith(door)}>
          <span class="door-icon" aria-hidden="true"><DoorIcon size={20} /></span>
          <strong>{door.title}</strong>
          <span>{door.text}</span>
          <span class="door-arrow" aria-hidden="true"><ArrowUpRight size={17} /></span>
        </button>
      {/each}
    </div>
    <p class="empty-note"><Info size={13} /> Puedes detener la respuesta en cualquier momento: lo que ya salió queda como borrador.</p>
  </section>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <article
    class="lamina"
    bind:this={laminaEl}
    onmouseup={handleSelectionEnd}
    ontouchend={handleSelectionEnd}
  >
    <header class="lamina-head">
      <div class="titles">
        <p class="eyebrow"><Flower2 size={12} /> {node.species} · {node.date}</p>
        <h1>{node.title}</h1>
        <p class="meta">
          <span><Cpu size={11} /> {node.model}</span>
          <span><CalendarDays size={11} /> {node.generatedAt}</span>
          <span class="status {node.status}">{statusLabels[node.status]}</span>
          {#if node.changeNote}
            <span>{node.changeNote}</span>
          {/if}
          {#if parentNode}
            <button class="link" onclick={() => openNode(parentNode.id)}>Desde: {parentNode.title}</button>
          {/if}
          {#if lines > 1}
            <span class="lines" title={`${lines} continuaciones desde esta respuesta`}>{lines} líneas</span>
          {/if}
        </p>
      </div>
      <div class="head-actions">
        <button
          class="icon-btn"
          aria-label={node.pinned ? 'Quitar de fijadas' : 'Fijar respuesta'}
          title={node.pinned ? 'Quitar de fijadas' : 'Fijar'}
          onclick={() => togglePin(node)}
        >{#if node.pinned}<PinOff size={18} />{:else}<Pin size={18} />{/if}</button>
        <button class="icon-btn" aria-label="Generar otra versión" title="Otra versión" onclick={() => regenerate(node)}><RefreshCw size={18} /></button>
        <button class="icon-btn" aria-label="Exportar respuesta" title="Exportar" onclick={download}><Download size={18} /></button>
        <button
          class="icon-btn"
          aria-label="Eliminar chat"
          title="Eliminar chat"
          onclick={removeCurrentChat}
        >
          <Trash2 size={18} />
        </button>
      </div>
    </header>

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
        <button class="btn stop" onclick={stopGeneration}><Square size={12} /> Detener</button>
      </div>
    {:else if node.status === 'borrador'}
      <div class="banner">
        <CirclePause size={17} />
        <div><strong>Detenido.</strong> Lo que ya se generó queda como borrador.</div>
        <div class="banner-actions">
          <button class="btn tiny primary" onclick={() => resume(node)}>Reanudar</button>
          <button class="btn tiny ghost" onclick={() => discardDraft(node)}>Descartar</button>
        </div>
      </div>
    {:else if node.status === 'desactualizada'}
      <div class="banner stale">
        <CircleExclamationPoint size={17} />
        <div>
          <strong>El contexto cambió:</strong>
          {node.staleReason ?? 'esta respuesta puede estar desactualizada.'}
        </div>
        <button class="btn tiny primary" onclick={() => recalc(node)}>Recalcular</button>
      </div>
    {/if}

    {#if node.prompt}
      <section class="ask" aria-label="Tu mensaje">
        <span class="ask-icon" aria-hidden="true"><UserRound size={15} /></span>
        <div>
          <span class="ask-label">Tu mensaje</span>
          <p class="ask-text">{node.prompt}</p>
          {#if node.image}
            <img class="ask-image" src={node.image} alt="Foto de la planta enviada" />
          {/if}
        </div>
      </section>
    {/if}

    {#if node.esencia}
      <section class="essence" aria-label="Respuesta">
        <p class="eyebrow"><Sparkles size={12} /> Respuesta</p>
        <p class="essence-text">
          {#each segments(node) as part}
            {#if part.term}
              <span class="term-wrap">
                <button
                  class="term"
                  class:replaced={Boolean(node.replaced[part.term.word])}
                  title={node.replaced[part.term.word] ? `Término original: ${part.term.word}` : part.term.def}
                  onclick={() => (openTerm = openTerm?.word === part.term?.word ? null : part.term!)}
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

    <SupuestosCriticos />

    {#if done >= 3 && node.candidates?.length}
      <section class="candidates" aria-label="Plantas candidatas">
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
        <p class="safety-note" role="note">
          Orientación botánica general: si convives con mascotas que muerden hojas, confirma la toxicidad exacta con un veterinario.
        </p>
      {/if}
    {/if}

    {#if done >= 1 && node.actions.length}
      <section class="actions" aria-label="Acciones">
        <h2>Qué hacer</h2>
        <ol>
          {#each node.actions as action, i (action)}
            <li><span class="num">{i + 1}</span>{action}</li>
          {/each}
        </ol>
      </section>
    {/if}

    {#if done >= 2 && node.params.length}
      <section class="params-block" aria-labelledby="params-title">
        <h2 id="params-title">Datos de cuidado</h2>
        <div class="params">
          {#each node.params as p (p.label)}
            {@const ParamIcon = paramIcon(p.label)}
            <div class="param"><span class="k"><ParamIcon size={12} /> {p.label}</span><strong class="v">{p.value}</strong></div>
          {/each}
        </div>
      </section>
    {/if}

    {#if done >= 3 && node.sections.length}
      <section class="sections">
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

    <Contexto {node} />

    <footer class="provenance">
      <Cpu size={13} />
      <span>{node.model}</span>
      <div class="prov-actions">
        <button class="link" onclick={() => openLedger('lamina')}><MessagesSquare size={13} /> Ver en Memoria</button>
        <button class="link" onclick={() => reformulate(node)}><RefreshCw size={13} /> Reformular</button>
        {#if Object.keys(node.replaced).length}
          <button class="link" onclick={() => restoreTerms(node)}><Undo2 size={13} /> Restaurar términos</button>
        {/if}
      </div>
    </footer>
  </article>

  {#if selPrompt}
    {@const known = findGlossaryTerm(selPrompt.text)}
    <div class="sel-float" style={`left:${selPrompt.x}px;top:${selPrompt.y}px;`}>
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
    <div class="sel-popover" style={`left:${selResult.x}px;top:${selResult.y}px;`} role="dialog" aria-label="Definición del término">
      <div class="sel-pop-head">
        <strong>{selResult.term.word}</strong>
        <button type="button" class="icon-btn mini" aria-label="Cerrar" onclick={() => (selResult = null)}>
          <X size={12} />
        </button>
      </div>
      <span class="sel-plain">Llano: {selResult.term.plain}</span>
      <p class="sel-def">{selResult.term.def}</p>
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
    z-index: 55;
    transform: translate(-50%, -100%);
    filter: drop-shadow(0 6px 14px color-mix(in srgb, var(--ink) 20%, transparent));
  }
  .sel-popover {
    position: fixed;
    z-index: 55;
    transform: translate(-50%, -100%);
    width: min(300px, calc(100vw - 24px));
    padding: 10px 12px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: var(--panel);
    box-shadow: var(--shadow-lg);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .sel-pop-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .sel-plain {
    align-self: flex-start;
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--moss-soft);
    color: var(--moss);
  }
  .sel-def {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--muted);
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
</style>
