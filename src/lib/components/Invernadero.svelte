<script lang="ts">
  import BarraCultivo from './BarraCultivo.svelte';
  import Lamina from './Lamina.svelte';
</script>

<section class="invernadero" aria-label="Respuesta">
  <div class="lamina-scroll" data-aoi="lamina">
    <Lamina />
  </div>
  <BarraCultivo />
</section>
