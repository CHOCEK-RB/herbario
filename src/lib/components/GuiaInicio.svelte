<script lang="ts">
  import { ArrowLeft, ArrowRight, Send } from '@lucide/svelte';
  import { composeGuidedPrompt, getDoorGuide, type DoorId } from '#lib/data/onboarding';
  import { app, send } from '#lib/store.svelte';

  let {
    doorId,
    onBack,
    onSkip
  }: {
    doorId: DoorId;
    onBack: () => void;
    onSkip: () => void;
  } = $props();

  let stepIdx = $state(0);
  let answers = $state<Record<string, string>>({});
  let lastDoor = $state<DoorId | ''>('');

  const guide = $derived(getDoorGuide(doorId));
  const activeStep = $derived(guide.steps[Math.min(stepIdx, guide.steps.length - 1)]);
  const composed = $derived(composeGuidedPrompt(doorId, answers));

  $effect(() => {
    if (doorId !== lastDoor) {
      lastDoor = doorId;
      stepIdx = 0;
      answers = {};
    }
  });

  $effect(() => {
    app.composer = composed.prompt;
    app.brief = { ...composed.brief };
    app.branchTarget = 'new';
  });

  function toggleOption(stepId: string, optionId: string) {
    const nextVal = answers[stepId] === optionId ? '' : optionId;
    answers = { ...answers, [stepId]: nextVal };
  }

  function isCustomValue(stepId: string): boolean {
    const val = answers[stepId] ?? '';
    if (!val) return true;
    const step = guide.steps.find((s) => s.id === stepId);
    return !step?.options.some((o) => o.id === val);
  }

  function submitNow() {
    app.composer = composed.prompt;
    app.brief = { ...composed.brief };
    send();
  }
</script>

