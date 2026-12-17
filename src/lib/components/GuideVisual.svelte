<script lang="ts">
  import type { GuideVisualKind } from '#lib/data/onboarding';

  let { kind }: { kind: GuideVisualKind } = $props();
</script>

<svg class="guide-visual-svg" viewBox="0 0 220 154" aria-hidden="true">
  <!-- Fondo circular suave de aguada sin cajas dobles -->
  <ellipse cx="110" cy="79" rx="92" ry="64" fill="#efe4ce" opacity="0.72" />
  <ellipse cx="110" cy="79" rx="84" ry="56" fill="none" stroke="#c9b28f" stroke-width="0.8" stroke-dasharray="3 4" />

  {#if kind === 'leaf-check'}
    <!-- Inspección del envés de la hoja y tallo -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <path d="M56 128 C64 96 80 68 102 44" stroke-width="2" fill="none" />
      <path d="M74 96 C46 84 32 62 42 40 C66 50 78 72 74 96 Z" fill="#7c9c64" opacity="0.86" stroke-width="1" />
      <path d="M84 78 C112 52 146 44 166 58 C148 84 114 96 84 78 Z" fill="#8aa86f" opacity="0.88" stroke-width="1" />
      <path d="M86 77 C114 66 140 60 161 59" stroke-width="0.75" fill="none" />
      <!-- Mancha y lupa sobre el envés -->
      <circle cx="126" cy="68" r="3.2" fill="#d9a14a" stroke="none" opacity="0.9" />
      <circle cx="136" cy="64" r="2.2" fill="#ba4230" stroke="none" opacity="0.85" />
      <circle cx="130" cy="66" r="24" fill="#e3eff1" opacity="0.52" stroke="#3d2c1e" stroke-width="1.2" />
      <path d="M148 84 L172 108" stroke-width="3.4" />
      <!-- Indicador en base del tallo -->
      <path d="M46 128 H82" stroke-width="1" stroke-dasharray="2 3" opacity="0.6" />
      <circle cx="58" cy="116" r="10" fill="none" stroke="#a84224" stroke-width="0.9" stroke-dasharray="2.5 2.5" />
    </g>
  {:else if kind === 'soil-finger'}
    <!-- Prueba del dedo en tierra + plato de drenaje -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <!-- Maceta en corte -->
      <path d="M62 72 H158 L148 122 Q146 126 140 126 H80 Q74 126 72 122 Z" fill="#c77a52" opacity="0.85" stroke-width="1.05" />
      <rect x="56" y="62" width="108" height="11" rx="3" fill="#d6946e" stroke-width="1.05" />
      <!-- Tierra interior -->
      <ellipse cx="110" cy="68" rx="44" ry="7" fill="#5e412b" stroke-width="0.9" />
      <!-- Mano / dedo probando 2-3 cm -->
      <path d="M126 24 C122 38 118 52 114 78 C113 84 105 84 105 78 C106 54 108 38 112 24" fill="#f3dfc6" stroke-width="1" />
      <path d="M114 74 V86" stroke="#a84224" stroke-width="1" stroke-dasharray="2 2" />
      <text x="124" y="88" font-size="10" fill="#3d2c1e" stroke="none" font-family="serif">2–3 cm</text>
      <!-- Plato inferior con gota de drenaje -->
      <path d="M66 130 H154 Q152 138 144 138 H76 Q68 138 66 130 Z" fill="#b5885e" opacity="0.85" stroke-width="1" />
      <path d="M168 116 C168 116 162 124 162 128 A6 6 0 0 0 174 128 C174 124 168 116 168 116 Z" fill="#9ec0c9" stroke-width="0.9" />
    </g>
  {:else if kind === 'history-calendar'}
    <!-- Calendario de 15 días + regadera + viento -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <rect x="44" y="34" width="76" height="82" rx="4" fill="#fffdf8" stroke-width="1" />
      <path d="M44 52 H120" stroke-width="1" />
      <line x1="62" y1="28" x2="62" y2="39" stroke-width="1.4" />
      <line x1="102" y1="28" x2="102" y2="39" stroke-width="1.4" />
      <!-- Cuadrícula de días -->
      <g fill="#efe4ce" stroke="#9c8260" stroke-width="0.7">
        <rect x="54" y="62" width="14" height="12" rx="1.5" />
        <rect x="75" y="62" width="14" height="12" rx="1.5" fill="#ebd07a" />
        <rect x="96" y="62" width="14" height="12" rx="1.5" />
        <rect x="54" y="82" width="14" height="12" rx="1.5" />
        <rect x="75" y="82" width="14" height="12" rx="1.5" />
        <rect x="96" y="82" width="14" height="12" rx="1.5" fill="#d9a14a" />
      </g>
      <!-- Corriente de aire y gota -->
      <path d="M134 52 C148 48 164 48 176 54 M138 66 C152 62 166 64 178 60" stroke="#285d6b" stroke-width="1.1" fill="none" />
      <path d="M156 84 C156 84 146 98 146 105 A10 10 0 0 0 166 105 C166 98 156 84 156 84 Z" fill="#b4d2d9" stroke-width="1" />
    </g>
  {:else if kind === 'window-light'}
    <!-- Ventana con cortina y haz de luz sobre la maceta -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <!-- Marco de ventana -->
      <rect x="36" y="24" width="66" height="84" rx="2" fill="#e3eff1" opacity="0.82" stroke-width="1.1" />
      <line x1="69" y1="24" x2="69" y2="108" stroke-width="0.9" />
      <line x1="36" y1="66" x2="102" y2="66" stroke-width="0.9" />
      <!-- Sol fuera de la ventana -->
      <circle cx="53" cy="44" r="10" fill="#ebd07a" stroke-width="0.9" />
      <!-- Haces de luz en aguada suave -->
      <polygon points="102,30 184,84 184,126 102,102" fill="#f3d88c" opacity="0.34" stroke="none" />
      <line x1="106" y1="42" x2="164" y2="76" stroke="#b88a3a" stroke-width="0.8" stroke-dasharray="3 3" />
      <line x1="106" y1="68" x2="154" y2="96" stroke="#b88a3a" stroke-width="0.8" stroke-dasharray="3 3" />
      <!-- Plantita recibiendo luz -->
      <path d="M150 102 H182 L178 128 H154 Z" fill="#c77a52" opacity="0.86" stroke-width="1" />
      <path d="M166 102 C156 84 148 76 156 64 C166 74 168 88 166 102 Z" fill="#7c9c64" stroke-width="0.9" />
      <path d="M166 102 C176 84 184 76 176 64 C166 74 164 88 166 102 Z" fill="#5e7f4e" stroke-width="0.9" />
    </g>
  {:else if kind === 'pets-home'}
    <!-- Planta segura junto a silueta de gato en tinta fina -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <!-- Gato sentado -->
      <path d="M62 126 C56 112 58 90 66 78 L63 64 L73 72 C77 71 83 71 87 72 L97 64 L94 78 C102 90 102 112 96 126 Z" fill="#d8c3a3" opacity="0.85" stroke-width="1.05" />
      <path d="M96 122 C110 120 114 106 108 98" fill="none" stroke-width="1.2" />
      <circle cx="74" cy="84" r="1.4" fill="#3d2c1e" stroke="none" />
      <circle cx="86" cy="84" r="1.4" fill="#3d2c1e" stroke="none" />
      <!-- Maceta al lado -->
      <path d="M132 94 H172 L166 126 H138 Z" fill="#c77a52" opacity="0.85" stroke-width="1" />
      <path d="M152 94 C140 72 134 56 144 40 C154 58 154 78 152 94 Z" fill="#7c9c64" stroke-width="0.95" />
      <path d="M152 94 C164 72 170 56 160 40 C150 58 150 78 152 94 Z" fill="#5e7f4e" stroke-width="0.95" />
      <!-- Escudo de seguridad -->
      <circle cx="116" cy="48" r="13" fill="#e6eedd" stroke="#536e42" stroke-width="1" />
      <path d="M111 48 L115 52 L122 44" fill="none" stroke="#4a6b35" stroke-width="1.6" />
    </g>
  {:else if kind === 'space-water'}
    <!-- Repisa con regla de espacio y gotas de frecuencia -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <!-- Repisa -->
      <rect x="34" y="114" width="152" height="8" rx="2" fill="#b5885e" stroke-width="1" />
      <!-- Maceta -->
      <path d="M76 84 H116 L111 114 H81 Z" fill="#c77a52" opacity="0.85" stroke-width="1" />
      <path d="M96 84 C84 62 82 44 96 28 C110 44 108 62 96 84 Z" fill="#7c9c64" stroke-width="0.95" />
      <!-- Flechas de medida -->
      <path d="M46 32 V108 M42 36 L46 32 L50 36 M42 104 L46 108 L50 104" stroke="#8a6a47" stroke-width="0.9" fill="none" />
      <!-- Gotas de calendario -->
      <path d="M154 44 C154 44 146 55 146 60 A8 8 0 0 0 162 60 C162 55 154 44 154 44 Z" fill="#b4d2d9" stroke-width="0.95" />
      <circle cx="154" cy="90" r="14" fill="#fffdf8" stroke-width="0.95" />
      <path d="M154 90 V82 M154 90 L160 94" stroke-width="1.1" />
    </g>
  {:else if kind === 'plant-id'}
    <!-- Hoja botánica con etiqueta de vivero y cámara -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <path d="M84 122 C60 92 60 52 88 28 C116 52 114 92 84 122 Z" fill="#7c9c64" opacity="0.86" stroke-width="1.05" />
      <path d="M84 122 V34" stroke-width="0.85" fill="none" />
      <path d="M84 88 L72 76 M84 68 L74 58 M84 84 L96 72 M84 64 L94 54" stroke-width="0.65" opacity="0.7" />
      <!-- Etiqueta colgada -->
      <path d="M126 56 H176 V92 H126 L116 74 Z" fill="#efe4ce" stroke-width="1" />
      <circle cx="126" cy="74" r="2.8" fill="#faf4e6" stroke-width="0.9" />
      <line x1="136" y1="68" x2="168" y2="68" stroke="#7a5f42" stroke-width="1" />
      <line x1="136" y1="78" x2="160" y2="78" stroke="#9c8260" stroke-width="0.9" />
      <path d="M104 72 C110 72 114 73 118 74" stroke-width="0.9" fill="none" />
    </g>
  {:else if kind === 'watering-can'}
    <!-- Regadera botánica vertiendo gotas suaves -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <path d="M104 60 H156 L150 108 H108 Z" fill="#9ec0c9" opacity="0.85" stroke-width="1.05" />
      <path d="M154 68 C172 68 172 96 152 96" fill="none" stroke-width="1.4" />
      <path d="M105 94 L72 66 L76 60 L106 80 Z" fill="#9ec0c9" stroke-width="1" />
      <ellipse cx="70" cy="61" rx="4" ry="8" transform="rotate(-35 70 61)" fill="#d6946e" stroke-width="0.95" />
      <!-- Gotas -->
      <g stroke="#285d6b" stroke-width="1.1">
        <line x1="60" y1="74" x2="54" y2="86" />
        <line x1="68" y1="80" x2="62" y2="94" />
        <line x1="52" y1="84" x2="46" y2="96" />
      </g>
      <!-- Brote recibiendo agua -->
      <path d="M56 126 V108" stroke-width="1.2" />
      <path d="M56 114 C46 110 40 104 38 98 C48 98 54 106 56 114 Z" fill="#7c9c64" stroke-width="0.9" />
      <path d="M56 114 C66 110 72 104 74 98 C64 98 58 106 56 114 Z" fill="#5e7f4e" stroke-width="0.9" />
    </g>
  {:else}
    <!-- Planta próspera + reloj semanal -->
    <g stroke="#3d2c1e" stroke-linejoin="round" stroke-linecap="round">
      <path d="M68 92 H112 L106 126 H74 Z" fill="#c77a52" opacity="0.85" stroke-width="1" />
      <path d="M90 92 C76 68 74 46 90 28 C106 46 104 68 90 92 Z" fill="#7c9c64" stroke-width="0.95" />
      <path d="M90 92 C66 80 56 64 64 46 C78 58 86 74 90 92 Z" fill="#5e7f4e" stroke-width="0.95" />
      <path d="M90 92 C114 80 124 64 116 46 C102 58 94 74 90 92 Z" fill="#688856" stroke-width="0.95" />
      <!-- Reloj semanal -->
      <circle cx="154" cy="76" r="22" fill="#fffdf8" stroke-width="1" />
      <circle cx="154" cy="76" r="17" fill="none" stroke="#c9b28f" stroke-width="0.7" stroke-dasharray="2 3" />
      <path d="M154 76 V64 M154 76 L163 82" stroke-width="1.2" />
      <circle cx="154" cy="76" r="2" fill="#a84224" stroke="none" />
    </g>
  {/if}
</svg>

<style>
  .guide-visual-svg {
    display: block;
    width: 100%;
    max-width: 240px;
    height: auto;
  }
</style>
