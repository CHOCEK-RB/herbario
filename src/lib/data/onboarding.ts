import type { Brief } from '../types';

export type DoorId = 'problema' | 'elegir' | 'cuidar' | 'regalo';

export interface GuideOption {
  id: string;
  label: string;
  /** Fragmento natural que se integra al prompt. */
  phrase: string;
  /** Campos estructurados que se cargan en app.brief. */
  brief?: Partial<Brief>;
}

export interface GuideStep {
  id: string;
  tabLabel: string;
  question: string;
  help: string;
  options: GuideOption[];
  customPlaceholder?: string;
}

export interface DoorGuide {
  id: DoorId;
  title: string;
  text: string;
  goal: NonNullable<Brief['goal']>;
  fallbackPrompt: string;
  baseBrief: Partial<Brief>;
  closingQuestion: string;
  steps: GuideStep[];
}

export const DOOR_GUIDES: DoorGuide[] = [
  {
    id: 'problema',
    title: 'Resolver un problema',
    text: 'Hoja amarilla, bichos o tierra húmeda. Probamos un solo cambio seguro.',
    goal: 'diagnosticar',
    fallbackPrompt: 'Mi planta tiene hojas amarillas y no sé qué cambio seguro probar primero.',
    baseBrief: { goal: 'diagnosticar' },
    closingQuestion: '¿Es normal, urgente o qué cambio seguro pruebo primero?',
    steps: [
      {
        id: 'sintoma',
        tabLabel: '1. Qué ves',
        question: '¿Qué notas en la planta y qué tan extendido está?',
        help: 'Esto ayuda a saber si es normal, si hay que actuar hoy o probar un cambio suave.',
        options: [
          {
            id: 'una_hoja',
            label: 'Solo una hoja vieja de abajo está amarilla',
            phrase: 'solo tiene una hoja vieja amarilla abajo',
            brief: { urgency: 'normal' }
          },
          {
            id: 'varias_hojas',
            label: 'Varias hojas amarillas o con manchas',
            phrase: 'tiene varias hojas amarillas o con manchas',
            brief: { urgency: 'varias' }
          },
          {
            id: 'bichos',
            label: 'Veo bichos, puntitos o telarañas debajo de las hojas',
            phrase: 'tiene bichos o manchas debajo de las hojas',
            brief: { urgency: 'varias' }
          },
          {
            id: 'urgente',
            label: 'Tallo blando, tierra con mal olor o muchos bichos',
            phrase: 'tiene el tallo blando, mal olor en la tierra o muchos bichos',
            brief: { urgency: 'grave' }
          }
        ],
        customPlaceholder: 'O describe otro síntoma o el nombre de tu planta…'
      },
      {
        id: 'tierra',
        tabLabel: '2. Tierra y maceta',
        question: 'Al meter el dedo en la tierra, ¿cómo la sientes?',
        help: 'Sentir la tierra y revisar si queda agua en el plato descarta la causa más común.',
        options: [
          {
            id: 'seca',
            label: 'Seca al tacto',
            phrase: 'la tierra está seca al meter el dedo',
            brief: { soil: 'seca' }
          },
          {
            id: 'humeda',
            label: 'Húmeda o con agua acumulada en el plato',
            phrase: 'la tierra sigue húmeda o queda agua en el plato',
            brief: { soil: 'humeda', drainage: 'no' }
          },
          {
            id: 'mal_olor',
            label: 'Muy mojada y huele mal',
            phrase: 'la tierra está encharcada y huele mal',
            brief: { soil: 'mal_olor', urgency: 'grave' }
          },
          {
            id: 'no_revise',
            label: 'Aún no la revisé',
            phrase: 'aún no revisé cómo está la tierra'
          }
        ]
      },
      {
        id: 'antes',
        tabLabel: '3. Qué pasó antes',
        question: '¿Qué pasó con la planta en las últimas semanas?',
        help: 'Recordar el último riego o un cambio reciente evita tocar cosas innecesarias.',
        options: [
          {
            id: 'riego_seguido',
            label: 'La regué hace poco o la riego cada pocos días',
            phrase: 'la regué hace poco',
            brief: { water: 'alto', since: 'menos_semana' }
          },
          {
            id: 'movi_aire',
            label: 'La moví de lugar o le da aire acondicionado / calefacción',
            phrase: 'la moví de lugar o le da corriente de aire o calefacción',
            brief: { drafts: 'si' }
          },
          {
            id: 'abono_maceta',
            label: 'La aboné o la cambié de maceta hace poco',
            phrase: 'la aboné o cambié de maceta hace poco',
            brief: { recent: 'trasplante' }
          },
          {
            id: 'nada',
            label: 'Nada distinto, sigue en su mismo lugar',
            phrase: 'no la aboné ni la cambié de lugar',
            brief: { recent: 'nada' }
          }
        ]
      }
    ]
  },
  {
    id: 'elegir',
    title: 'Elegir una planta',
    text: 'Según tu luz, espacio, si hay mascotas o niños y cada cuánto riegas.',
    goal: 'elegir',
    fallbackPrompt: 'Quiero elegir una planta de interior adecuada para mi casa y mi rutina.',
    baseBrief: { goal: 'elegir' },
    closingQuestion: '¿Qué plantas seguras y fáciles me recomiendas?',
    steps: [
      {
        id: 'luz',
        tabLabel: '1. Luz del lugar',
        question: '¿Cuánta luz llega al sitio donde irá la planta?',
        help: 'Fíjate si entra sol directo o si cortinas y muebles tapan la claridad.',
        options: [
          {
            id: 'poca',
            label: 'Poca luz (interior o lejos de la ventana)',
            phrase: 'el lugar tiene poca luz',
            brief: { light: 'poca' }
          },
          {
            id: 'indirecta',
            label: 'Luz indirecta (cerca de una ventana o con cortina)',
            phrase: 'recibe luz indirecta cerca de una ventana',
            brief: { light: 'indirecta' }
          },
          {
            id: 'sol',
            label: 'Sol directo varias horas al día',
            phrase: 'le da sol directo varias horas',
            brief: { light: 'sol' }
          }
        ]
      },
      {
        id: 'convivencia',
        tabLabel: '2. Convivencia',
        question: '¿Hay mascotas o niños pequeños en casa?',
        help: 'Si los hay, descartamos primero las plantas tóxicas.',
        options: [
          {
            id: 'si_mascotas',
            label: 'Sí, hay mascotas o niños (necesito opciones seguras)',
            phrase: 'hay mascotas o niños en casa y necesito plantas no tóxicas',
            brief: { pets: 'mascotas' }
          },
          {
            id: 'no_mascotas',
            label: 'No hay mascotas ni niños pequeños',
            phrase: 'no hay mascotas ni niños pequeños',
            brief: { pets: 'sin_mascotas' }
          }
        ]
      },
      {
        id: 'rutina',
        tabLabel: '3. Espacio y tiempo',
        question: '¿Cuánto espacio tienes y cada cuánto recuerdas regar?',
        help: 'Buscamos una planta que sobreviva con tu rutina real.',
        options: [
          {
            id: 'pequeno_bajo',
            label: 'Poco espacio y riego cuando me acuerdo (cada 2 semanas)',
            phrase: 'tengo poco espacio y suelo regar cada 2 semanas o cuando me acuerdo',
            brief: { space: 'pequeno', water: 'bajo' }
          },
          {
            id: 'pequeno_medio',
            label: 'Poco espacio y puedo revisar una vez por semana',
            phrase: 'tengo poco espacio y puedo revisarla una vez por semana',
            brief: { space: 'pequeno', water: 'medio' }
          },
          {
            id: 'amplio_viaje',
            label: 'Espacio amplio, pero a veces viajo varios días',
            phrase: 'tengo espacio amplio pero salgo de viaje varios días',
            brief: { space: 'amplio', water: 'bajo', travel: 'si' }
          },
          {
            id: 'amplio_medio',
            label: 'Espacio amplio y riego semanal',
            phrase: 'tengo espacio amplio y puedo regar una vez por semana',
            brief: { space: 'amplio', water: 'medio' }
          }
        ]
      }
    ]
  },
  {
    id: 'cuidar',
    title: 'Cuidar una planta',
    text: 'Rutina simple semanal con prueba del dedo, viajes y ajustes seguros.',
    goal: 'cuidar',
    fallbackPrompt: 'Quiero armar una rutina simple para cuidar mi planta de interior sin equivocarme.',
    baseBrief: { goal: 'cuidar' },
    closingQuestion: '¿Cómo la cuido con una rutina simple?',
    steps: [
      {
        id: 'planta',
        tabLabel: '1. Tu planta',
        question: '¿Sabes qué planta es y dónde está ubicada?',
        help: 'Si no sabes su nombre, puedes describirla o subir una foto abajo.',
        options: [
          {
            id: 'no_se',
            label: 'No sé cómo se llama todavía',
            phrase: 'todavía no sé qué planta es'
          },
          {
            id: 'indirecta',
            label: 'Está en interior con luz indirecta',
            phrase: 'está en interior con luz indirecta',
            brief: { light: 'indirecta' }
          },
          {
            id: 'poca_luz',
            label: 'Está en un rincón con poca luz',
            phrase: 'está en un rincón con poca luz',
            brief: { light: 'poca' }
          }
        ],
        customPlaceholder: 'Escribe el nombre de tu planta (ej. potos, monstera, sansevieria)…'
      },
      {
        id: 'riego',
        tabLabel: '2. Riego actual',
        question: '¿Cómo la riegas actualmente?',
        help: 'Así adaptamos la revisión semanal a lo que ya haces.',
        options: [
          {
            id: 'cuando_acuerdo',
            label: 'Cuando me acuerdo',
            phrase: 'la riego cuando me acuerdo',
            brief: { water: 'bajo' }
          },
          {
            id: 'semanal',
            label: 'Una vez a la semana',
            phrase: 'la riego una vez por semana',
            brief: { water: 'medio' }
          },
          {
            id: 'frecuente',
            label: 'Cada 3 a 5 días',
            phrase: 'la riego cada 3 a 5 días',
            brief: { water: 'alto' }
          },
          {
            id: 'nueva',
            label: 'Aún no tengo rutina fija',
            phrase: 'aún no tengo una rutina fija de riego'
          }
        ]
      },
      {
        id: 'objetivo',
        tabLabel: '3. Qué necesitas',
        question: '¿Qué te ayudaría más hoy?',
        help: 'Podemos armar tu rutina semanal, hacer un solo ajuste o planificar un viaje.',
        options: [
          {
            id: 'rutina',
            label: 'Armar una rutina simple de revisión y riego',
            phrase: 'quiero armar una rutina simple semanal sin pasarme de agua'
          },
          {
            id: 'ajuste',
            label: 'Cambió el clima o dejó de crecer y quiero ajustar algo',
            phrase: 'cambió la estación o dejó de crecer y quiero probar un solo ajuste seguro'
          },
          {
            id: 'viaje',
            label: 'Voy a salir de viaje y necesito coordinar el riego',
            phrase: 'voy a salir de viaje varios días y necesito dejar instrucciones simples de riego',
            brief: { travel: 'si' }
          }
        ]
      }
    ]
  },
  {
    id: 'regalo',
    title: 'Me regalaron una o no sé cuál es',
    text: 'Averiguamos su nombre o la ubicamos bien en casa desde el primer día.',
    goal: 'cuidar',
    fallbackPrompt: 'Me regalaron una planta de interior y no sé cuál es ni dónde ubicarla en casa.',
    baseBrief: { goal: 'cuidar', gifted: 'si' },
    closingQuestion: '¿Cómo la identifico y la ubico bien en casa?',
    steps: [
      {
        id: 'motivo',
        tabLabel: '1. Qué necesitas',
        question: '¿Qué quieres resolver primero con esta planta?',
        help: 'Si ya sabes cuál es, saltamos la identificación y pasamos directo a ubicarla.',
        options: [
          {
            id: 'ambas',
            label: 'Me la regalaron y no sé qué planta es ni dónde ponerla',
            phrase: 'me regalaron una planta de interior y no sé cuál es ni dónde ponerla',
            brief: { gifted: 'si' }
          },
          {
            id: 'solo_ubicar',
            label: 'Me la regalaron y solo quiero ubicarla bien en casa',
            phrase: 'me regalaron una planta y quiero ubicarla bien desde el primer día',
            brief: { goal: 'elegir', gifted: 'si' }
          },
          {
            id: 'solo_nombre',
            label: 'Quiero averiguar su nombre para saber qué necesita',
            phrase: 'no sé qué planta tengo y quiero averiguar su nombre y cuidados básicos',
            brief: { goal: 'cuidar' }
          }
        ],
        customPlaceholder: 'Describe sus hojas o sube una foto abajo…'
      },
      {
        id: 'sitio',
        tabLabel: '2. Dónde iría',
        question: '¿Cómo es el lugar donde piensas colocarla?',
        help: 'Conocer la luz y si hay mascotas evita ubicarla en un sitio riesgoso.',
        options: [
          {
            id: 'indirecta',
            label: 'Cerca de una ventana con luz indirecta',
            phrase: 'la pondría cerca de una ventana con luz indirecta',
            brief: { light: 'indirecta' }
          },
          {
            id: 'poca',
            label: 'Un espacio interior con poca luz',
            phrase: 'la pondría en un lugar con poca luz',
            brief: { light: 'poca' }
          },
          {
            id: 'sol',
            label: 'Un sitio donde entra sol directo',
            phrase: 'la pondría en un lugar con sol directo',
            brief: { light: 'sol' }
          },
          {
            id: 'mascotas',
            label: 'Hay mascotas o niños en casa',
            phrase: 'hay mascotas o niños en casa y quiero saber si es segura',
            brief: { pets: 'mascotas' }
          }
        ]
      },
      {
        id: 'maceta',
        tabLabel: '3. Maceta y tierra',
        question: '¿Ya viene en una maceta con agujeros de drenaje?',
        help: 'Antes de ubicarla definitivamente conviene saber si le falta maceta o tierra.',
        options: [
          {
            id: 'con_drenaje',
            label: 'Sí, viene con maceta y agujeros abajo',
            phrase: 'viene en maceta con agujeros de drenaje',
            brief: { drainage: 'si' }
          },
          {
            id: 'sin_drenaje',
            label: 'No tiene agujeros o necesito conseguir maceta y tierra',
            phrase: 'no tiene agujeros o le falta maceta y tierra',
            brief: { drainage: 'no' }
          },
          {
            id: 'no_se_drenaje',
            label: 'No estoy seguro',
            phrase: 'no estoy seguro si la maceta tiene drenaje',
            brief: { drainage: 'no_se' }
          }
        ]
      }
    ]
  }
];

