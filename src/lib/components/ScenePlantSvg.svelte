<script lang="ts">
  interface Point {
    x: number;
    y: number;
  }

  let {
    stepCount = 1,
    targets = []
  }: {
    stepCount?: number;
    targets?: Point[];
  } = $props();

  const count = $derived(Math.max(1, Math.min(4, stepCount)));

  const FALLBACK_TARGETS: Point[] = [
    { x: 224, y: 128 },
    { x: 696, y: 128 },
    { x: 224, y: 274 },
    { x: 696, y: 274 }
  ];

  // Punto de nacimiento en el tronco para cada rama (0: izq sup, 1: der sup, 2: izq inf, 3: der inf)
  const TRUNK_ANCHORS: { x: number; y: number; side: 'left' | 'right'; width: number }[] = [
    { x: 452, y: 162, side: 'left', width: 5.5 },
    { x: 468, y: 166, side: 'right', width: 5.5 },
    { x: 450, y: 294, side: 'left', width: 5 },
    { x: 470, y: 302, side: 'right', width: 5 }
  ];

  function quadPoint(p0: Point, p1: Point, p2: Point, t: number): Point {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
      y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
    };
  }

  function quadAngle(p0: Point, p1: Point, p2: Point, t: number): number {
    const dx = 2 * (1 - t) * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
    const dy = 2 * (1 - t) * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  }

  /** Construye geometría orgánica (rama cónica, nervadura y puntos de hojas) desde el tronco hasta el ojal */
  const branches = $derived.by(() => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const anchor = TRUNK_ANCHORS[i];
      const target = targets[i] ?? FALLBACK_TARGETS[i];
      // Limitar suavemente el rango vertical de nacimiento en el tronco para que la curva siempre sea natural
      const startY = Math.max(108, Math.min(350, anchor.y * 0.55 + target.y * 0.45));
      const p0: Point = { x: anchor.x, y: startY };
      const p2: Point = { x: target.x, y: target.y };
      // Punto de control elevado suavemente para dar arco botánico natural
      const p1: Point = {
        x: p0.x + (p2.x - p0.x) * 0.45,
        y: Math.min(p0.y, p2.y) - 18
      };

      const w0 = anchor.width;
      const w2 = 1.4;
      const topPath = `M${p0.x} ${p0.y - w0} Q${p1.x} ${p1.y - w0 * 0.52} ${p2.x} ${p2.y - w2}`;
      const botPath = `L${p2.x} ${p2.y + w2} Q${p1.x} ${p1.y + w0 * 0.52} ${p0.x} ${p0.y + w0} Z`;

      const leafA = quadPoint(p0, p1, p2, 0.28);
      const leafB = quadPoint(p0, p1, p2, 0.46);
      const angleA = quadAngle(p0, p1, p2, 0.28);
      const angleB = quadAngle(p0, p1, p2, 0.46);
      const berryPt = quadPoint(p0, p1, p2, 0.22);

      out.push({
        idx: i,
        side: anchor.side,
        fillPath: `${topPath} ${botPath}`,
        centerPath: `M${p0.x} ${p0.y} Q${p1.x} ${p1.y} ${p2.x} ${p2.y}`,
        tip: p2,
        leafA,
        leafB,
        angleA,
        angleB,
        berryPt
      });
    }
    return out;
  });
</script>

<svg
  class="scene-plant-svg"
  viewBox="0 0 920 430"
  preserveAspectRatio="xMidYMax meet"
  aria-hidden="true"
