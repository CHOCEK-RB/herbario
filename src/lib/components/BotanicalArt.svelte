<script lang="ts">
  let {
    kind,
    checked = false
  }: {
    kind:
      | 'sun'
      | 'water'
      | 'rain'
      | 'pot'
      | 'sprout'
      | 'sundial'
      | 'leaf'
      | 'ladybug'
      | 'worm'
      | 'beetle'
      | 'magnifier'
      | 'crown'
      | 'branch-left'
      | 'branch-right'
      | 'roots';
    checked?: boolean;
  } = $props();
</script>

{#if kind === 'sun'}
  <!-- Sol de grabado botánico en tinta sepia y aguada ocre -->
  <svg class="eco-svg eco-sun" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="32" r="22" fill="#f3d88c" opacity="0.32" />
    <g stroke="#3d2c1e" stroke-width="1" stroke-linecap="round">
      <line x1="32" y1="6" x2="32" y2="14" />
      <line x1="32" y1="50" x2="32" y2="58" />
      <line x1="6" y1="32" x2="14" y2="32" />
      <line x1="50" y1="32" x2="58" y2="32" />
      <line x1="13.5" y1="13.5" x2="19" y2="19" />
      <line x1="45" y1="45" x2="50.5" y2="50.5" />
      <line x1="50.5" y1="13.5" x2="45" y2="19" />
      <line x1="19" y1="45" x2="13.5" y2="50.5" />
    </g>
    <g stroke="#9a7234" stroke-width="0.75" stroke-linecap="round" opacity="0.75">
      <line x1="22" y1="9" x2="24.5" y2="15" />
      <line x1="42" y1="9" x2="39.5" y2="15" />
      <line x1="22" y1="55" x2="24.5" y2="49" />
      <line x1="42" y1="55" x2="39.5" y2="49" />
      <line x1="9" y1="22" x2="15" y2="24.5" />
      <line x1="55" y1="22" x2="49" y2="24.5" />
      <line x1="9" y1="42" x2="15" y2="39.5" />
      <line x1="55" y1="42" x2="49" y2="39.5" />
    </g>
    <circle cx="32" cy="32" r="13" fill="#ebd07a" opacity="0.88" stroke="#3d2c1e" stroke-width="1.05" />
    <circle cx="32" cy="32" r="9.2" fill="none" stroke="#8a652d" stroke-width="0.75" stroke-dasharray="2 2.5" />
  </svg>
{:else if kind === 'water'}
  <svg class="eco-svg eco-water" viewBox="0 0 64 64" aria-hidden="true">
    <path
      d="M32 10 C32 10 17 28 17 40 A15 15 0 0 0 47 40 C47 28 32 10 32 10 Z"
      fill="#b4d2d9"
      opacity="0.78"
      stroke="#3d2c1e"
      stroke-width="1.05"
      stroke-linejoin="round"
    />
    <path d="M24 39 A8 8 0 0 0 32 47" stroke="#fffdf7" stroke-width="1.6" stroke-linecap="round" fill="none" opacity="0.85" />
    <path
      d="M50 15 C50 15 45 21.5 45 25 A5 5 0 0 0 55 25 C55 21.5 50 15 50 15 Z"
      fill="#cfe2e6"
      opacity="0.82"
      stroke="#3d2c1e"
      stroke-width="0.9"
    />
  </svg>
{:else if kind === 'rain'}
  <!-- Nube y llovizna en tinta fina y aguada azul prusia -->
  <svg class="eco-svg eco-rain" viewBox="0 0 64 64" aria-hidden="true">
    <path
      d="M17 34 a9.5 9.5 0 0 1 2 -18.5 a11.5 11.5 0 0 1 21 -4 a8.5 8.5 0 0 1 6.5 22.5 Z"
      fill="#e3eff1"
      opacity="0.88"
      stroke="#3d2c1e"
      stroke-width="1.05"
      stroke-linejoin="round"
    />
    <path d="M20 31 H45" stroke="#9ec0c9" stroke-width="2" stroke-linecap="round" opacity="0.7" />
    <g stroke="#285d6b" stroke-width="1.05" stroke-linecap="round">
      <line x1="22" y1="40" x2="19" y2="50" />
      <line x1="31" y1="41" x2="28" y2="53" />
      <line x1="40" y1="40" x2="37" y2="50" />
      <line x1="47" y1="41" x2="44.5" y2="49" opacity="0.75" />
    </g>
  </svg>
{:else if kind === 'pot'}
  <!-- Maceta de barro grabada con brote fino -->
  <svg class="eco-svg eco-pot" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 25 V14" stroke="#3d2c1e" stroke-width="1.1" stroke-linecap="round" />
    <path d="M32 22 C24 18 18 13 15 7 C24 8 30 14 32 22 Z" fill="#7c9c64" opacity="0.86" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
    <path d="M32 22 C40 18 46 13 49 7 C40 8 34 14 32 22 Z" fill="#5e7f4e" opacity="0.86" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
    <path d="M17 28 H47 L42.5 53 Q41.5 56 38 56 H26 Q22.5 56 21.5 53 Z" fill="#c77a52" opacity="0.82" stroke="#3d2c1e" stroke-width="1.05" stroke-linejoin="round" />
    <path d="M35 28 H47 L42.5 53 Q41.5 56 38 56 H34 Z" fill="#9e5633" opacity="0.32" />
    <rect x="14" y="22.5" width="36" height="7" rx="2.5" fill="#d6946e" opacity="0.88" stroke="#3d2c1e" stroke-width="1.05" />
    <line x1="20" y1="36" x2="44" y2="36" stroke="#3d2c1e" stroke-width="0.7" stroke-dasharray="2.5 2.5" opacity="0.55" />
  </svg>
{:else if kind === 'sprout'}
  <!-- Brote de campo en tinta fina -->
  <svg class="eco-svg eco-sprout" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M32 51 V28" stroke="#3d2c1e" stroke-width="1.15" stroke-linecap="round" />
    <path d="M32 34 C22 30 14 23 11 14 C22 13 30 22 32 34 Z" fill="#82a169" opacity="0.86" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
    <path d="M32 34 C42 30 50 23 53 14 C42 13 34 22 32 34 Z" fill="#5e7f4e" opacity="0.86" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
    <path d="M14 52 Q32 43 50 52 Z" fill="#7c573a" opacity="0.78" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
  </svg>
{:else if kind === 'sundial'}
  <!-- Reloj solar botánico grabado -->
  <svg class="eco-svg eco-sundial" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="32" cy="34" r="19" fill="#f3e6ce" opacity="0.8" stroke="#3d2c1e" stroke-width="1.05" />
    <circle cx="32" cy="34" r="14.5" fill="none" stroke="#8a652d" stroke-width="0.75" stroke-dasharray="2 2.5" />
    <path d="M32 34 L32 22 L41 34 Z" fill="#dfa94f" opacity="0.85" stroke="#3d2c1e" stroke-width="0.95" stroke-linejoin="round" />
    <circle cx="32" cy="34" r="1.8" fill="#3d2c1e" />
    <g stroke="#3d2c1e" stroke-width="0.95" stroke-linecap="round">
      <line x1="32" y1="9.5" x2="32" y2="14" />
      <line x1="16" y1="18" x2="19" y2="21" />
      <line x1="48" y1="18" x2="45" y2="21" />
    </g>
  </svg>
{:else if kind === 'leaf'}
  <!-- Hoja grabada con nervaduras pinnadas -->
  <svg class="eco-svg eco-leaf" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M14 50 C14 26 30 12 52 12 C50 36 36 52 14 50 Z" fill="#7c9c64" opacity="0.84" stroke="#3d2c1e" stroke-width="1.05" stroke-linejoin="round" />
    <path d="M12 52 C24 40 36 28 49 15" stroke="#3d2c1e" stroke-width="1" stroke-linecap="round" fill="none" />
    <path d="M26 38 L22 27 M35 29 L31 19 M28 36 L39 38 M37 27 L46 29" stroke="#3d2c1e" stroke-width="0.65" stroke-linecap="round" opacity="0.7" />
  </svg>
{:else if kind === 'ladybug'}
  <svg class="eco-svg eco-ladybug" viewBox="0 0 64 64" aria-hidden="true">
    <ellipse cx="32" cy="37" rx="13" ry="11" fill="#ba4230" opacity="0.88" stroke="#3d2c1e" stroke-width="1.05" />
    <path d="M32 26 V48" stroke="#3d2c1e" stroke-width="0.95" />
    <circle cx="32" cy="25" r="5" fill="#3d2c1e" />
    <circle cx="26" cy="34" r="1.8" fill="#3d2c1e" />
    <circle cx="38" cy="35" r="2" fill="#3d2c1e" />
    <circle cx="27" cy="42" r="1.5" fill="#3d2c1e" />
    <circle cx="37" cy="42" r="1.7" fill="#3d2c1e" />
  </svg>
{:else if kind === 'worm'}
  <!-- Lombriz de grabado naturalista (anillos finos en tinta sepia) -->
  <svg class="eco-svg eco-worm" viewBox="0 0 72 48" aria-hidden="true">
    <path
      d="M8 31 C18 20 28 37 38 27 C48 18 56 30 64 24
         C56 35 48 23 38 32 C28 42 18 25 8 34 Z"
      fill="#cfa091"
      opacity="0.84"
      stroke="#3d2c1e"
      stroke-width="0.95"
      stroke-linejoin="round"
    />
    <path d="M15 28 L16 32 M23 29 L22 33 M31 32 L32 36 M41 25 L42 29 M50 24 L49 28 M57 25 L58 29" stroke="#3d2c1e" stroke-width="0.7" opacity="0.65" />
  </svg>
{:else if kind === 'beetle'}
  <!-- Escarabajo de suelo en grabado entomológico fino -->
  <svg class="eco-svg eco-beetle" viewBox="0 0 64 48" aria-hidden="true">
    <g stroke="#e6c48c" stroke-width="0.95" stroke-linecap="round" fill="none" opacity="0.82">
      <path d="M22 20 L14 14 M32 18 L30 11 M42 20 L48 14" />
      <path d="M22 32 L14 38 M32 34 L30 41 M42 32 L48 38" />
      <path d="M48 24 C53 20 57 20 59 22 M48 28 C53 32 57 32 59 30" />
    </g>
    <ellipse cx="32" cy="26" rx="13" ry="8.5" fill="#7c573a" stroke="#e6c48c" stroke-width="0.95" />
    <path d="M20 26 H44" stroke="#e6c48c" stroke-width="0.75" opacity="0.8" />
    <circle cx="45.5" cy="26" r="4.5" fill="#5e3e27" stroke="#e6c48c" stroke-width="0.9" />
  </svg>
{:else if kind === 'magnifier'}
  <svg class="eco-svg eco-magnifier" viewBox="0 0 64 64" aria-hidden="true">
    <circle cx="27" cy="27" r="14" fill="#e3eff1" opacity="0.85" stroke="#3d2c1e" stroke-width="1.1" />
    <path d="M37 37 L52 52" stroke="#3d2c1e" stroke-width="2.6" stroke-linecap="round" />
    <path d="M22 32 C23 25 28 21 34 22 C33 29 28 33 22 32 Z" fill="#7c9c64" stroke="#3d2c1e" stroke-width="0.85" />
  </svg>
{:else if kind === 'crown'}
  <svg class="eco-crown-svg" viewBox="0 0 320 92" aria-hidden="true">
    <path d="M160 92 V40" stroke="#3d2c1e" stroke-width="2" stroke-linecap="round" />
    <path d="M160 56 C148 34 150 14 160 4 C170 14 172 34 160 56 Z" fill="#5e7f4e" stroke="#3d2c1e" stroke-width="0.95" />
  </svg>
{:else if kind === 'branch-left'}
  <svg class="branch-arm-svg" viewBox="0 0 88 56" aria-hidden="true">
    <path d="M88 28 C60 28 34 28 6 28" stroke="#3d2c1e" stroke-width="1.5" fill="none" stroke-linecap="round" />
    <path d="M58 28 C46 12 28 8 16 14 C28 26 42 30 58 28 Z" fill={checked ? '#536e42' : '#7c9c64'} stroke="#3d2c1e" stroke-width="0.9" />
  </svg>
{:else if kind === 'branch-right'}
  <svg class="branch-arm-svg" viewBox="0 0 88 56" aria-hidden="true">
    <path d="M0 28 C28 28 54 28 82 28" stroke="#3d2c1e" stroke-width="1.5" fill="none" stroke-linecap="round" />
    <path d="M30 28 C42 12 60 8 72 14 C60 26 46 30 30 28 Z" fill={checked ? '#536e42' : '#7c9c64'} stroke="#3d2c1e" stroke-width="0.9" />
  </svg>
{:else}
  <!-- Lámina anatómica de raíces en grabado fino y aguada cálida, fusionada al cuello del tronco -->
  <svg class="eco-roots-svg" viewBox="0 0 760 162" aria-hidden="true">
    <!-- Raíz pivotante y primarias con formas cónicas orgánicas (sin contornos gruesos de caricatura) -->
    <g fill="#c99f68" stroke="#2b1b10" stroke-width="0.95" stroke-linejoin="round">
      <!-- Raíz central afilada -->
      <path d="M368 0 C372 42 374 96 380 148 C386 96 388 42 392 0 Z" />
      <!-- Raíz lateral superior izquierda -->
      <path d="M362 0 C298 18 220 30 118 60 C222 36 302 26 368 12 Z" />
      <!-- Raíz media izquierda -->
      <path d="M368 16 C310 48 256 82 196 132 C260 88 316 58 374 28 Z" />
      <!-- Raíz inferior izquierda -->
      <path d="M374 54 C342 86 316 114 286 150 C320 118 348 92 378 64 Z" />
      <!-- Raíz lateral superior derecha -->
      <path d="M398 0 C462 18 540 30 642 60 C538 36 458 26 392 12 Z" />
      <!-- Raíz media derecha -->
      <path d="M392 16 C450 48 504 82 564 132 C500 88 444 58 386 28 Z" />
      <!-- Raíz inferior derecha -->
      <path d="M386 54 C418 86 444 114 474 150 C440 118 412 92 382 64 Z" />
    </g>

    <!-- Cuello de corteza continuo con el tronco superior (#7c573a y #9a714f) -->
    <path
      d="M332 0 L428 0 C412 18 398 30 390 46 L370 46 C362 30 348 18 332 0 Z"
      fill="#7c573a"
      stroke="#2b1b10"
      stroke-width="1"
      stroke-linejoin="round"
    />
    <path d="M342 0 L374 0 L376 38 C366 24 354 12 342 0 Z" fill="#9a714f" opacity="0.72" />

    <!-- Raicillas secundarias y pelos radiculares finos en tinta clara -->
    <g stroke="#dfbc88" stroke-linecap="round" fill="none" opacity="0.88">
      <path d="M254 32 C210 54 170 78 122 108" stroke-width="2.2" />
      <path d="M188 46 C138 56 90 68 40 82" stroke-width="1.5" />
      <path d="M276 80 C236 96 196 112 152 126" stroke-width="1.4" />
      <path d="M334 104 C312 122 288 138 258 156" stroke-width="1.15" />

      <path d="M506 32 C550 54 590 78 638 108" stroke-width="2.2" />
      <path d="M572 46 C622 56 670 68 720 82" stroke-width="1.5" />
      <path d="M484 80 C524 96 564 112 608 126" stroke-width="1.4" />
      <path d="M426 104 C448 122 472 138 502 156" stroke-width="1.15" />

      <!-- Micelio / pelos radiculares delicados -->
      <path d="M196 132 C176 146 164 154 152 160 M564 132 C584 146 596 154 608 160" stroke-width="1" stroke-dasharray="2.5 3" />
      <path d="M380 146 C372 153 366 158 358 162 M380 146 C388 153 394 158 402 162" stroke-width="1.1" />
    </g>

    <!-- Guijarros de suelo grabados -->
    <g fill="#6d4c33" stroke="#2b1b10" stroke-width="0.85">
      <ellipse cx="164" cy="84" rx="9" ry="5" transform="rotate(-14 164 84)" />
      <ellipse cx="596" cy="88" rx="10" ry="5.5" transform="rotate(12 596 88)" />
      <ellipse cx="322" cy="134" rx="6.5" ry="3.8" transform="rotate(-8 322 134)" />
      <ellipse cx="446" cy="128" rx="7" ry="4.2" transform="rotate(18 446 128)" />
    </g>
  </svg>
{/if}

<style>
  .eco-svg {
    display: block;
    width: 44px;
    height: 44px;
    flex: none;
  }
  .eco-crown-svg {
    display: block;
    width: 100%;
    max-width: 300px;
    height: auto;
    margin: 0 auto;
  }
  .branch-arm-svg {
    display: block;
    width: 76px;
    height: 48px;
    flex: none;
  }
  .eco-roots-svg {
    display: block;
    width: 100%;
    max-width: 920px;
    height: auto;
    margin: 0 auto;
  }
</style>
