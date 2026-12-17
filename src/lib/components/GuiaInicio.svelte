<script lang="ts">
  import { ArrowLeft, ArrowRight } from '@lucide/svelte';
  import { getDoorGuide, type DoorId } from '#lib/data/onboarding';
  import { app } from '#lib/store.svelte';
  import GuideVisual from './GuideVisual.svelte';

  let {
    doorId,
    onBack,
    onSkip
  }: {
    doorId: DoorId;
    onBack: () => void;
    onSkip: () => void;
  } = $props();

  const guide = $derived(getDoorGuide(doorId));
  const safeIdx = $derived(Math.max(0, Math.min(app.guideStepIdx, guide.steps.length - 1)));
  const activeStep = $derived(guide.steps[safeIdx]);

  function stepAnswered(stepId: string): boolean {
    const step = guide.steps.find((s) => s.id === stepId);
    if (!step) return false;
    const text = app.composer.toLowerCase();
    return step.options.some((o) => text.includes(o.phrase.toLowerCase()));
  }
</script>

<section class="guide-card" aria-label={`Guía para ${guide.title}`}>
  <header class="guide-head">
    <button type="button" class="btn tiny ghost guide-back" onclick={onBack}>
      <ArrowLeft size={13} /> Cambiar tarea
    </button>
    <div class="guide-steps" role="tablist" aria-label="Pasos de verificación">
      {#each guide.steps as step, i (step.id)}
        {@const done = stepAnswered(step.id)}
        <button
          type="button"
          role="tab"
          aria-selected={i === safeIdx}
          class="guide-tab"
          class:active={i === safeIdx}
          class:answered={done}
          onclick={() => (app.guideStepIdx = i)}
        >
          <span class="guide-num" aria-hidden="true">{done ? '✓' : i + 1}</span>
          <span class="guide-tab-txt">{step.tabLabel.replace(/^\d+\.\s*/, '')}</span>
        </button>
      {/each}
    </div>
    <button type="button" class="btn tiny ghost" onclick={onSkip}>Saltar</button>
  </header>

  {#if activeStep}
    <div class="guide-stage">
      <div class="guide-copy">
        <h2 class="guide-question">{activeStep.question}</h2>
        <div class="guide-check-tip">
          <p>{activeStep.checkTip}</p>
        </div>
      </div>

      <figure class="guide-figure">
        <GuideVisual kind={activeStep.visual} />
      </figure>
    </div>
  {/if}

  <footer class="guide-foot">
    <div class="guide-nav">
      <button
        type="button"
        class="btn tiny ghost"
        disabled={safeIdx === 0}
        onclick={() => (app.guideStepIdx = Math.max(0, safeIdx - 1))}
      >
        <ArrowLeft size={12} /> Anterior
      </button>
      {#if safeIdx < guide.steps.length - 1}
        <button
          type="button"
          class="btn tiny ghost"
          onclick={() => (app.guideStepIdx = Math.min(guide.steps.length - 1, safeIdx + 1))}
        >
          Siguiente paso <ArrowRight size={12} />
        </button>
      {/if}
    </div>
  </footer>
</section>

<style>
  .guide-card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 20px 26px 16px;
    border: 1px solid #9c8260;
    border-radius: 4px;
    background-color: #faf4e6;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)' opacity='0.055'/%3E%3C/svg%3E");
    box-shadow: 0 2px 14px -8px rgba(61, 44, 30, 0.16);
    animation: rise 180ms var(--ease) both;
  }

  .guide-card::before {
    content: "";
    position: absolute;
    inset: 4px;
    border: 1px solid rgba(156, 130, 96, 0.3);
    border-radius: 2px;
    pointer-events: none;
  }

  .guide-head {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 1px dashed rgba(122, 95, 66, 0.36);
  }

  .guide-back {
    padding-left: 2px;
    color: var(--muted);
  }

  .guide-steps {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .guide-tab {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 2px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--muted);
    font-size: var(--text-xs);
    font-weight: 600;
    cursor: pointer;
    transition: color 140ms var(--ease), border-color 140ms var(--ease);
  }

  .guide-tab:hover {
    color: var(--ink);
  }

  .guide-tab.active {
    color: var(--ink);
    border-bottom-color: var(--moss);
  }

  .guide-tab.answered:not(.active) {
    color: var(--olive-dark);
  }

  .guide-num {
    display: inline-grid;
    place-items: center;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 1px solid #9c8260;
    background: #efe4ce;
    font-family: var(--serif);
    font-size: 11.5px;
    font-weight: 600;
    color: var(--ink-soft);
  }

  .guide-tab.active .guide-num {
    background: var(--moss);
    border-color: var(--moss-dark);
    color: #fffdf8;
  }

  .guide-tab.answered:not(.active) .guide-num {
    background: var(--olive);
    border-color: var(--olive-dark);
    color: #fffdf8;
  }

  .guide-stage {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 240px;
    gap: 24px;
    align-items: center;
    padding: 6px 4px;
  }

  .guide-copy {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .guide-question {
    font-family: var(--serif);
    font-size: 23px;
    line-height: 1.28;
    color: var(--ink);
    margin: 0;
  }

  .guide-check-tip {
    margin-top: 2px;
  }

  .guide-check-tip p {
    margin: 0;
    font-size: 16.5px;
    line-height: 1.55;
    color: var(--ink);
  }

  .guide-figure {
    margin: 0;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .guide-foot {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 10px;
    border-top: 1px dashed rgba(122, 95, 66, 0.34);
    flex-wrap: wrap;
  }

  .guide-nav {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  @media (max-width: 720px) {
    .guide-head {
      flex-wrap: wrap;
    }
    .guide-stage {
      grid-template-columns: 1fr;
      gap: 14px;
    }
    .guide-figure {
      order: -1;
    }
  }
</style>
