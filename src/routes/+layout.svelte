<script lang="ts">
  import '../app.css';
  import { onMount, untrack } from 'svelte';
  import { BookOpen, ChevronRight, GitBranch, Leaf, Menu, ScrollText, Search } from '@lucide/svelte';
  import Buscador from '#lib/components/Buscador.svelte';
  import Glosario from '#lib/components/Glosario.svelte';
  import Herbario from '#lib/components/Herbario.svelte';
  import Invernadero from '#lib/components/Invernadero.svelte';
  import Libro from '#lib/components/Libro.svelte';
  import Mapa from '#lib/components/Mapa.svelte';
  import {
    hydrateAppState,
    hydrateFromServer,
    saveAppState,
    saveSessionsToServer,
    serializeAppState
  } from '#lib/persistence';
  import {
    activeBranch,
    activeNode,
    app,
    loadStressCase,
    newConsultation,
    openBranchFromRoute,
    openGlossary,
    openLedger,
    openMap,
    openNode,
    openSearch,
    resetConsultationState,
    stopGeneration,
    syncUrl,
    toast
  } from '#lib/store.svelte';

  let { children, data } = $props();

  untrack(() => {
    if (data.sessions?.length && !app.hydrated) {
      app.sessions = data.sessions;
      app.session = app.sessions[0];
      app.sessionId = app.session.id;
    }
  });

  const branch = $derived(activeBranch());
  const node = $derived(activeNode());
  let quotaWarned = false;

  function applyCurrentRoute() {
    const match = location.pathname.match(/^\/chat\/([^/]+)$/);
    if (match) {
      const id = decodeURIComponent(match[1]);
      const nodo = new URLSearchParams(location.search).get('nodo');
      if (!openBranchFromRoute(id, nodo)) {
        toast('Conversación no encontrada');
        syncUrl(undefined, undefined, true);
      }
      return;
    }
    if (location.pathname === '/') {
      resetConsultationState();
    }
  }

  onMount(async () => {
    const params = new URLSearchParams(location.search);
    if (params.get('estres') === '1') {
      loadStressCase();
      app.hydrated = true;
      const b = activeBranch();
      if (b && app.activeNodeId) syncUrl(b.id, app.activeNodeId, true);
      return;
    }
    hydrateAppState();
    await hydrateFromServer();
    app.hydrated = true;

    if (location.pathname.startsWith('/chat/')) {
      applyCurrentRoute();
    } else if (location.pathname === '/' && app.activeNodeId) {
      const b = activeBranch();
      if (b) syncUrl(b.id, app.activeNodeId, true);
    }
  });

  $effect(() => {
    if (!app.hydrated || app.stress || typeof localStorage === 'undefined') return;
    const serialized = serializeAppState();
    const timer = setTimeout(() => {
      if (!saveAppState(serialized) && !quotaWarned) {
        quotaWarned = true;
        toast('Almacenamiento lleno: exporta o limpia jardines antiguos');
      }
      void saveSessionsToServer(app.sessions);
    }, 250);
    return () => clearTimeout(timer);
  });

  function typing(target: EventTarget | null) {
    if (!(target instanceof HTMLElement)) return false;
    return (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    );
  }

  function move(dir: -1 | 1) {
    if (!branch || !node) return;
    const list = branch.nodes;
    const index = list.findIndex((n) => n.id === node.id);
    const next = list[index + dir];
    if (next) openNode(next.id);
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (app.mapOpen) app.mapOpen = false;
      else if (app.glossaryOpen) app.glossaryOpen = false;
      else if (app.ledgerOpen) app.ledgerOpen = false;
      else if (app.searchOpen) app.searchOpen = false;
      else if (app.leftOpen) app.leftOpen = false;
      else if (app.rightOpen) app.rightOpen = false;
      return;
    }
    if (typing(event.target)) return;
    if (event.key === '/') {
      event.preventDefault();
      openSearch();
    } else if (event.key.toLowerCase() === 'm') {
      openMap();
    } else if (event.key.toLowerCase() === 'l') {
      openLedger('heredado');
    } else if (event.key.toLowerCase() === 'g') {
      openGlossary();
    } else if (event.key.toLowerCase() === 'n') {
      newConsultation();
    } else if (event.key === '[') {
      move(-1);
    } else if (event.key === ']') {
      move(1);
    } else if (event.ctrlKey && event.key === '.') {
      stopGeneration();
    }
  }
</script>

<svelte:window onkeydown={onKey} onpopstate={applyCurrentRoute} />

<div class="app-shell">
  <header class="topbar">
    <button
      class="icon-btn only-mobile"
      aria-label="Abrir respuestas"
      onclick={() => (app.leftOpen = !app.leftOpen)}
    ><Menu size={19} /></button>
    <div class="brand">
      <span class="brand-mark" aria-hidden="true"><Leaf size={19} /></span>
      <span>
        <strong>Herbario</strong>
        <small>{app.stress ? 'estrés · 200 respuestas' : 'asistente botánico'}</small>
      </span>
    </div>
    <nav class="crumbs" aria-label="Dónde estás">
      {#if branch}<span>{branch.name}</span>{/if}
      {#if node}<span class="sep"><ChevronRight size={13} /></span><span>{node.title}</span>{/if}
    </nav>
    <div class="top-actions">
      <button class="btn ghost" onclick={openSearch} aria-label="Buscar (tecla /)" title="Buscar (/)">
        <Search size={15} /><span class="btn-label">Buscar</span><kbd>/</kbd>
      </button>
      <button class="btn ghost" onclick={openGlossary} aria-label="Glosario (tecla G)" title="Glosario (G)">
        <BookOpen size={15} /><span class="btn-label">Glosario</span><kbd>G</kbd>
      </button>
      <button class="btn ghost desktop-only" onclick={() => openLedger('heredado')} title="Memoria (L)">
        <ScrollText size={15} /><span class="btn-label">Memoria</span><kbd>L</kbd>
      </button>
      <button class="btn ghost desktop-only" onclick={openMap} title="Árbol (M)">
        <GitBranch size={15} /><span class="btn-label">Árbol</span><kbd>M</kbd>
      </button>
    </div>
  </header>

  {#if app.leftOpen}
    <button class="drawer-scrim only-mobile" aria-label="Cerrar respuestas" onclick={() => (app.leftOpen = false)}></button>
  {/if}

  <main class="layout">
    <Herbario />
    <section class="center">
      <Invernadero />
    </section>
  </main>
</div>

<Buscador />
<Glosario />
<Mapa />
<Libro />

{#if app.toast}
  <div class="toast" role="status"><Leaf size={15} /><span>{app.toast}</span></div>
{/if}

{@render children()}
