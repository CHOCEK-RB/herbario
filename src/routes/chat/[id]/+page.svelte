<script lang="ts">
  import { page } from '$app/state';
  import { app, openBranchFromRoute, syncUrl, toast } from '#lib/store.svelte';

  $effect(() => {
    if (!app.hydrated) return;
    const id = page.params.id;
    const nodo = page.url.searchParams.get('nodo');
    if (!id) return;

    const ok = openBranchFromRoute(id, nodo);
    if (!ok) {
      toast('Conversación no encontrada');
      syncUrl(undefined, undefined, true);
    }
  });
</script>
