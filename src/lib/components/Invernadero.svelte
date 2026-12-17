<script lang="ts">
  import { activeNode } from '#lib/store.svelte';
  import BarraCultivo from './BarraCultivo.svelte';
  import Lamina from './Lamina.svelte';

  const isHome = $derived(!activeNode());
</script>

<section class="invernadero" class:home-mode={isHome} aria-label="Respuesta">
  <div class="lamina-scroll" data-aoi="lamina">
    <Lamina />
  </div>
  <BarraCultivo />
</section>
