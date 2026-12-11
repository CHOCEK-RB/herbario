<script lang="ts">
  import type { Card, KnowledgeNode } from '#lib/types';
  import {
    activeNode,
    allNodesEverywhere,
    app,
    editCard,
    openNode,
    removeCard,
    unconfirmed
  } from '#lib/store.svelte';
  import { focusTrap } from '#lib/focus';
  import { formatDate } from '#lib/format';
  import Carta from './Carta.svelte';
  import { ArrowUpRight, Check, Pencil, ScrollText, Trash2, X } from '@lucide/svelte';

  let archiveQuery = $state('');
  let editingId = $state('');
  let editDraft = $state('');

  const node = $derived(activeNode());

  function shortSpecies(species: string): string {
    const clean = (species || '').split('(')[0].trim();
    return clean && clean !== 'Sin definir' && clean !== 'Selección' ? clean : 'Otras consultas';
  }

  function cleanFactsOf(target: KnowledgeNode | undefined): Card[] {
    if (!target) return [];
    const raw = target.cards.filter(
      (c) => c.state !== 'ignorado' && (c.source === 'usuario' || c.state === 'confirmado' || c.type === 'preferencia')
    );
    const hasGenerated = raw.some((c) => c.phase === 'generacion');
    const seen = new Set<string>();
    const out: Card[] = [];
    for (const c of raw) {
      if (hasGenerated && c.phase === 'entrada' && c.text.includes('?:')) continue;
      const key = c.text.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
    }
    return out;
  }

  const assumptions = $derived(
    node?.cards.filter((c) => c.type === 'supuesto' && c.source !== 'usuario' && c.state !== 'ignorado') ?? []
  );

  const userCards = $derived(cleanFactsOf(node));

  interface FactEntry {
    card: Card;
    nodeId: string;
    nodeTitle: string;
  }

  interface PlantFactGroup {
    label: string;
    isGlobal: boolean;
    entries: FactEntry[];
  }

  const allPlantGroups = $derived.by<PlantFactGroup[]>(() => {
    const q = archiveQuery.trim().toLowerCase();
    const globalEntries: FactEntry[] = [];
    const globalSeen = new Set<string>();
    const byPlant = new Map<string, { seen: Set<string>; entries: FactEntry[] }>();

    for (const n of allNodesEverywhere()) {
      const groupName = shortSpecies(n.species);
      for (const c of cleanFactsOf(n)) {
        if (q && !`${c.text} ${groupName} ${n.title}`.toLowerCase().includes(q)) continue;
        const key = c.text.trim().toLowerCase();
        if (c.scope === 'global') {
          if (globalSeen.has(key)) continue;
          globalSeen.add(key);
          globalEntries.push({ card: c, nodeId: n.id, nodeTitle: n.title });
          continue;
        }
        let bucket = byPlant.get(groupName);
        if (!bucket) {
          bucket = { seen: new Set(), entries: [] };
          byPlant.set(groupName, bucket);
        }
        if (bucket.seen.has(key)) continue;
        bucket.seen.add(key);
        bucket.entries.push({ card: c, nodeId: n.id, nodeTitle: n.title });
      }
    }

    const out: PlantFactGroup[] = [];
    if (globalEntries.length) {
      out.push({ label: 'Tu casa (aplica a todas)', isGlobal: true, entries: globalEntries });
    }
    const plantNames = [...byPlant.keys()].sort((a, b) => {
      if (a === 'Otras consultas') return 1;
      if (b === 'Otras consultas') return -1;
      return a.localeCompare(b, 'es');
    });
    for (const name of plantNames) {
      const bucket = byPlant.get(name)!;
      if (bucket.entries.length) {
        out.push({ label: name, isGlobal: false, entries: bucket.entries });
      }
    }
    return out;
  });

  const totalAllFacts = $derived(allPlantGroups.reduce((sum, g) => sum + g.entries.length, 0));

  const tabs = [
    { id: 'lamina' as const, label: 'De esta respuesta' },
    { id: 'heredado' as const, label: 'De todas tus plantas' }
  ];

  function setTab(tab: 'lamina' | 'heredado') {
    editingId = '';
    app.ledgerTab = tab;
    app.ledgerLimit = 30;
  }

  function close() {
    editingId = '';
    app.ledgerOpen = false;
  }

  function go(id: string) {
    openNode(id);
    close();
  }

  function startEdit(c: Card) {
    editingId = c.id;
    editDraft = c.text;
  }

  function saveEdit(c: Card) {
    editCard(c, editDraft);
    editingId = '';
  }
