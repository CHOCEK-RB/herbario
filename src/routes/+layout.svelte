<script lang="ts">
  import '../app.css';
  import { onMount, untrack } from 'svelte';
  import { Leaf, Menu, PanelLeft } from '@lucide/svelte';
  import Glosario from '#lib/components/Glosario.svelte';
  import Herbario from '#lib/components/Herbario.svelte';
  import Invernadero from '#lib/components/Invernadero.svelte';
  import Libro from '#lib/components/Libro.svelte';
  import Mapa from '#lib/components/Mapa.svelte';
  import SeguimientoOcular from '#lib/components/SeguimientoOcular.svelte';
  import { closeGazePanel, gaze, openGazePanel } from '#lib/eye-tracking/tracker.svelte';
  import { hydrateFromServer, saveSessionsToServer } from '#lib/persistence';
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
    if (data.glossary?.length && !app.hydrated) {
      app.glossary = data.glossary;
    }
  });

  const branch = $derived(activeBranch());
  const node = $derived(activeNode());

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
    if (!app.hydrated || app.stress) return;
    const snapshot = JSON.stringify({ sessions: app.sessions, glossary: app.glossary });
    const timer = setTimeout(() => {
      void snapshot;
      void saveSessionsToServer(app.sessions, app.glossary);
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
      if (gaze.panelOpen) closeGazePanel();
      else if (app.mapOpen) app.mapOpen = false;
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
      openMap();
    } else if (event.key.toLowerCase() === 'o') {
      openGazePanel();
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
  <header class="topbar" data-aoi="topbar">
    <button
      class="icon-btn only-mobile"
      aria-label="Abrir respuestas"
      onclick={() => (app.leftOpen = !app.leftOpen)}
    ><Menu size={19} /></button>
    <button
      class="icon-btn left-toggle"
      aria-label={app.leftHidden ? 'Mostrar respuestas' : 'Ocultar respuestas'}
      aria-pressed={app.leftHidden}
      title={app.leftHidden ? 'Mostrar respuestas' : 'Ocultar respuestas'}
      onclick={() => (app.leftHidden = !app.leftHidden)}
    ><PanelLeft size={18} /></button>
    <button type="button" class="brand" onclick={newConsultation} title="Ir al inicio">
      <span class="brand-mark" aria-hidden="true"><img src="/logo.webp" alt="" width="34" height="34" /></span>
      <span class="brand-copy">
        <strong>Herbario</strong>
        <small>{app.stress ? 'estrés · 200 respuestas' : 'cuaderno botánico'}</small>
      </span>
    </button>
    <nav class="crumbs" aria-label="Dónde estás">
      {#if branch}
        <span class="crumb-pill"><Leaf size={13} aria-hidden="true" /> {branch.name}</span>
      {/if}
    </nav>
  </header>

  {#if app.leftOpen}
    <button class="drawer-scrim only-mobile" aria-label="Cerrar respuestas" onclick={() => (app.leftOpen = false)}></button>
  {/if}

  <main class="layout" class:collapsed={app.leftHidden}>
    <Herbario />
    <section class="center">
      <Invernadero />
    </section>
  </main>
</div>

<Glosario />
<Mapa />
<Libro />
<SeguimientoOcular />

{#if app.toast}
  <div class="toast" role="status"><Leaf size={15} /><span>{app.toast}</span></div>
{/if}

{@render children()}
