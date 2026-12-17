export type AoiId =
  | 'topbar'
  | 'herbario'
  | 'lamina'
  | 'lamina-head'
  | 'lamina-prompt'
  | 'lamina-answer'
  | 'lamina-details'
  | 'lamina-candidates'
  | 'lamina-actions'
  | 'lamina-refine'
  | 'barra-cultivo'
  | 'modal'
  | 'fuera';

export interface AoiDefinition {
  id: Exclude<AoiId, 'modal' | 'fuera'>;
  label: string;
  description: string;
}

export const REGISTERED_AOIS: AoiDefinition[] = [
  {
    id: 'topbar',
    label: 'Barra superior',
    description: 'Navegación, migas de pan y acciones globales (Buscar, Glosario, Mapa)'
  },
  {
    id: 'herbario',
    label: 'Panel Herbario',
    description: 'Lista lateral de respuestas, ramas, buscador local y fijadas'
  },
  {
    id: 'lamina',
    label: 'Lámina de respuesta',
    description: 'Contenedor principal; fallback de márgenes y zonas sin sub-área'
  },
  {
    id: 'lamina-head',
    label: 'Cabecera de la lámina',
    description: 'Título, estado, fijar y acciones de la respuesta'
  },
  {
    id: 'lamina-prompt',
    label: 'Tu mensaje',
    description: 'Consulta original, texto completo e imagen adjunta'
  },
  {
    id: 'lamina-answer',
    label: 'Respuesta',
    description: 'Síntesis y explicación principal'
  },
  {
    id: 'lamina-details',
    label: 'Detalles y observaciones',
    description: 'Lo observado en la foto y secciones desplegables'
  },
  {
    id: 'lamina-candidates',
    label: 'Plantas candidatas',
    description: 'Candidatas, comparación y notas de seguridad'
  },
  {
    id: 'lamina-actions',
    label: 'Qué hacer y cuidado',
    description: 'Acciones, datos de cuidado y supuestos críticos'
  },
  {
    id: 'lamina-refine',
    label: 'Afina y procedencia',
    description: 'Preguntas de refinamiento y enlaces de procedencia'
  },
  {
    id: 'barra-cultivo',
    label: 'Barra de cultivo',
    description: 'Entrada de consulta, adjunto de imagen y supuestos críticos'
  }
];

export interface GazeSample {
  /** Timestamp en ms desde el inicio de la sesión */
  t: number;
  /** Coordenada X en píxeles del viewport */
  x: number;
  /** Coordenada Y en píxeles del viewport */
  y: number;
  /** Coordenada X normalizada [0..1] */
  nx: number;
  /** Coordenada Y normalizada [0..1] */
  ny: number;
  /** Área de interés detectada bajo la mirada */
  aoi: AoiId;
}

export interface Fixation {
  id: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  aoi: AoiId;
  sampleCount: number;
}

export type AttentionLevel = 'alta' | 'media' | 'baja' | 'ignorada';

export interface AoiMetrics {
  id: AoiId;
  label: string;
  dwellMs: number;
  attentionPct: number;
  fixationCount: number;
  sampleCount: number;
  /** Tiempo hasta la primera fijación en ms (null si nunca se fijó) */
  ttffMs: number | null;
  level: AttentionLevel;
}

export interface GazeSessionReport {
  version: '1.1';
  filename: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  viewport: {
    width: number;
    height: number;
  };
  route: string;
  calibrated: boolean;
  cursorAssistEnabled: boolean;
  calibrationAccuracyPct: number | null;
  calibrationErrorPx: number | null;
  calibrationErrorPctDiagonal: number | null;
  calibrationWorstErrorPx: number | null;
  summary: {
    totalSamples: number;
    totalFixations: number;
    totalDwellMs: number;
    mostFocusedAoi: AoiId | null;
    ignoredAois: AoiId[];
    lowAttentionAois: AoiId[];
  };
  aois: AoiMetrics[];
  fixations: Fixation[];
  samples: GazeSample[];
}

export type GazeFileSource = 'study' | 'saved';

export interface SavedGazeFile {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  source?: GazeFileSource;
}

export interface ReplayCheckpoint {
  id: string;
  /** Timestamp en ms dentro de la sesión */
  t: number;
  label: string;
}

export function formatGazeFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `gaze-${y}-${m}-${d}_${hh}-${mm}-${ss}.json`;
}