</script>

{#if app.ledgerOpen}
  <div class="overlay">
    <button class="scrim" aria-label="Cerrar Datos guardados" onclick={close}></button>
    <div
      class="modal ledger"
      role="dialog"
      aria-modal="true"
      aria-label="Datos guardados"
      tabindex="-1"
      use:focusTrap
    >
      <header class="ledger-head">
        <span class="modal-icon"><ScrollText size={17} /></span>
        <div>
          <h2>Datos guardados</h2>
          <p>Qué sabe la app sobre tus plantas y qué necesita tu confirmación</p>
        </div>
        <button class="icon-btn" aria-label="Cerrar Datos guardados" onclick={close}><X size={18} /></button>
      </header>

      <div class="facets">
        {#each tabs as t (t.id)}
          <button
            class="facet"
            class:on={app.ledgerTab === t.id}
            onclick={() => setTab(t.id)}
          >
            {t.label}
            {#if t.id === 'heredado' && totalAllFacts > 0}
              <span class="facet-count">{totalAllFacts}</span>
            {/if}
          </button>
        {/each}
      </div>

      {#if app.ledgerTab === 'lamina'}
        {#if !node}
          <div class="results-empty">Abre una respuesta para ver sus datos guardados.</div>
        {:else}
          <div class="ledger-body">
            <section class="voice assumed">
              <h3>Por confirmar</h3>
              {#if assumptions.length === 0}
                <p class="voice-meta">No hay suposiciones pendientes en esta respuesta.</p>
              {:else}
                <p class="voice-meta">
                  {unconfirmed(node).length === 0
                    ? 'Todo confirmado'
                    : `${unconfirmed(node).length} por confirmar · ${assumptions.length} en total`}
                </p>
                <div class="ledger-cards">
                  {#each assumptions as c (c.id)}
                    <Carta card={c} />
                  {/each}
                </div>
              {/if}
            </section>

            <section class="voice user">
              <h3>Tus datos en esta respuesta</h3>
              {#if userCards.length === 0}
                <p class="voice-meta">No hay datos sueltos guardados aparte de tu mensaje.</p>
              {:else}
                <ul class="clean-facts">
                  {#each userCards as c (c.id)}
                    <li class="clean-fact">
                      {#if editingId === c.id}
                        <input
                          class="clean-edit-input"
                          bind:value={editDraft}
                          aria-label="Editar dato"
                          onkeydown={(e: KeyboardEvent) => {
                            if (e.key === 'Enter') saveEdit(c);
                            if (e.key === 'Escape') editingId = '';
                          }}
                        />
                        <div class="clean-fact-actions">
                          <button type="button" class="btn tiny primary" onclick={() => saveEdit(c)}><Check size={12} /> Guardar</button>
                          <button type="button" class="btn tiny ghost" onclick={() => (editingId = '')}>Cancelar</button>
                        </div>
                      {:else}
                        <span class="clean-fact-text">{c.text}</span>
                        <div class="clean-fact-actions">
                          <button type="button" class="icon-btn mini" aria-label="Editar dato" title="Editar" onclick={() => startEdit(c)}>
                            <Pencil size={13} />
                          </button>
                          <button type="button" class="icon-btn mini" aria-label="Quitar dato" title="Quitar" onclick={() => removeCard(c)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      {/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </section>

            <section class="voice ai">
              <h3>Resumen guardado</h3>
              <p>{node.esencia}</p>
              <p class="voice-meta">
                {formatDate(node.generatedAt)} ·
                {node.actions.length} {node.actions.length === 1 ? 'paso' : 'pasos'}
              </p>
              <div class="voice-actions">
                <button class="btn tiny" onclick={() => go(node.id)}>
                  Volver a la respuesta
                  <ArrowUpRight size={13} />
                </button>
              </div>
            </section>
          </div>
        {/if}
      {:else}
        <div class="ledger-filters">
          <input
            class="modal-input"
            placeholder="Buscar por planta o dato…"
            aria-label="Buscar datos de todas tus plantas"
            bind:value={archiveQuery}
          />
        </div>

        <div class="ledger-body">
          {#if allPlantGroups.length === 0}
            <div class="results-empty">
              <p>{archiveQuery.trim() ? 'No hay datos que coincidan con tu búsqueda.' : 'Aún no hay datos guardados de tus plantas.'}</p>
              {#if archiveQuery.trim()}
                <button class="btn tiny" onclick={() => (archiveQuery = '')}>Limpiar búsqueda</button>
              {/if}
            </div>
          {:else}
            {#each allPlantGroups as group (group.label)}
              <section class="plant-group" class:is-global={group.isGlobal}>
                <header class="plant-group-head">
                  <h3>{group.label}</h3>
                  <span class="plant-group-count">{group.entries.length}</span>
                </header>
                <ul class="clean-facts">
                  {#each group.entries as entry (entry.card.id)}
                    <li class="clean-fact">
                      {#if editingId === entry.card.id}
                        <input
                          class="clean-edit-input"
                          bind:value={editDraft}
                          aria-label="Editar dato"
                          onkeydown={(e: KeyboardEvent) => {
                            if (e.key === 'Enter') saveEdit(entry.card);
                            if (e.key === 'Escape') editingId = '';
                          }}
                        />
                        <div class="clean-fact-actions">
                          <button type="button" class="btn tiny primary" onclick={() => saveEdit(entry.card)}><Check size={12} /> Guardar</button>
                          <button type="button" class="btn tiny ghost" onclick={() => (editingId = '')}>Cancelar</button>
                        </div>
                      {:else}
                        <span class="clean-fact-text">{entry.card.text}</span>
                        <div class="clean-fact-actions">
                          <button
                            type="button"
                            class="icon-btn mini"
                            aria-label={`Abrir respuesta: ${entry.nodeTitle}`}
                            title={`Ir a «${entry.nodeTitle}»`}
                            onclick={() => go(entry.nodeId)}
                          >
                            <ArrowUpRight size={13} />
                          </button>
                          <button type="button" class="icon-btn mini" aria-label="Editar dato" title="Editar" onclick={() => startEdit(entry.card)}>
                            <Pencil size={13} />
                          </button>
                          <button type="button" class="icon-btn mini" aria-label="Quitar dato" title="Quitar" onclick={() => removeCard(entry.card)}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      {/if}
                    </li>
                  {/each}
                </ul>
              </section>
            {/each}
          {/if}
        </div>
      {/if}

      <footer class="ledger-foot">
        <span>Si corriges un dato, te avisaremos para actualizar la respuesta.</span>
      </footer>
    </div>
  </div>
{/if}

<style>
  .clean-facts {
    list-style: none;
    margin: 8px 0 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .clean-fact {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 11px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    font-size: 13px;
    line-height: 1.4;
    color: var(--ink);
  }
  .clean-fact-text {
    min-width: 0;
    flex: 1;
  }
  .clean-fact-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }
  .clean-edit-input {
    flex: 1;
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--line-strong);
    border-radius: 6px;
    background: var(--panel-bright);
    font-size: 13px;
  }
  .plant-group {
    padding: 12px 13px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel-2);
  }
  .plant-group.is-global {
    border-left: 3px solid var(--teal);
    background: color-mix(in srgb, var(--teal-soft) 55%, var(--panel));
  }
  .plant-group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .plant-group-head h3 {
    font-family: var(--sans);
    font-size: 13px;
    font-weight: 700;
    color: var(--ink);
  }
  .plant-group-count {
    padding: 1px 7px;
    border-radius: 99px;
    border: 1px solid var(--line);
    background: var(--panel);
    font-family: var(--mono);
    font-size: 11px;
    color: var(--muted);
  }
</style>
