<!-- Escenario botánico ilustrado estilo grabado: insectos naturalistas y pradera en aguada (sin degradados) -->
<div class="sky-decor" aria-hidden="true">
  <!-- Mariposa en grabado naturalista fino -->
  <svg class="sky-butterfly" viewBox="0 0 72 60">
    <g transform="translate(36 30)" stroke="#3d2c1e" stroke-linejoin="round">
      <path d="M0 0 C-20 -22 -32 -10 -22 3 C-14 11 -5 8 0 0 Z" fill="#dfa94f" opacity="0.82" stroke-width="0.95" />
      <path d="M0 0 C20 -22 32 -10 22 3 C14 11 5 8 0 0 Z" fill="#ebd07a" opacity="0.82" stroke-width="0.95" />
      <path d="M0 3 C-14 20 -24 17 -16 5 C-11 0 -3 0 0 3 Z" fill="#c9863c" opacity="0.78" stroke-width="0.9" />
      <path d="M0 3 C14 20 24 17 16 5 C11 0 3 0 0 3 Z" fill="#dfa94f" opacity="0.78" stroke-width="0.9" />
      <path d="M-2 -1 L-18 -8 M2 -1 L18 -8 M-2 2 L-14 10 M2 2 L14 10" stroke-width="0.55" opacity="0.55" />
      <ellipse cx="0" cy="1" rx="1.6" ry="9" fill="#3d2c1e" stroke="none" />
      <path d="M-1 -7 C-5 -14 -9 -16 -12 -14 M1 -7 C5 -14 9 -16 12 -14" stroke-width="0.85" fill="none" stroke-linecap="round" />
    </g>
  </svg>

  <!-- Libélula en grabado fino -->
  <svg class="sky-dragonfly" viewBox="0 0 76 52">
    <g transform="translate(38 26) rotate(-18)" stroke="#3d2c1e">
      <ellipse cx="-14" cy="-6" rx="15" ry="3.8" transform="rotate(-12 -14 -6)" fill="#e3eff1" opacity="0.72" stroke-width="0.8" />
      <ellipse cx="14" cy="-6" rx="15" ry="3.8" transform="rotate(12 14 -6)" fill="#e3eff1" opacity="0.72" stroke-width="0.8" />
      <ellipse cx="-12" cy="2" rx="12" ry="3" transform="rotate(14 -12 2)" fill="#d1e3e8" opacity="0.68" stroke-width="0.75" />
      <ellipse cx="12" cy="2" rx="12" ry="3" transform="rotate(-14 12 2)" fill="#d1e3e8" opacity="0.68" stroke-width="0.75" />
      <line x1="0" y1="-12" x2="0" y2="18" stroke="#285d6b" stroke-width="2" stroke-linecap="round" />
      <circle cx="0" cy="-12" r="2.4" fill="#285d6b" stroke-width="0.75" />
    </g>
  </svg>

  <!-- Pradera botánica en aguada suave y trazos finos -->
  <svg class="sky-hills" viewBox="0 0 1000 130" preserveAspectRatio="none">
    <path
      d="M0 130 L0 88 C140 56 260 78 390 68 C520 58 610 30 750 56 C850 74 930 50 1000 70 L1000 130 Z"
      fill="#dfe6d2"
      opacity="0.72"
      stroke="#9eb089"
      stroke-width="0.9"
    />
    <path
      d="M0 130 L0 106 C160 86 300 100 460 90 C620 80 760 98 890 86 C945 80 975 84 1000 90 L1000 130 Z"
      fill="#ccd8b9"
      opacity="0.76"
      stroke="#859b6d"
      stroke-width="0.95"
    />
    <g stroke="#5e7f4e" stroke-width="1.15" stroke-linecap="round" fill="none" opacity="0.75">
      <path d="M64 114 C60 102 56 96 50 92 M70 114 C72 102 76 95 82 92" />
      <path d="M236 106 C232 96 228 90 222 87 M242 106 C244 96 248 90 254 88" />
      <path d="M754 102 C750 92 746 86 740 83 M760 102 C762 92 766 86 772 84" />
      <path d="M918 98 C914 88 910 82 904 79 M924 98 C926 88 930 82 936 80" />
    </g>
    <g stroke="#3d2c1e" stroke-width="0.6" opacity="0.82">
      <circle cx="146" cy="96" r="3.2" fill="#ebd07a" />
      <circle cx="322" cy="94" r="2.8" fill="#fffdf7" />
      <circle cx="668" cy="88" r="3.2" fill="#cf7f66" />
      <circle cx="842" cy="94" r="2.8" fill="#ebd07a" />
    </g>
  </svg>
</div>

<style>
  .sky-decor {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
  }
  .sky-butterfly {
    position: absolute;
    bottom: 106px;
    left: 22px;
    width: 44px;
    opacity: 0.88;
  }
  .sky-dragonfly {
    position: absolute;
    bottom: 118px;
    right: 24px;
    width: 50px;
    opacity: 0.85;
  }
  .sky-hills {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -2px;
    width: 100%;
    height: 112px;
  }
  @media (max-width: 700px) {
    .sky-butterfly,
    .sky-dragonfly {
      display: none;
    }
  }
</style>
