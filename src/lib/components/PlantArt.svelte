<script lang="ts">
  import type { PlantArt } from '#lib/types';

  let { art, color, bare = false }: { art: PlantArt; color: string; bare?: boolean } = $props();
</script>

<svg viewBox="0 0 200 156" aria-hidden="true" focusable="false">
  {#if !bare}
    <rect width="200" height="156" rx="8" fill="#f7eedc" stroke="#b59a74" stroke-width="1" />
    <circle cx="154" cy="30" r="32" fill="#e1ead6" opacity="0.7" />
  {/if}

  <!-- Sombra suave de aguada bajo la maceta -->
  <ellipse cx="100" cy="144" rx="42" ry="4.5" fill="#3d2c1e" opacity="0.12" />

  {#if art === 'upright'}
    <!-- Lengua de suegra: grabado fino con bandas horizontales suaves -->
    <g stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round">
      <path d="M84 114 C72 88 64 58 68 34 C82 54 90 84 94 114 Z" fill="#5e7f4e" opacity="0.86" />
      <path d="M116 114 C128 86 136 56 132 32 C118 52 110 82 106 114 Z" fill="#4f6e49" opacity="0.86" />
      <path d="M92 114 C86 80 86 42 96 14 C106 42 106 80 104 114 Z" fill={color || '#6d8f58'} opacity="0.88" />
      <path d="M102 114 C112 82 118 48 112 22 C100 48 98 82 98 114 Z" fill="#82a169" opacity="0.86" />
    </g>
    <g stroke="#f4eedb" stroke-width="1" stroke-linecap="round" fill="none" opacity="0.7">
      <path d="M90 50 Q96 46 102 50 M89 68 Q96 64 103 68 M90 86 Q96 82 103 86" />
      <path d="M104 58 Q110 54 114 58 M102 76 Q108 72 113 76" />
      <path d="M72 64 Q77 60 82 64 M75 82 Q81 78 86 82" />
    </g>
  {:else if art === 'stems'}
    <!-- Zamioculcas: tallos finos en tinta sepia con foliolos en aguada -->
    <g stroke="#3d2c1e" stroke-width="1.25" fill="none" stroke-linecap="round">
      <path d="M96 114 C92 88 86 58 76 30" />
      <path d="M100 114 C102 84 106 54 114 24" />
      <path d="M106 114 C116 90 126 68 136 48" />
      <path d="M92 114 C82 94 70 76 58 60" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.85">
      <ellipse cx="76" cy="30" rx="10" ry="5" transform="rotate(-32 76 30)" fill="#6d8f58" opacity="0.88" />
      <ellipse cx="86" cy="44" rx="10" ry="5" transform="rotate(24 86 44)" fill="#5e7f4e" opacity="0.88" />
      <ellipse cx="75" cy="56" rx="10" ry="5" transform="rotate(-26 75 56)" fill="#7c9c64" opacity="0.88" />
      <ellipse cx="89" cy="68" rx="9" ry="4.6" transform="rotate(22 89 68)" fill="#5e7f4e" opacity="0.88" />

      <ellipse cx="114" cy="24" rx="10" ry="5" transform="rotate(28 114 24)" fill="#7c9c64" opacity="0.88" />
      <ellipse cx="104" cy="40" rx="10" ry="5" transform="rotate(-24 104 40)" fill="#5e7f4e" opacity="0.88" />
      <ellipse cx="115" cy="52" rx="10" ry="5" transform="rotate(26 115 52)" fill="#6d8f58" opacity="0.88" />
      <ellipse cx="104" cy="66" rx="9" ry="4.6" transform="rotate(-22 104 66)" fill="#7c9c64" opacity="0.88" />

      <ellipse cx="136" cy="48" rx="9" ry="4.6" transform="rotate(20 136 48)" fill="#6d8f58" opacity="0.88" />
      <ellipse cx="126" cy="64" rx="8.5" ry="4.5" transform="rotate(-26 126 64)" fill="#5e7f4e" opacity="0.88" />
      <ellipse cx="58" cy="60" rx="9" ry="4.6" transform="rotate(-20 58 60)" fill="#7c9c64" opacity="0.88" />
      <ellipse cx="70" cy="76" rx="8.5" ry="4.5" transform="rotate(24 70 76)" fill="#5e7f4e" opacity="0.88" />
    </g>
  {:else if art === 'rosette'}
    <g stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round">
      <path d="M100 114 C64 108 46 84 52 56 C78 68 94 88 100 114 Z" fill="#688856" opacity="0.86" />
      <path d="M100 114 C136 108 154 84 148 56 C122 68 106 88 100 114 Z" fill="#5a7a4a" opacity="0.86" />
      <path d="M100 114 C74 96 66 64 78 38 C94 60 98 88 100 114 Z" fill="#7c9c64" opacity="0.88" />
      <path d="M100 114 C126 96 134 64 122 38 C106 60 102 88 100 114 Z" fill="#6d8f58" opacity="0.88" />
      <path d="M100 114 C90 84 92 50 100 24 C108 50 110 84 100 114 Z" fill="#8ea874" opacity="0.88" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.6" fill="none" opacity="0.55">
      <path d="M100 106 V34" />
      <path d="M100 108 C88 88 74 72 60 62" />
      <path d="M100 108 C112 88 126 72 140 62" />
    </g>
  {:else if art === 'trailing'}
    <g stroke="#3d2c1e" stroke-width="0.9">
      <path d="M100 108 C92 84 96 62 90 42" stroke-width="1.2" fill="none" />
      <path d="M88 108 C70 92 54 86 42 66" stroke-width="1.2" fill="none" />
      <path d="M112 108 C130 92 146 84 156 64" stroke-width="1.2" fill="none" />
      <ellipse cx="90" cy="44" rx="9.5" ry="6" transform="rotate(-12 90 44)" fill="#7c9c64" opacity="0.88" />
      <ellipse cx="98" cy="64" rx="9.5" ry="6" transform="rotate(14 98 64)" fill="#688856" opacity="0.88" />
      <ellipse cx="64" cy="84" rx="9.5" ry="6" transform="rotate(-24 64 84)" fill="#7c9c64" opacity="0.88" />
      <ellipse cx="44" cy="66" rx="9" ry="5.5" transform="rotate(-18 44 66)" fill="#5e7f4e" opacity="0.88" />
      <ellipse cx="134" cy="84" rx="9.5" ry="6" transform="rotate(24 134 84)" fill="#688856" opacity="0.88" />
      <ellipse cx="154" cy="64" rx="9" ry="5.5" transform="rotate(16 154 64)" fill="#7c9c64" opacity="0.88" />
    </g>
  {:else if art === 'cactus'}
    <g stroke="#3d2c1e" stroke-width="1" stroke-linejoin="round" stroke-linecap="round">
      <path d="M84 86 H74 a9 9 0 0 1 -9 -9 V60 a7 7 0 0 1 14 0 V74 H84 Z" fill="#688856" opacity="0.88" />
      <path d="M116 78 H126 a9 9 0 0 0 9 -9 V52 a7 7 0 0 0 -14 0 V66 H116 Z" fill="#5e7f4e" opacity="0.88" />
      <rect x="84" y="38" width="32" height="78" rx="16" fill="#76965d" opacity="0.88" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.65" opacity="0.55" fill="none">
      <line x1="94" y1="42" x2="94" y2="112" />
      <line x1="106" y1="42" x2="106" y2="112" />
    </g>
    <g transform="translate(100 34)" stroke="#3d2c1e" stroke-width="0.8">
      <circle cx="-4.5" cy="0" r="3.6" fill="#ebd07a" />
      <circle cx="4.5" cy="0" r="3.6" fill="#ebd07a" />
      <circle cx="0" cy="-3.8" r="3.6" fill="#dfa94f" />
      <circle cx="0" cy="1" r="2" fill="#a8502e" stroke="none" />
    </g>
  {:else if art === 'fern'}
    <g stroke="#3d2c1e" stroke-width="0.9" stroke-linejoin="round">
      <path d="M100 114 C86 88 64 70 40 66 C56 88 80 106 100 114 Z" fill="#688856" opacity="0.86" />
      <path d="M100 114 C114 88 136 70 160 66 C144 88 120 106 100 114 Z" fill="#5a7a4a" opacity="0.86" />
      <path d="M100 114 C84 82 64 56 42 38 C60 66 84 96 100 114 Z" fill="#7c9c64" opacity="0.88" />
      <path d="M100 114 C116 82 136 56 158 38 C140 66 116 96 100 114 Z" fill="#6d8f58" opacity="0.88" />
      <path d="M100 114 C94 82 94 52 100 22 C106 52 106 82 100 114 Z" fill="#82a169" opacity="0.88" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.65" fill="none" opacity="0.6">
      <path d="M100 110 L48 69 M100 110 L152 69 M100 110 L48 44 M100 110 L152 44 M100 110 V30" />
    </g>
  {:else if art === 'orchid'}
    <g stroke="#3d2c1e" stroke-width="0.95">
      <ellipse cx="82" cy="108" rx="22" ry="8.5" transform="rotate(-14 82 108)" fill="#5e7f4e" opacity="0.88" />
      <ellipse cx="118" cy="108" rx="22" ry="8.5" transform="rotate(14 118 108)" fill="#6d8f58" opacity="0.88" />
    </g>
    <path d="M100 108 C90 80 94 48 112 30" stroke="#3d2c1e" stroke-width="1.35" fill="none" stroke-linecap="round" />
    <g transform="translate(114 30)" stroke="#3d2c1e" stroke-width="0.8">
      <circle cx="0" cy="-7.5" r="5.5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="7.5" cy="-2" r="5.5" fill="#ecc0c9" opacity="0.9" />
      <circle cx="4.8" cy="6.8" r="5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="-4.8" cy="6.8" r="5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="-7.5" cy="-2" r="5.5" fill="#ecc0c9" opacity="0.9" />
      <circle cx="0" cy="1" r="3" fill="#ebd07a" />
    </g>
    <g transform="translate(97 56) scale(0.75)" stroke="#3d2c1e" stroke-width="0.85">
      <circle cx="0" cy="-7.5" r="5.5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="7.5" cy="-2" r="5.5" fill="#ecc0c9" opacity="0.9" />
      <circle cx="4.8" cy="6.8" r="5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="-4.8" cy="6.8" r="5" fill="#e2a8b4" opacity="0.9" />
      <circle cx="-7.5" cy="-2" r="5.5" fill="#ecc0c9" opacity="0.9" />
      <circle cx="0" cy="1" r="3" fill="#ebd07a" />
    </g>
  {:else}
    <!-- Aspidistra / palma -->
    <g stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round">
      <path d="M100 114 C86 86 68 62 46 48 C58 76 78 102 100 114 Z" fill="#4f6e49" opacity="0.86" />
      <path d="M100 114 C114 86 132 62 154 48 C142 76 122 102 100 114 Z" fill="#5e7f4e" opacity="0.88" />
      <path d="M100 114 C80 94 58 82 36 80 C56 96 80 108 100 114 Z" fill="#688856" opacity="0.86" />
      <path d="M100 114 C120 94 142 82 164 80 C144 96 120 108 100 114 Z" fill="#567648" opacity="0.86" />
      <path d="M100 114 C92 80 94 50 100 26 C106 50 108 80 100 114 Z" fill="#76965d" opacity="0.88" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.65" fill="none" opacity="0.6">
      <path d="M100 110 L52 54 M100 110 L148 54 M100 110 L44 82 M100 110 L156 82 M100 110 V34" />
    </g>
  {/if}

  <!-- Tierra asomando -->
  <ellipse cx="100" cy="112" rx="24" ry="4.5" fill="#6b4a30" opacity="0.85" stroke="#3d2c1e" stroke-width="0.85" />

  <!-- Maceta de barro en tinta fina y aguada terracota -->
  <g stroke="#3d2c1e" stroke-width="1.05" stroke-linejoin="round">
    <path d="M74 114 H126 L120 142 Q119 146 114 146 H86 Q81 146 80 142 Z" fill="#c77a52" opacity="0.85" />
    <path d="M106 114 H126 L120 142 Q119 146 114 146 H104 Z" fill="#9e5633" opacity="0.28" stroke="none" />
    <path d="M74 114 H126 L120 142 Q119 146 114 146 H86 Q81 146 80 142 Z" fill="none" />
    <rect x="69" y="106" width="62" height="9.5" rx="3" fill="#d6946e" opacity="0.9" />
    <line x1="78" y1="126" x2="122" y2="126" stroke="#3d2c1e" stroke-width="0.7" stroke-dasharray="2.5 2.5" opacity="0.55" />
  </g>

  {#if art === 'trailing'}
    <g stroke="#3d2c1e" stroke-width="0.85">
      <path d="M84 112 C74 124 68 134 62 142" stroke-width="1.15" fill="none" stroke-linecap="round" />
      <ellipse cx="64" cy="138" rx="7.5" ry="4.5" transform="rotate(-28 64 138)" fill="#7c9c64" opacity="0.88" />
      <path d="M116 112 C126 122 132 130 138 138" stroke-width="1.15" fill="none" stroke-linecap="round" />
      <ellipse cx="136" cy="134" rx="7.5" ry="4.5" transform="rotate(28 136 134)" fill="#688856" opacity="0.88" />
    </g>
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