<section class="guide-card" aria-label={`Ayuda para ${guide.title}`}>
  <header class="guide-head">
    <div class="guide-head-left">
      <button type="button" class="btn tiny ghost guide-back" onclick={onBack}>
        <ArrowLeft size={13} /> Cambiar tarea
      </button>
      <div>
        <h2>{guide.title}</h2>
        <p class="guide-sub">
          Paso {stepIdx + 1} de {guide.steps.length} · opcional, puedes responder lo que sepas o enviar directo
        </p>
      </div>
    </div>
    <button type="button" class="btn tiny ghost" onclick={onSkip}>Saltar</button>
  </header>

  <div class="guide-steps" role="tablist" aria-label="Pasos opcionales">
    {#each guide.steps as step, i (step.id)}
      {@const done = Boolean((answers[step.id] ?? '').trim())}
      <button
        type="button"
        role="tab"
        aria-selected={i === stepIdx}
        class="guide-tab"
        class:active={i === stepIdx}
        class:answered={done}
        onclick={() => (stepIdx = i)}
      >
        <span>{step.tabLabel}</span>
        {#if done}<span class="guide-check-dot" aria-hidden="true">✓</span>{/if}
      </button>
    {/each}
  </div>

  {#if activeStep}
    <div class="guide-body">
      <p class="guide-question">{activeStep.question}</p>
      <p class="guide-help">{activeStep.help}</p>

      <div class="guide-opts" role="group" aria-label={activeStep.question}>
        {#each activeStep.options as opt (opt.id)}
          {@const checked = answers[activeStep.id] === opt.id}
          <button
            type="button"
            class="guide-opt"
            class:on={checked}
            aria-pressed={checked}
            onclick={() => toggleOption(activeStep.id, opt.id)}
          >
            <span class="guide-box" aria-hidden="true">{#if checked}✓{/if}</span>
            <span>{opt.label}</span>
          </button>
        {/each}
      </div>

      {#if activeStep.customPlaceholder && isCustomValue(activeStep.id)}
        <input
          class="guide-custom"
          type="text"
          aria-label={activeStep.customPlaceholder}
          placeholder={activeStep.customPlaceholder}
          value={answers[activeStep.id] ?? ''}
          oninput={(e) => {
            answers = { ...answers, [activeStep.id]: (e.currentTarget as HTMLInputElement).value };
          }}
        />
      {/if}
    </div>
  {/if}

  <footer class="guide-foot">
    <div class="guide-nav">
      <button
        type="button"
        class="btn tiny ghost"
        disabled={stepIdx === 0}
        onclick={() => (stepIdx = Math.max(0, stepIdx - 1))}
      >
        Anterior
      </button>
      {#if stepIdx < guide.steps.length - 1}
        <button
          type="button"
          class="btn tiny ghost"
          onclick={() => (stepIdx = Math.min(guide.steps.length - 1, stepIdx + 1))}
        >
          Siguiente <ArrowRight size={12} />
        </button>
      {/if}
    </div>
    <button type="button" class="btn tiny primary" onclick={submitNow}>
      <Send size={13} />
      {composed.answeredCount ? `Consultar (${composed.answeredCount} ${composed.answeredCount === 1 ? 'dato' : 'datos'})` : 'Consultar ahora'}
    </button>
  </footer>
</section>

<style>
  .guide-card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 18px 20px;
    border: 1px solid var(--line-strong);
    border-radius: 14px;
    background: var(--panel);
    box-shadow: var(--shadow-sm);
    animation: rise 180ms var(--ease);
  }
  .guide-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
  }
  .guide-head-left {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    min-width: 0;
  }
  .guide-back {
    padding-left: 0;
  }
  .guide-head h2 {
    margin: 0;
    font-size: 20px;
    line-height: 1.15;
    color: var(--ink);
  }
  .guide-sub {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
  .guide-steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
    gap: 3px;
    padding: 3px;
    border-radius: 9px;
    background: var(--panel-2);
    border: 1px solid var(--line);
  }
  .guide-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 34px;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--muted);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background 140ms var(--ease), color 140ms var(--ease), box-shadow 140ms var(--ease);
  }
  .guide-tab:hover {
    color: var(--ink);
  }
  .guide-tab.active {
    background: var(--panel);
    color: var(--ink);
    font-weight: 600;
    box-shadow: 0 1px 2px color-mix(in srgb, var(--ink) 12%, transparent);
  }
  .guide-tab.answered:not(.active) {
    color: var(--olive-dark);
  }
  .guide-check-dot {
    display: inline-grid;
    place-items: center;
    width: 15px;
    height: 15px;
    border-radius: 999px;
    background: var(--olive);
    color: #fff;
    font-size: 9px;
    line-height: 1;
  }
  .guide-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .guide-question {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--ink);
  }
  .guide-help {
    margin: -2px 0 2px;
    font-size: 12.5px;
    color: var(--muted);
  }
  .guide-opts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .guide-opt {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    text-align: left;
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--ink);
    border-radius: 8px;
    padding: 9px 12px;
    min-height: 40px;
    font-size: 13px;
    cursor: pointer;
    transition: border-color 140ms var(--ease), background 140ms var(--ease);
  }
  .guide-opt:hover {
    border-color: var(--line-strong);
    background: var(--panel);
  }
  .guide-opt.on {
    background: var(--olive-soft);
    border-color: var(--olive);
    color: var(--olive-dark);
    font-weight: 500;
  }
  .guide-box {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 17px;
    height: 17px;
    border-radius: 4px;
    border: 1.5px solid var(--line-strong);
    background: var(--panel);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }
  .guide-opt.on .guide-box {
    background: var(--olive);
    border-color: var(--olive);
  }
  .guide-custom {
    border: 1px solid var(--line);
    background: var(--panel-2);
    color: var(--ink);
    border-radius: 8px;
    padding: 8px 11px;
    font-size: 12.5px;
  }
  .guide-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 4px;
    border-top: 1px solid var(--line);
  }
  .guide-nav {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  @media (max-width: 620px) {
    .guide-card {
      padding: 14px;
    }
    .guide-tab {
      font-size: 11.5px;
      padding: 5px 4px;
    }
  }
</style>
