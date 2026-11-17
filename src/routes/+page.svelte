<script lang="ts">
  import { onMount } from 'svelte';
  import { app, resetConsultationState } from '#lib/store.svelte';

  onMount(() => {
    if (app.hydrated && app.activeNodeId) {
      resetConsultationState();
    }
  });
</script>
