<script lang="ts">
  import {
    BookOpen,
    ChevronDown,
    ChevronRight,
    Clock3,
    Eye,
    Image,
    Leaf,
    MessagesSquare,
    Plus,
    ScrollText,
    Search,
    Trash2,
    X
  } from '@lucide/svelte';
  import { formatDate } from '#lib/format';
  import {
    activeNode,
    allNodes,
    app,
    deleteBranch,
    newConsultation,
    openGlossary,
    openLedger,
    openMap,
    openNode,
    switchSession
  } from '#lib/store.svelte';
  import { gaze, openGazePanel } from '#lib/eye-tracking/tracker.svelte';

  let tab = $state<'recientes' | 'plantas'>('recientes');
  let shown = $state(30);

  const nodes = $derived(allNodes());
  const current = $derived(activeNode());
  const sorted = $derived([...nodes].sort((a, b) => b.date.localeCompare(a.date)));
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

  function toggleGroup(branchId: string) {
    collapsedGroups = { ...collapsedGroups, [branchId]: !collapsedGroups[branchId] };
  }
</script>

<aside class="panel-left" class:open={app.leftOpen} aria-label="Respuestas" data-aoi="herbario">
  <div class="panel-cta">
    <button class="btn primary panel-new-btn" onclick={newConsultation} title="Nueva consulta">
      <Plus size={15} /> Nueva consulta
    </button>
    <button class="icon-btn only-mobile" aria-label="Cerrar respuestas" onclick={() => (app.leftOpen = false)}><X size={18} /></button>
  </div>

  <nav class="panel-tools" aria-label="Herramientas">
    <button
      class="btn tool-item"
      onclick={() => { app.leftOpen = false; openMap(); }}
      aria-keyshortcuts="/ M"
      title="Buscar y ver el árbol de conversaciones"
    >
      <span class="tool-icon" aria-hidden="true"><Search size={15} /></span>
      <span class="tool-label">Explorar</span>
      <ChevronRight class="tool-chev" size={14} aria-hidden="true" />
    </button>
    <button
      class="btn tool-item"
      onclick={() => { app.leftOpen = false; openGlossary(); }}
      aria-keyshortcuts="G"
      title="Glosario de términos"
    >
      <span class="tool-icon" aria-hidden="true"><BookOpen size={15} /></span>
      <span class="tool-label">Glosario</span>
      <ChevronRight class="tool-chev" size={14} aria-hidden="true" />
    </button>
  </nav>

  <div class="mem-tabs" role="group" aria-label="Ordenar respuestas">
    <button aria-pressed={tab === 'recientes'} class:active={tab === 'recientes'} onclick={() => (tab = 'recientes')}><Clock3 size={13} /> Recientes</button>
    <button aria-pressed={tab === 'plantas'} class:active={tab === 'plantas'} onclick={() => (tab = 'plantas')}><Leaf size={13} /> Por planta</button>
  </div>

  <div class="memory-list">
    {#if tab === 'recientes'}
      {#each recent as n (n.id)}
        <button
          class="mem-row"
          class:active={current?.id === n.id}
          aria-current={current?.id === n.id ? 'page' : undefined}
          onclick={() => pick(n.id)}
        >
          <span class="mem-title">{n.title || 'Generando…'}</span>
          <span class="mem-meta">
            {#if n.image}<span class="photo-pill" title="Con fotografía"><Image size={12} /></span>{/if}
            <span class="meta-species">{shortSpecies(n.species)}</span>
            <span class="meta-sep">·</span>
            <span class="meta-date">{formatDate(n.date)}</span>
          </span>
        </button>
      {:else}
        <p class="panel-note">Aún no hay respuestas.</p>
      {/each}
      {#if sorted.length > shown}
        <button class="more-mem" onclick={() => (shown += 30)}>Mostrar 30 más · quedan {sorted.length - shown}</button>
      {/if}
    {:else}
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
              <ChevronDown class="group-chev" size={14} />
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
                  <Trash2 size={13} />
                </button>
              {/if}
            </span>
          </h3>
          {#if !isCollapsed}
            <div class="group-items">
              {#each group.items as n (n.id)}
                <button
                  class="mem-row compact"
                  class:active={current?.id === n.id}
                  aria-current={current?.id === n.id ? 'page' : undefined}
                  onclick={() => pick(n.id)}
                >
                  <span class="mem-title">{n.title || 'Generando…'}</span>
                  <span class="mem-meta">
                    {#if n.image}<span class="photo-pill" title="Con fotografía"><Image size={12} /></span>{/if}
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
    {/if}
  </div>

  <footer class="mem-foot">
    <div class="mem-foot-row">
      <span><MessagesSquare size={14} /> {nodes.length} {nodes.length === 1 ? 'respuesta' : 'respuestas'}</span>
      <button
        type="button"
        class="foot-gaze"
        class:gaze-recording={gaze.status === 'tracking'}
        onclick={() => { app.leftOpen = false; openGazePanel(); }}
        aria-keyshortcuts="O"
        title="Seguimiento ocular (atajo O)"
      >
        <Eye size={13} /> {gaze.status === 'tracking' ? 'Grabando' : 'Mirada'}
      </button>
    </div>
    <div class="only-mobile">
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
  .mem-foot-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .mem-foot-row > span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .foot-gaze {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 8px;
    border: 1px solid var(--line);
    border-radius: 99px;
    background: var(--panel);
    color: var(--muted);
    font-size: var(--text-xs);
    cursor: pointer;
    transition: border-color 140ms var(--ease), color 140ms var(--ease), background 140ms var(--ease);
  }
  .foot-gaze:hover {
    border-color: var(--line-strong);
    color: var(--ink);
  }
  .foot-gaze.gaze-recording {
    border-color: var(--moss);
    background: var(--moss-soft);
    color: var(--moss-dark);
    font-weight: 600;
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
    padding: 0 7px;
    border-radius: 99px;
    background: var(--panel-2);
    border: 1px solid var(--line);
    font-family: var(--mono);
    font-size: var(--text-xs);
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
    gap: 4px;
    flex: none;
    opacity: 0;
    transition: opacity 140ms var(--ease);
  }
  .mem-group h3:hover .group-actions,
  .mem-group h3:focus-within .group-actions {
    opacity: 1;
  }
  @media (hover: none) {
    .group-actions {
      opacity: 1;
    }
  }
  .group-del {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 2px 6px;
    border-radius: 5px;
    font-size: var(--text-xs);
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