>
  <defs>
    <pattern id="engHatchDiag" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
      <line x1="0" y1="0" x2="0" y2="5" stroke="#3d2c1e" stroke-width="0.65" opacity="0.28" />
    </pattern>
    <pattern id="engCrossHatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
      <line x1="0" y1="0" x2="0" y2="6" stroke="#3d2c1e" stroke-width="0.55" opacity="0.2" />
      <line x1="0" y1="0" x2="6" y2="0" stroke="#3d2c1e" stroke-width="0.45" opacity="0.14" />
    </pattern>
  </defs>

  <!-- Aguada suave de acuarela detrás de la copa -->
  <g class="watercolor-backdrop" opacity="0.34">
    <ellipse cx="460" cy="158" rx="146" ry="96" fill="#cdd9bc" />
    <ellipse cx="388" cy="196" rx="82" ry="52" fill="#dce4cb" />
    <ellipse cx="532" cy="200" rx="84" ry="50" fill="#dce4cb" />
  </g>

  <!-- Follaje trasero en aguada salvia -->
  <g class="canopy-back" stroke="#3d2c1e" stroke-width="0.8" stroke-linejoin="round">
    <path d="M456 126 C410 88 362 70 326 80 C350 112 396 134 456 126 Z" fill="#4f6e49" opacity="0.66" />
    <path d="M464 126 C510 88 558 70 594 80 C570 112 524 134 464 126 Z" fill="#4f6e49" opacity="0.66" />
    <path d="M454 208 C402 188 358 188 322 208 C364 226 410 228 454 208 Z" fill="#5e7d53" opacity="0.6" />
    <path d="M466 208 C518 188 562 188 598 208 C556 226 510 228 466 208 Z" fill="#5e7d53" opacity="0.6" />
  </g>

  <!-- RAMAS DINÁMICAS: crecen desde el tronco apuntando exactamente al ojal de cada etiqueta -->
  <g class="extended-branches" stroke-linejoin="round" stroke-linecap="round">
    {#each branches as b (b.idx)}
      {@const isLeft = b.side === 'left'}
      <g class="branch-group">
        <!-- Cuerpo cónico de la rama -->
        <path d={b.fillPath} fill="#7c573a" stroke="#3d2c1e" stroke-width="0.95" />
        <path d={b.centerPath} stroke="#3d2c1e" stroke-width="0.55" fill="none" opacity="0.45" />

        <!-- Hoja superior siguiendo el ángulo real de la rama -->
        <g transform={`translate(${b.leafA.x} ${b.leafA.y}) rotate(${isLeft ? b.angleA - 180 : b.angleA})`}>
          <path
            d={isLeft
              ? 'M0 0 C-18 -34 -52 -46 -76 -36 C-54 -10 -24 6 0 0 Z'
              : 'M0 0 C18 -34 52 -46 76 -36 C54 -10 24 6 0 0 Z'}
            fill={b.idx % 2 === 0 ? '#7c9c64' : '#688856'}
            opacity="0.88"
            stroke="#3d2c1e"
            stroke-width="0.95"
          />
          <path
            d={isLeft ? 'M-4 -2 C-26 -16 -48 -28 -71 -35' : 'M4 -2 C26 -16 48 -28 71 -35'}
            stroke="#3d2c1e"
            stroke-width="0.7"
            fill="none"
          />
          <!-- Mariquita en la hoja de la rama 3 -->
          {#if b.idx === 2}
            <g transform="translate(-44 -20) rotate(-20) scale(0.82)">
              <ellipse cx="0" cy="0" rx="6.5" ry="5.2" fill="#ba4230" stroke="#3d2c1e" stroke-width="0.95" />
              <path d="M0 -5.2 V5.2" stroke="#3d2c1e" stroke-width="0.8" />
              <circle cx="0" cy="-6" r="2.6" fill="#3d2c1e" />
              <circle cx="-2.5" cy="-0.8" r="1" fill="#3d2c1e" />
              <circle cx="2.5" cy="0.5" r="1.1" fill="#3d2c1e" />
              <circle cx="-2" cy="2.6" r="0.9" fill="#3d2c1e" />
            </g>
          {/if}
        </g>

        <!-- Hoja inferior colgando del punto medio de la rama -->
        <g transform={`translate(${b.leafB.x} ${b.leafB.y}) rotate(${isLeft ? b.angleB - 180 : b.angleB})`}>
          <path
            d={isLeft
              ? 'M0 2 C-22 22 -34 44 -30 62 C-10 46 6 22 0 2 Z'
              : 'M0 2 C22 22 34 44 30 62 C10 46 -6 22 0 2 Z'}
            fill={b.idx % 2 === 0 ? '#5e7f4e' : '#82a169'}
            opacity="0.86"
            stroke="#3d2c1e"
            stroke-width="0.95"
          />
          <path
            d={isLeft ? 'M-2 6 C-12 24 -22 40 -28 56' : 'M2 6 C12 24 22 40 28 56'}
            stroke="#3d2c1e"
            stroke-width="0.65"
            fill="none"
          />
        </g>

        <!-- Racimo de bayas colgando de la rama 2 -->
        {#if b.idx === 1}
          <g transform={`translate(${b.berryPt.x} ${b.berryPt.y})`}>
            <path d="M0 2 C2 18 0 30 -3 40" stroke="#3d2c1e" stroke-width="1" fill="none" />
            <path d="M1 14 C10 22 16 28 18 36" stroke="#3d2c1e" stroke-width="0.9" fill="none" />
            <circle cx="-3" cy="48" r="8.5" fill="#bc5237" opacity="0.9" stroke="#3d2c1e" stroke-width="0.95" />
            <circle cx="18" cy="42" r="7" fill="#ce6b49" opacity="0.9" stroke="#3d2c1e" stroke-width="0.95" />
            <circle cx="8" cy="58" r="6.2" fill="#a44128" opacity="0.9" stroke="#3d2c1e" stroke-width="0.95" />
            <path d="M-5 56 L-3 59 L-1 56 M16 49 L18 51.5 L20 49" stroke="#3d2c1e" stroke-width="0.8" fill="none" />
            <path d="M-7 44 A4 4 0 0 1 -3 42" stroke="#fffaf0" stroke-width="1.3" opacity="0.7" fill="none" />
          </g>
        {/if}

        <!-- Nudo de cordel exactamente en el ojal de la etiqueta -->
        <g transform={`translate(${b.tip.x} ${b.tip.y})`} stroke="#3d2c1e" stroke-width="0.85">
          <ellipse cx="0" cy="0" rx="3.4" ry="4.4" fill="#c9a87c" />
          <line x1="-2.2" y1="-3.5" x2="2.2" y2="3.5" stroke-width="0.7" />
        </g>
      </g>
    {/each}
  </g>

  <!-- Tronco principal en grabado botánico -->
  <g class="tree-trunk">
    <path
      d="M449 92
         C447 154 451 220 445 288
         C441 342 429 392 406 430
         L514 430
         C491 392 479 342 475 288
         C469 220 473 154 471 92 Z"
      fill="#7c573a"
      stroke="#3d2c1e"
      stroke-width="1.15"
      stroke-linejoin="round"
    />
    <path
      d="M451 100
         C449 160 452 224 447 290
         C443 342 434 388 416 429
         L446 429
         C454 386 458 340 460 288
         C461 222 460 160 460 100 Z"
      fill="#9a714f"
      opacity="0.72"
    />
    <path
      d="M460 100
         C461 160 464 222 466 288
         C469 340 478 386 498 429
         L512 429
         C490 390 479 342 475 288
         C469 220 473 154 471 100 Z"
      fill="url(#engCrossHatch)"
    />
    <g stroke="#3d2c1e" stroke-width="0.75" fill="none" stroke-linecap="round" opacity="0.65">
      <path d="M454 128 C452 172 456 212 452 254" />
      <path d="M460 112 C459 148 462 184 460 218" opacity="0.45" />
      <path d="M466 158 C469 198 466 242 470 286" />
      <path d="M450 298 C447 340 440 382 428 420" />
      <path d="M468 318 C472 354 480 390 494 422" />
      <ellipse cx="459" cy="330" rx="4.2" ry="8" fill="#5e3e27" opacity="0.75" />
      <ellipse cx="459" cy="330" rx="1.6" ry="3.4" />
    </g>
    <path
      d="M412 429 C420 414 434 409 444 416 C452 407 466 407 474 417 C486 410 498 416 508 429 Z"
      fill="#6f8f54"
      opacity="0.88"
      stroke="#3d2c1e"
      stroke-width="0.85"
      stroke-linejoin="round"
    />
  </g>

  <!-- Copa superior con hojas nervadas, flores botánicas y abeja -->
  <g class="foliage-crown" stroke="#3d2c1e" stroke-linejoin="round">
    <path d="M460 100 C442 62 444 26 460 6 C476 26 478 62 460 100 Z" fill="#5e7f4e" opacity="0.9" stroke-width="1" />
    <path d="M460 96 V12" stroke-width="0.75" fill="none" />
    <path d="M460 68 L450 54 M460 50 L451 38 M460 68 L470 54 M460 50 L469 38" stroke-width="0.55" opacity="0.65" />

    <path d="M458 104 C416 88 392 54 398 24 C428 40 448 70 458 104 Z" fill="#7c9c64" opacity="0.88" stroke-width="1" />
    <path d="M454 98 C428 78 410 56 400 32" stroke-width="0.75" fill="none" />

    <path d="M462 104 C504 88 528 54 522 24 C492 40 472 70 462 104 Z" fill="#688856" opacity="0.88" stroke-width="1" />
    <path d="M466 98 C492 78 510 56 520 32" stroke-width="0.75" fill="none" />

    <g transform="translate(414 58)" stroke-width="0.85">
      <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.8" fill="#ebd07a" opacity="0.92" />
      <ellipse cx="9" cy="-3" rx="4.8" ry="7.8" transform="rotate(72 9 -3)" fill="#ebd07a" opacity="0.92" />
      <ellipse cx="5.5" cy="7.5" rx="4.8" ry="7.8" transform="rotate(144 5.5 7.5)" fill="#ebd07a" opacity="0.92" />
      <ellipse cx="-5.5" cy="7.5" rx="4.8" ry="7.8" transform="rotate(-144 -5.5 7.5)" fill="#ebd07a" opacity="0.92" />
      <ellipse cx="-9" cy="-3" rx="4.8" ry="7.8" transform="rotate(-72 -9 -3)" fill="#ebd07a" opacity="0.92" />
      <circle cx="0" cy="0" r="4.2" fill="#a8502e" />
    </g>

    <g transform="translate(506 64) scale(0.86)" stroke-width="0.9">
      <ellipse cx="0" cy="-9.5" rx="4.8" ry="7.8" fill="#faf2e1" />
      <ellipse cx="9" cy="-3" rx="4.8" ry="7.8" transform="rotate(72 9 -3)" fill="#faf2e1" />
      <ellipse cx="5.5" cy="7.5" rx="4.8" ry="7.8" transform="rotate(144 5.5 7.5)" fill="#faf2e1" />
      <ellipse cx="-5.5" cy="7.5" rx="4.8" ry="7.8" transform="rotate(-144 -5.5 7.5)" fill="#faf2e1" />
      <ellipse cx="-9" cy="-3" rx="4.8" ry="7.8" transform="rotate(-72 -9 -3)" fill="#faf2e1" />
      <circle cx="0" cy="0" r="4" fill="#d99a3a" />
    </g>

    <g class="bee-flight" transform="translate(546 46) rotate(-14) scale(0.84)" stroke-width="0.9">
      <path d="M-24 14 C-16 8 -10 10 -4 4" stroke="#8a7258" stroke-width="0.8" stroke-dasharray="2 3.5" fill="none" />
      <ellipse cx="-2.5" cy="-6.5" rx="5.8" ry="3" transform="rotate(-22 -2.5 -6.5)" fill="#fffdf7" opacity="0.82" />
      <ellipse cx="2.5" cy="-6.5" rx="4.8" ry="2.6" transform="rotate(22 2.5 -6.5)" fill="#fffdf7" opacity="0.78" />
      <ellipse cx="0" cy="0" rx="7.8" ry="4.8" fill="#e5b44c" />
      <path d="M-3 -4.6 V4.6 M1.8 -4.6 V4.6" stroke-width="1.5" />
    </g>
  </g>

  <!-- Hongos, hierbas y margaritas en la base -->
  <g class="scene-base" stroke="#3d2c1e" stroke-linecap="round" stroke-linejoin="round">
    <g transform="translate(384 412)">
      <path d="M-2.2 18 V6 H2.2 V18 Z" fill="#f3e6ce" stroke-width="0.85" />
      <path d="M-10.5 7 C-9.5 -4 9.5 -4 10.5 7 Z" fill="#bf6240" opacity="0.9" stroke-width="0.9" />
      <circle cx="-3.5" cy="2" r="1.1" fill="#fffaf0" stroke="none" />
      <circle cx="3.5" cy="1" r="1" fill="#fffaf0" stroke="none" />
    </g>
    <g transform="translate(368 419) scale(0.72)">
      <path d="M-2.2 16 V6 H2.2 V16 Z" fill="#f3e6ce" stroke-width="0.95" />
      <path d="M-9.5 7 C-8.5 -3 8.5 -3 9.5 7 Z" fill="#cf7f50" opacity="0.9" stroke-width="1" />
    </g>
    <path d="M402 430 C394 410 384 398 372 392" stroke="#4f6e49" stroke-width="1.6" fill="none" />
    <path d="M518 430 C526 410 536 398 548 392" stroke="#4f6e49" stroke-width="1.6" fill="none" />
    <path d="M530 430 C540 416 552 408 566 404" stroke="#688856" stroke-width="1.3" fill="none" />
    <g transform="translate(548 396)" stroke-width="0.65">
      <circle cx="0" cy="-4" r="2.6" fill="#fffdf7" />
      <circle cx="3.8" cy="-1.1" r="2.6" fill="#fffdf7" />
      <circle cx="2.3" cy="3.2" r="2.6" fill="#fffdf7" />
      <circle cx="-2.3" cy="3.2" r="2.6" fill="#fffdf7" />
      <circle cx="-3.8" cy="-1.1" r="2.6" fill="#fffdf7" />
      <circle cx="0" cy="0" r="1.9" fill="#d99a3a" stroke="none" />
    </g>
  </g>
</svg>

<style>
  .scene-plant-svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    pointer-events: none;
  }
</style>
