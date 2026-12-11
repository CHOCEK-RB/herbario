<script lang="ts">
  import {
    app,
    lookupTermWithAi,
    removeGlossaryTerm,
    resetGlossary
  } from '#lib/store.svelte';
  import { focusTrap } from '#lib/focus';
  import { BookOpen, LoaderCircle, RotateCcw, Search, Sparkles, Trash2, X } from '@lucide/svelte';

  let query = $state('');
  let newWord = $state('');
  let loading = $state(false);
  let errorMsg = $state('');

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return app.glossary;
    return app.glossary.filter(
      (t) =>
        t.word.toLowerCase().includes(q) ||
        t.plain.toLowerCase().includes(q) ||
        t.def.toLowerCase().includes(q)
    );
  });

  async function addFromInput(event: SubmitEvent) {
    event.preventDefault();
    const raw = newWord.trim();
    if (!raw || loading) return;
    loading = true;
    errorMsg = '';
    try {
      await lookupTermWithAi(raw);
      newWord = '';
      query = '';
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'No se pudo consultar la definición.';
    } finally {
      loading = false;
    }
  }
</script>

{#if app.glossaryOpen}
  <div class="overlay" role="dialog" aria-modal="true" aria-label="Glosario botánico" use:focusTrap>
    <button class="scrim" aria-label="Cerrar glosario" onclick={() => (app.glossaryOpen = false)}></button>
    <div class="modal glossary-modal">
      <header class="modal-head">
        <div>
          <p class="eyebrow"><BookOpen size={12} /> Glosario personal</p>
          <h2>Términos guardados ({app.glossary.length})</h2>
        </div>
        <div class="head-actions">
          <button
            type="button"
            class="btn tiny ghost"
            onclick={() => {
              if (confirm('Se borrarán los términos añadidos. ¿Restaurar el glosario inicial?')) resetGlossary();
            }}
            title="Restaurar los términos iniciales"
          >
            <RotateCcw size={13} /> Restaurar base
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="Cerrar glosario"
            onclick={() => (app.glossaryOpen = false)}
          >
            <X size={17} />
          </button>
        </div>
      </header>

      <div class="glossary-tools">
        <form class="add-form" onsubmit={addFromInput}>
          <input
            type="text"
            class="glossary-input"
            bind:value={newWord}
            placeholder="Consultar término (ej. turgencia)"
            maxlength="40"
            disabled={loading}
          />
          <button type="submit" class="btn tiny primary" disabled={loading || !newWord.trim()}>
            {#if loading}
              <LoaderCircle size={13} class="spin" /> Consultando…
            {:else}
              <Sparkles size={13} /> Consultar
            {/if}
          </button>
        </form>
        {#if errorMsg}
          <p class="glossary-err" role="alert">{errorMsg}</p>
        {/if}
        <label class="search-wrap">
          <Search size={14} />
          <input
            type="search"
            bind:value={query}
            placeholder="Filtrar en tu glosario…"
            aria-label="Filtrar términos del glosario"
          />
        </label>
      </div>

      <div class="glossary-list">
        {#if !filtered.length}
          <div class="glossary-empty">
            <p>
              {app.glossary.length
                ? 'Ningún término coincide con tu filtro.'
                : 'Tu glosario está vacío. Selecciona 1–3 palabras en cualquier lámina o consúltalas arriba.'}
            </p>
          </div>
        {:else}
          {#each filtered as term (term.word.toLowerCase())}
            <article class="glossary-item">
              <div class="item-main">
                <div class="item-title">
                  <strong>{term.word}</strong>
                  <span class="plain-pill">Llano: {term.plain}</span>
                </div>
                <p class="item-def">{term.def}</p>
              </div>
              <button
                type="button"
                class="icon-btn mini"
                aria-label={`Quitar ${term.word} del glosario`}
                title="Quitar del glosario"
                onclick={() => removeGlossaryTerm(term.word)}
              >
                <Trash2 size={14} />
              </button>
            </article>
          {/each}
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  @media (max-width: 620px) {
    .glossary-modal :global(.modal-head) {
      flex-wrap: wrap;
      gap: 8px;
    }
    .glossary-modal :global(.modal-head > div:first-child) {
      flex: 1 1 180px;
      min-width: 0;
    }
    .glossary-modal :global(.modal-head h2) {
      font-size: 18px;
    }
  }
  .glossary-tools {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--line);
    background: var(--panel-2);
  }
  .add-form {
    display: flex;
    gap: 8px;
  }
  .glossary-input {
    flex: 1;
    min-width: 0;
    padding: 7px 10px;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: var(--panel);
    color: var(--ink);
    font-size: 13px;
  }
  .glossary-err {
    margin: 0;
    font-size: 12px;
    color: var(--terracotta);
  }
  .search-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    color: var(--muted);
  }
  .search-wrap input {
    flex: 1;
    border: 0;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    outline: none;
  }
  .glossary-list {
    overflow-y: auto;
    padding: 12px 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .glossary-item {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--panel-bright);
  }
  .item-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .item-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .plain-pill {
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--moss-soft);
    color: var(--moss);
  }
  .item-def {
    margin: 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--muted);
  }
  .glossary-empty {
    padding: 24px 12px;
    text-align: center;
    color: var(--muted);
    font-size: 13px;
  }
</style>
