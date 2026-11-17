<script lang="ts">
  import { Clock3, GitBranch, Leaf, MessagesSquare, Pin, Plus, ScrollText, Search, Trash2 } from '@lucide/svelte';
  import type { Branch, KnowledgeNode } from '#lib/types';
  import {
    activeNode,
    allNodes,
    app,
    deleteBranch,
    lineCount,
    newConsultation,
    openLedger,
    openMap,
    openNode,
    switchSession
  } from '#lib/store.svelte';

  let query = $state('');
  let tab = $state<'recientes' | 'plantas' | 'fijadas'>('recientes');
  let shown = $state(30);

  const nodes = $derived(allNodes());
  const current = $derived(activeNode());
  const pending = (n: KnowledgeNode) =>
    n.cards.filter((c) => c.type === 'supuesto' && c.state === 'sin_confirmar').length;
  const totalPending = $derived(nodes.reduce((sum, n) => sum + pending(n), 0));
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

  function askDeleteBranch(branch: Branch) {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(`¿Eliminar el chat «${branch.name}» y sus ${branch.nodes.length} respuestas?`)
    ) {
      return;
    }
    deleteBranch(branch);
  }
  const groups = $derived(
    app.session.branches
      .map((b) => {
        const items = sorted.filter((n) => n.branchId === b.id);
        return { branch: b, total: items.length, items: items.slice(0, expandedGroups[b.id] ? items.length : 8) };
      })
      .filter((g) => g.total)
  );

  function shortDate(date: string) {
    return date.slice(5).replace('-', '/');
  }

  function pick(id: string) {
    openNode(id);
    app.leftOpen = false;
  }

  function snippet(n: KnowledgeNode) {
    return n.esencia.length > 96 ? `${n.esencia.slice(0, 96)}…` : n.esencia;
  }
</script>

<aside class="panel-left" class:open={app.leftOpen} aria-label="Respuestas">
  <div class="panel-head">
    <div>
      <p class="eyebrow">Tu jardín</p>
      <h2>Respuestas</h2>
    </div>
    <button class="btn tiny primary" onclick={newConsultation} title="Nueva consulta (N)"><Plus size={13} /> Nueva <kbd>N</kbd></button>
  </div>

  <label class="mem-search">
    <span class="sr-only">Buscar en respuestas</span>
    <Search size={15} aria-hidden="true" />
    <input bind:value={query} placeholder="Buscar planta, tema o nota" />
  </label>

  <div class="mem-tabs" role="tablist" aria-label="Ordenar respuestas">
    <button role="tab" aria-selected={tab === 'recientes'} class:active={tab === 'recientes'} onclick={() => (tab = 'recientes')}><Clock3 size={12} /> Recientes</button>
    <button role="tab" aria-selected={tab === 'plantas'} class:active={tab === 'plantas'} onclick={() => (tab = 'plantas')}><Leaf size={12} /> Por planta</button>
    <button role="tab" aria-selected={tab === 'fijadas'} class:active={tab === 'fijadas'} onclick={() => (tab = 'fijadas')}><Pin size={12} /> Fijadas</button>
  </div>

  <div class="memory-list">
    {#if tab === 'recientes'}
      {#each recent as n (n.id)}
        <button class="mem-row" class:active={current?.id === n.id} aria-current={current?.id === n.id ? 'page' : undefined} onclick={() => pick(n.id)}>
          <span class="mem-title">{#if n.pinned}<Pin size={11} class="pin-inline" aria-label="Fijada" />{/if}{n.title}</span>
          <span class="mem-meta">
            {n.species} · {shortDate(n.date)}
            {#if pending(n)}<span class="pending">{pending(n)} por confirmar</span>{:else if n.status === 'lista'}<span class="lines">Revisada</span>{/if}
            {#if lineCount(n) > 1}<span class="lines">{lineCount(n)} líneas</span>{/if}
          </span>
          <span class="mem-snippet">{snippet(n)}</span>
        </button>
      {:else}
        <p class="panel-note">No hay respuestas que coincidan.</p>
      {/each}
      {#if sorted.length > shown}
        <button class="more-mem" onclick={() => (shown += 30)}>Mostrar 30 más · quedan {sorted.length - shown}</button>
      {/if}
    {:else if tab === 'plantas'}
      {#each groups as group (group.branch.id)}
        <section class="mem-group">
          <h3>
            <span class="group-name">{group.branch.name}</span>
            <span class="group-actions">
              <span>{group.total}</span>
              <button
                type="button"
                class="group-del"
                aria-label={`Eliminar chat ${group.branch.name}`}
                title="Eliminar chat"
                onclick={() => askDeleteBranch(group.branch)}
              >
                <Trash2 size={12} />
              </button>
            </span>
          </h3>
          {#each group.items as n (n.id)}
            <button class="mem-row compact" class:active={current?.id === n.id} aria-current={current?.id === n.id ? 'page' : undefined} onclick={() => pick(n.id)}>
              <span class="mem-title">{n.title}</span>
              <span class="mem-meta">
                {shortDate(n.date)}
                {#if pending(n)}<span class="pending">{pending(n)} por confirmar</span>{:else if n.status === 'lista'}<span class="lines">Revisada</span>{/if}
                {#if lineCount(n) > 1}<span class="lines">{lineCount(n)} líneas</span>{/if}
              </span>
            </button>
          {/each}
          {#if group.total > group.items.length}
            <button class="more-mem" onclick={() => (expandedGroups[group.branch.id] = true)}>
              Mostrar {group.total - group.items.length} más
            </button>
          {/if}
        </section>
      {:else}
        <p class="panel-note">Aún no hay plantas agrupadas.</p>
      {/each}
    {:else}
      {#each pinned as n (n.id)}
        <button class="mem-row" class:active={current?.id === n.id} aria-current={current?.id === n.id ? 'page' : undefined} onclick={() => pick(n.id)}>
          <span class="mem-title">
            {#if n.pinned}<Pin size={11} class="pin-inline" />{/if}{n.title}
          </span>
          <span class="mem-meta">
            {n.species} · {shortDate(n.date)}
            {#if lineCount(n) > 1}<span class="lines">{lineCount(n)} líneas</span>{/if}
          </span>
          <span class="mem-snippet">{snippet(n)}</span>
        </button>
      {:else}
        <p class="panel-note">No has fijado respuestas todavía.</p>
      {/each}
    {/if}
  </div>

  <footer class="mem-foot">
    <span><MessagesSquare size={13} /> {nodes.length} respuestas · {totalPending} supuestos pendientes</span>
    <div class="only-mobile">
      <button class="link" onclick={openMap}><GitBranch size={13} /> Árbol</button>
      <button class="link" onclick={() => openLedger('heredado')}><ScrollText size={13} /> Memoria</button>
    </div>
    <label class="session-select">
      <span class="sr-only">Jardín</span>
      <select value={app.sessionId} onchange={(e: Event) => switchSession((e.currentTarget as HTMLSelectElement).value)}>
        {#each app.sessions as s (s.id)}<option value={s.id}>{s.title}</option>{/each}
      </select>
    </label>
  </footer>
</aside>

<style>
  .group-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .group-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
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
</style>
