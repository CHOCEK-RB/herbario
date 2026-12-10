<script lang="ts">
  import {
    ChevronDown,
    Clock3,
    GitBranch,
    Image,
    Leaf,
    MessagesSquare,
    Pin,
    Plus,
    ScrollText,
    Search,
    Trash2,
    X
  } from '@lucide/svelte';
  import type { KnowledgeNode } from '#lib/types';
  import { formatDate } from '#lib/format';
  import {
    activeNode,
    allNodes,
    app,
    deleteBranch,
    newConsultation,
    openLedger,
    openMap,
    openNode,
    switchSession,
    togglePin
  } from '#lib/store.svelte';

  let query = $state('');
  let tab = $state<'recientes' | 'plantas' | 'fijadas'>('recientes');
  let shown = $state(30);

  const nodes = $derived(allNodes());
  const current = $derived(activeNode());
  const sorted = $derived(
    [...nodes]
      .filter((n) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return `${n.title} ${n.species} ${n.prompt} ${n.esencia}`.toLowerCase().includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  );
  const pinned = $derived(sorted.filter((n) => n.pinned));
  const recent = $derived(sorted.slice(0, shown));
  let expandedGroups = $state<Record<string, boolean>>({});
  let collapsedGroups = $state<Record<string, boolean>>({});
  let confirmingBranchId = $state('');
  const groups = $derived(
    app.session.branches
      .map((b) => {
        const items = sorted.filter((n) => n.branchId === b.id);
        return { branch: b, total: items.length, items: items.slice(0, expandedGroups[b.id] ? items.length : 8) };
      })
      .filter((g) => g.total)
  );

  function pick(id: string) {
    openNode(id);
    app.leftOpen = false;
  }

  function shortSpecies(species: string): string {
    const clean = (species || 'Sin definir').split('(')[0].trim();
    return clean || 'Sin definir';
  }

  function taskBadge(n: KnowledgeNode): { label: string; tone: 'problema' | 'elegir' | 'cuidar' } | null {
    const goal = n.brief?.goal;
    if (goal === 'diagnosticar') return { label: 'Problema', tone: 'problema' };
    if (goal === 'elegir' || n.candidates?.length) return { label: 'Elegir', tone: 'elegir' };
    if (goal === 'cuidar') return { label: 'Cuidar', tone: 'cuidar' };
    return null;
  }

  function toggleGroup(branchId: string) {
    collapsedGroups = { ...collapsedGroups, [branchId]: !collapsedGroups[branchId] };
  }
</script>

<aside class="panel-left" class:open={app.leftOpen} aria-label="Respuestas" data-aoi="herbario">
  <div class="panel-head">
    <div>
      <p class="eyebrow">Tu jardín</p>
      <h2>Respuestas</h2>
    </div>
    <div class="panel-head-actions">
      <button class="btn tiny primary" onclick={newConsultation} title="Nueva consulta"><Plus size={13} /> Nueva</button>
      <button class="icon-btn only-mobile" aria-label="Cerrar respuestas" onclick={() => (app.leftOpen = false)}><X size={18} /></button>
    </div>
  </div>

  <label class="mem-search">
    <span class="sr-only">Buscar en respuestas</span>
    <Search size={15} aria-hidden="true" />
    <input bind:value={query} placeholder="Buscar planta, tema o nota" />
  </label>

  <div class="mem-tabs" role="group" aria-label="Ordenar respuestas">
    <button aria-pressed={tab === 'recientes'} class:active={tab === 'recientes'} onclick={() => (tab = 'recientes')}><Clock3 size={12} /> Recientes</button>
    <button aria-pressed={tab === 'plantas'} class:active={tab === 'plantas'} onclick={() => (tab = 'plantas')}><Leaf size={12} /> Por planta</button>
    <button aria-pressed={tab === 'fijadas'} class:active={tab === 'fijadas'} onclick={() => (tab = 'fijadas')}><Pin size={12} /> Fijadas</button>
  </div>

  <div class="memory-list">
    {#if tab === 'recientes'}
      {#each recent as n (n.id)}
        {@const badge = taskBadge(n)}
        <div class="mem-item" class:active={current?.id === n.id}>
          <button
            class="mem-row"
            class:active={current?.id === n.id}
            aria-current={current?.id === n.id ? 'page' : undefined}
            onclick={() => pick(n.id)}
          >
            <span class="mem-title">{n.title || 'Generando…'}</span>
            <span class="mem-meta">
              {#if badge}<span class="task-pill {badge.tone}">{badge.label}</span>{/if}
              {#if n.image}<span class="photo-pill" title="Con fotografía"><Image size={11} /></span>{/if}
              <span class="meta-species">{shortSpecies(n.species)}</span>
              <span class="meta-sep">·</span>
              <span class="meta-date">{formatDate(n.date)}</span>
            </span>
          </button>
          <button
            type="button"
            class="row-pin"
            class:pinned={n.pinned}
            aria-label={n.pinned ? 'Quitar de fijadas' : 'Fijar respuesta'}
            title={n.pinned ? 'Quitar de fijadas' : 'Fijar'}
            onclick={() => togglePin(n)}
          >
            <Pin size={12} />
          </button>
        </div>
      {:else}
        <p class="panel-note">No hay respuestas que coincidan.</p>
      {/each}
      {#if sorted.length > shown}
        <button class="more-mem" onclick={() => (shown += 30)}>Mostrar 30 más · quedan {sorted.length - shown}</button>
      {/if}
    {:else if tab === 'plantas'}
      {#each groups as group (group.branch.id)}
        {@const isCollapsed = Boolean(collapsedGroups[group.branch.id])}
        <section class="mem-group" class:collapsed={isCollapsed}>
          <h3>
            <button
              type="button"
              class="group-toggle"
              aria-expanded={!isCollapsed}
              onclick={() => toggleGroup(group.branch.id)}
            >
              <ChevronDown class="group-chev" size={13} />
              <span class="group-name">{group.branch.name}</span>
              <span class="group-count">{group.total}</span>
            </button>
            <span class="group-actions">
              {#if confirmingBranchId === group.branch.id}
                <button
                  type="button"
                  class="group-del confirm"
                  onclick={() => { confirmingBranchId = ''; deleteBranch(group.branch); }}
                >Eliminar</button>
                <button
                  type="button"
                  class="group-del"
                  onclick={() => (confirmingBranchId = '')}
                >No</button>
              {:else}
                <button
                  type="button"
                  class="group-del"
                  aria-label={`Eliminar chat ${group.branch.name}`}
                  title="Eliminar chat"
                  onclick={() => (confirmingBranchId = group.branch.id)}
                >
                  <Trash2 size={12} />
                </button>
              {/if}
            </span>
          </h3>
          {#if !isCollapsed}
            <div class="group-items">
              {#each group.items as n (n.id)}
                {@const badge = taskBadge(n)}
                <button
                  class="mem-row compact"
                  class:active={current?.id === n.id}
                  aria-current={current?.id === n.id ? 'page' : undefined}
                  onclick={() => pick(n.id)}
                >
                  <span class="mem-title">{n.title || 'Generando…'}</span>
                  <span class="mem-meta">
                    {#if badge}<span class="task-pill {badge.tone}">{badge.label}</span>{/if}
                    {#if n.image}<span class="photo-pill" title="Con fotografía"><Image size={11} /></span>{/if}
                    <span class="meta-date">{formatDate(n.date)}</span>
                  </span>
                </button>
              {/each}
              {#if group.total > group.items.length}
                <button class="more-mem" onclick={() => (expandedGroups[group.branch.id] = true)}>
                  Mostrar {group.total - group.items.length} más
                </button>
              {/if}
            </div>
          {/if}
        </section>
      {:else}
        <p class="panel-note">Aún no hay plantas agrupadas.</p>
      {/each}
    {:else}
      {#each pinned as n (n.id)}
        {@const badge = taskBadge(n)}
        <div class="mem-item" class:active={current?.id === n.id}>
          <button
            class="mem-row"
            class:active={current?.id === n.id}
            aria-current={current?.id === n.id ? 'page' : undefined}
            onclick={() => pick(n.id)}
          >
            <span class="mem-title">{n.title || 'Generando…'}</span>
            <span class="mem-meta">
              {#if badge}<span class="task-pill {badge.tone}">{badge.label}</span>{/if}
              {#if n.image}<span class="photo-pill" title="Con fotografía"><Image size={11} /></span>{/if}
              <span class="meta-species">{shortSpecies(n.species)}</span>
              <span class="meta-sep">·</span>
              <span class="meta-date">{formatDate(n.date)}</span>
            </span>
          </button>
          <button
            type="button"
            class="row-pin pinned"
            aria-label="Quitar de fijadas"
            title="Quitar de fijadas"
            onclick={() => togglePin(n)}
          >
            <Pin size={12} />
          </button>
        </div>
      {:else}
        <p class="panel-note">No has fijado respuestas todavía.</p>
      {/each}
    {/if}
  </div>

  <footer class="mem-foot">
    <span><MessagesSquare size={13} /> {nodes.length} {nodes.length === 1 ? 'respuesta' : 'respuestas'}</span>
    <div class="only-mobile">
      <button class="link" onclick={() => { app.leftOpen = false; openMap(); }}><GitBranch size={13} /> Mapa</button>
      <button class="link" onclick={() => { app.leftOpen = false; openLedger('heredado'); }}><ScrollText size={13} /> Datos</button>
    </div>
    {#if app.sessions.length > 1}
      <label class="session-select">
        <span class="sr-only">Jardín</span>
        <select aria-label="Jardín" value={app.sessionId} onchange={(e: Event) => switchSession((e.currentTarget as HTMLSelectElement).value)}>
          {#each app.sessions as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
        </select>
      </label>
    {/if}
  </footer>
</aside>

<style>
  .panel-head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .mem-item {
    position: relative;
  }
  .mem-item + .mem-item {
    margin-top: 6px;
  }
  .mem-item .mem-row {
    padding-right: 32px;
  }
  .row-pin {
    position: absolute;
    top: 8px;
    right: 6px;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    opacity: 0;
    cursor: pointer;
    transition: opacity 140ms var(--ease), color 140ms var(--ease), background 140ms var(--ease);
  }
  .mem-item:hover .row-pin,
  .mem-item:focus-within .row-pin,
  .row-pin.pinned {
    opacity: 1;
  }
  .row-pin:hover {
    background: var(--ochre-soft);
    color: var(--ochre-dark);
  }
  .row-pin.pinned {
    color: var(--ochre);
  }
  .task-pill {
    display: inline-flex;
    align-items: center;
    padding: 1px 6px;
    border-radius: 99px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1.35;
    flex: none;
  }
  .task-pill.problema {
    background: var(--ochre-soft);
    color: var(--ochre-dark);
  }
  .task-pill.elegir {
    background: var(--teal-soft);
    color: var(--teal);
  }
  .task-pill.cuidar {
    background: var(--olive-soft);
    color: var(--olive-dark);
  }
  .photo-pill {
    display: inline-flex;
    align-items: center;
    color: var(--teal);
    flex: none;
  }
  .meta-species {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta-sep,
  .meta-date {
    flex: none;
    white-space: nowrap;
  }
  .group-toggle {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    flex: 1;
    border: 0;
    padding: 2px 4px 2px 0;
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: left;
    cursor: pointer;
  }
  .group-toggle:hover {
    color: var(--ink);
  }
  .group-toggle :global(.group-chev) {
    flex: none;
    transition: transform 150ms var(--ease);
  }
  .mem-group.collapsed .group-toggle :global(.group-chev) {
    transform: rotate(-90deg);
  }
  .group-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .group-count {
    flex: none;
    padding: 0 6px;
    border-radius: 99px;
    background: var(--panel-2);
    border: 1px solid var(--line);
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
  }
  .group-items {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .group-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex: none;
  }
  .group-del {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 2px 5px;
    border-radius: 5px;
    font-size: 11px;
    cursor: pointer;
  }
  .group-del:hover {
    color: var(--terracotta);
    background: var(--terracotta-soft);
  }
  .group-del.confirm {
    color: var(--terracotta);
    background: var(--terracotta-soft);
    font-weight: 600;
  }
</style>