export function getDoorGuide(id: DoorId): DoorGuide {
  return DOOR_GUIDES.find((d) => d.id === id) ?? DOOR_GUIDES[0];
}

/**
 * Construye un primer prompt natural y el brief estructurado a partir de las
 * respuestas opcionales elegidas en la guía de inicio.
 */
export function composeGuidedPrompt(
  doorId: DoorId,
  answers: Record<string, string>,
): { prompt: string; brief: Brief; answeredCount: number } {
  const guide = getDoorGuide(doorId);
  const brief: Brief = { ...guide.baseBrief };
  const phrases: string[] = [];

  for (const step of guide.steps) {
    const raw = (answers[step.id] ?? '').trim();
    if (!raw) continue;
    const matched = step.options.find((o) => o.id === raw);
    if (matched) {
      phrases.push(matched.phrase);
      if (matched.brief) Object.assign(brief, matched.brief);
    } else {
      phrases.push(raw);
    }
  }

  if (!phrases.length) {
    return { prompt: guide.fallbackPrompt, brief, answeredCount: 0 };
  }

  const body = phrases.join('; ');
  const capitalized = body.charAt(0).toUpperCase() + body.slice(1);
  const prefix =
    doorId === 'problema' && !/^(mi planta|solo tiene|tiene )/i.test(body)
      ? `Sobre mi planta: ${body}`
      : doorId === 'problema' && /^(solo tiene|tiene )/i.test(body)
        ? `Mi planta ${body}`
        : doorId === 'elegir'
          ? `Quiero elegir una planta de interior: ${body}`
          : doorId === 'cuidar'
            ? `Sobre mi planta de interior: ${body}`
            : capitalized;

  return {
    prompt: `${prefix}. ${guide.closingQuestion}`,
    brief,
    answeredCount: phrases.length,
  };
}
