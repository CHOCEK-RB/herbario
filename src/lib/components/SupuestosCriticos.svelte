<script lang="ts">
  import { Check, Pencil } from '@lucide/svelte';
  import { activeNode, confirmCard, correctCard, openLedger, recalc, unconfirmed } from '#lib/store.svelte';

  const node = $derived(activeNode());
  const critical = $derived(unconfirmed(node));

  let editing = $state(false);
  let draft = $state('');

  function startEdit() {
    if (!critical.length) return;
    draft = critical[0].text;
    editing = true;
  }

  function save() {
    if (!critical.length) return false;
    const text = draft.trim();
    if (!text) return false;
    correctCard(critical[0], text);
    editing = false;
    return true;
  }

  function saveAndRecalc() {
    if (!node) return;
    if (save()) recalc(node);
  }

  function cancel() {
    editing = false;
  }
</script>

{#if critical.length}
  <section class="assumptions-bar" aria-label="Supuestos por confirmar">
    <span class="q" aria-hidden="true">?</span>

    <div class="bar-text">
      <strong>
        {critical.length === 1
          ? 'Para esta respuesta asumí que:'
          : `Para esta respuesta asumí ${critical.length} cosas (1 de ${critical.length}):`}
      </strong>

      {#if !editing}
        <span class="first">{critical[0].text}</span>
        {#if critical[0].detail}<span class="why">{critical[0].detail}</span>{/if}
      {:else}
        {#if critical[0].detail}<span class="why">{critical[0].detail}</span>{/if}
        <form
          class="bar-edit"
          onsubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input bind:value={draft} aria-label="Corregir supuesto" />
          <button class="btn tiny" type="submit">Guardar</button>
          <button class="btn tiny primary" type="button" onclick={saveAndRecalc}>Guardar y recalcular</button>
          <button class="btn tiny ghost" type="button" onclick={cancel}>Cancelar</button>
        </form>
      {/if}
    </div>

    {#if !editing}
      <div class="bar-actions">
        <button class="btn tiny primary" onclick={() => confirmCard(critical[0])}>
          <Check size={13} /> Confirmar
        </button>
        <button class="btn tiny" onclick={startEdit}><Pencil size={12} /> Corregir</button>
        {#if critical.length > 1}
          <button class="btn tiny ghost" onclick={() => openLedger('lamina')}>
            Ver {critical.length - 1} más
          </button>
        {/if}
      </div>
    {/if}
  </section>
{/if}
