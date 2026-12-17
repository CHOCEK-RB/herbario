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

export type GuideVisualKind =
  | 'leaf-check'
  | 'soil-finger'
  | 'history-calendar'
  | 'window-light'
  | 'pets-home'
  | 'space-water'
  | 'plant-id'
  | 'watering-can'
  | 'care-goal';

export interface GuideStep {
  id: string;
  tabLabel: string;
  question: string;
  help: string;
  checkTip: string;
  visual: GuideVisualKind;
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
    title: 'Quiero resolver un problema',
    text: 'Mi planta tiene hojas amarillas, manchas, bichos o no se ve bien y quiero saber qué hacer sin dañarla.',
    goal: 'diagnosticar',
    fallbackPrompt: 'Mi planta tiene hojas amarillas y no sé qué cambio seguro probar primero.',
    baseBrief: { goal: 'diagnosticar' },
    closingQuestion: '¿Es normal, urgente o qué cambio seguro pruebo primero?',
    steps: [
      {
        id: 'sintoma',
        tabLabel: '1. Qué observas',
        question: '¿Qué observas en tu planta?',
        help: 'Esto ayuda a saber si es normal, si hay que actuar hoy o probar un cambio suave.',
        checkTip: 'Voltea 2 o 3 hojas para mirar la parte de atrás con buena luz y toca con cuidado la base del tallo.',
        visual: 'leaf-check',
        options: [
          {
            id: 'una_hoja',
            label: 'Solo una hoja vieja de abajo se puso amarilla',
            phrase: 'solo tiene una hoja vieja amarilla abajo',
            brief: { urgency: 'normal' }
          },
          {
            id: 'varias_hojas',
            label: 'Tiene varias hojas amarillas o con manchas',
            phrase: 'tiene varias hojas amarillas o con manchas',
            brief: { urgency: 'varias' }
          },
          {
            id: 'bichos',
            label: 'Veo bichitos, puntitos o telarañas detrás de las hojas',
            phrase: 'tiene bichos o manchas debajo de las hojas',
            brief: { urgency: 'varias' }
          },
          {
            id: 'urgente',
            label: 'El tallo está blando, la tierra huele mal o hay muchos bichos',
            phrase: 'tiene el tallo blando, mal olor en la tierra o muchos bichos',
            brief: { urgency: 'grave' }
          }
        ],
        customPlaceholder: 'Cuéntame qué ves en tu planta…'
      },
      {
        id: 'tierra',
        tabLabel: '2. Tierra y maceta',
        question: '¿Cómo se siente la tierra?',
        help: 'Sentir la tierra y revisar si queda agua en el plato descarta la causa más común.',
        checkTip: 'Mete el dedo un poco en la tierra, acércate a olerla y mira si quedó agua acumulada en el plato de abajo.',
        visual: 'soil-finger',
        options: [
          {
            id: 'seca',
            label: 'Está seca al tocarla',
            phrase: 'la tierra está seca al meter el dedo',
            brief: { soil: 'seca' }
          },
          {
            id: 'humeda',
            label: 'Está húmeda o hay agua en el plato',
            phrase: 'la tierra sigue húmeda o queda agua en el plato',
            brief: { soil: 'humeda', drainage: 'no' }
          },
          {
            id: 'mal_olor',
            label: 'Está muy mojada y huele mal',
            phrase: 'la tierra está encharcada y huele mal',
            brief: { soil: 'mal_olor', urgency: 'grave' }
          },
          {
            id: 'no_revise',
            label: 'Todavía no la revisé',
            phrase: 'aún no revisé cómo está la tierra'
          }
        ]
      },
      {
        id: 'antes',
        tabLabel: '3. Últimos días',
        question: '¿Pasó algo distinto estos últimos días?',
        help: 'Recordar el último riego o un cambio reciente evita tocar cosas innecesarias.',
        checkTip: 'Piensa en las últimas dos semanas: si la regaste seguido, la cambiaste de sitio, le dio aire frío o le pusiste abono.',
        visual: 'history-calendar',
        options: [
          {
            id: 'riego_seguido',
            label: 'La regué hace poco o la riego muy seguido',
            phrase: 'la regué hace poco',
            brief: { water: 'alto', since: 'menos_semana' }
          },
          {
            id: 'movi_aire',
            label: 'La moví de lugar o le da aire acondicionado o calefacción',
            phrase: 'la moví de lugar o le da corriente de aire o calefacción',
            brief: { drafts: 'si' }
          },
          {
            id: 'abono_maceta',
            label: 'Le puse abono o la cambié de maceta hace poco',
            phrase: 'la aboné o cambié de maceta hace poco',
            brief: { recent: 'trasplante' }
          },
          {
            id: 'nada',
            label: 'Nada distinto, sigue igual que siempre',
            phrase: 'no la aboné ni la cambié de lugar',
            brief: { recent: 'nada' }
          }
        ]
      }
    ]
  },
  {
    id: 'elegir',
    title: 'Ayúdame a elegir una planta',
    text: 'Busco una planta que se adapte a la luz de mi casa, al espacio disponible y al tiempo que puedo dedicarle.',
    goal: 'elegir',
    fallbackPrompt: 'Quiero elegir una planta de interior adecuada para mi casa y mi rutina.',
    baseBrief: { goal: 'elegir' },
    closingQuestion: '¿Qué plantas seguras y fáciles me recomiendas?',
    steps: [
      {
        id: 'luz',
        tabLabel: '1. Luz del lugar',
        question: '¿Cuánta luz entra donde la vas a poner?',
        help: 'Fíjate si entra sol directo o si cortinas y muebles tapan la claridad.',
        checkTip: 'Mira ese rincón a mediodía: si ves el rayo de sol directo cayendo ahí, es sol directo; si solo hay claridad suave, es luz indirecta.',
        visual: 'window-light',
        options: [
          {
            id: 'poca',
            label: 'Poca luz, lejos de la ventana',
            phrase: 'el lugar tiene poca luz',
            brief: { light: 'poca' }
          },
          {
            id: 'indirecta',
            label: 'Buena claridad sin sol directo',
            phrase: 'recibe luz indirecta cerca de una ventana',
            brief: { light: 'indirecta' }
          },
          {
            id: 'sol',
            label: 'Entra sol directo varias horas al día',
            phrase: 'le da sol directo varias horas',
            brief: { light: 'sol' }
          }
        ]
      },
      {
        id: 'convivencia',
        tabLabel: '2. En casa',
        question: '¿Vives con mascotas o niños pequeños?',
        help: 'Si los hay, descartamos primero las plantas tóxicas.',
        checkTip: 'Piensa si un perro, gato o niño podría alcanzar la maceta o morder alguna hoja caída.',
        visual: 'pets-home',
        options: [
          {
            id: 'si_mascotas',
            label: 'Sí, necesito plantas seguras para ellos',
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
        tabLabel: '3. Espacio y riego',
        question: '¿Cuánto espacio tienes y cada cuánto riegas?',
        help: 'Buscamos una planta que sobreviva con tu rutina real.',
        checkTip: 'Fíjate si la pondrás en una repisa pequeña o en el suelo, y piensa cuántos días sueles pasar sin regar.',
        visual: 'space-water',
        options: [
          {
            id: 'pequeno_bajo',
            label: 'Poco espacio y riego cuando me acuerdo',
            phrase: 'tengo poco espacio y suelo regar cada 2 semanas o cuando me acuerdo',
            brief: { space: 'pequeno', water: 'bajo' }
          },
          {
            id: 'pequeno_medio',
            label: 'Poco espacio y puedo revisarla cada semana',
            phrase: 'tengo poco espacio y puedo revisarla una vez por semana',
            brief: { space: 'pequeno', water: 'medio' }
          },
          {
            id: 'amplio_viaje',
            label: 'Espacio amplio, pero a veces salgo de viaje',
            phrase: 'tengo espacio amplio pero salgo de viaje varios días',
            brief: { space: 'amplio', water: 'bajo', travel: 'si' }
          },
          {
            id: 'amplio_medio',
            label: 'Espacio amplio y riego una vez por semana',
            phrase: 'tengo espacio amplio y puedo regar una vez por semana',
            brief: { space: 'amplio', water: 'medio' }
          }
        ]
      }
    ]
  },
  {
    id: 'cuidar',
    title: 'Quiero cuidar mejor mi planta',
    text: 'Necesito una rutina clara de riego y ubicación para mantenerla sana en el día a día o al salir de viaje.',
    goal: 'cuidar',
    fallbackPrompt: 'Quiero armar una rutina simple para cuidar mi planta de interior sin equivocarme.',
    baseBrief: { goal: 'cuidar' },
    closingQuestion: '¿Cómo la cuido con una rutina simple?',
    steps: [
      {
        id: 'planta',
        tabLabel: '1. Tu planta',
        question: '¿Sabes qué planta tienes y dónde está?',
        help: 'Si no sabes su nombre, puedes describirla o subir una foto abajo.',
        checkTip: 'Mira si la maceta todavía tiene etiqueta; si no, fíjate en la forma de sus hojas y qué tan cerca está de una ventana.',
        visual: 'plant-id',
        options: [
          {
            id: 'no_se',
            label: 'Todavía no sé cómo se llama',
            phrase: 'todavía no sé qué planta es'
          },
          {
            id: 'indirecta',
            label: 'Está dentro de casa con buena claridad',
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
        customPlaceholder: 'Nombre de tu planta (ej. potos, monstera, lengua de suegra)…'
      },
      {
        id: 'riego',
        tabLabel: '2. Cómo la riegas',
        question: '¿Cada cuánto la riegas ahora?',
        help: 'Así adaptamos la revisión semanal a lo que ya haces.',
        checkTip: 'Piensa más o menos cada cuántos días le echas agua y si sueles tocar la tierra antes de regar.',
        visual: 'watering-can',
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
            label: 'Todavía no tengo una rutina',
            phrase: 'aún no tengo una rutina fija de riego'
          }
        ]
      },
      {
        id: 'objetivo',
        tabLabel: '3. Qué buscas',
        question: '¿En qué te gustaría que te ayude hoy?',
        help: 'Podemos armar tu rutina semanal, hacer un solo ajuste o planificar un viaje.',
        checkTip: 'Piensa si necesitas una rutina simple para cada semana, adaptar un cuidado por cambio de clima o dejarla lista para un viaje.',
        visual: 'care-goal',
        options: [
          {
            id: 'rutina',
            label: 'Armar una rutina sencilla de riego y cuidado',
            phrase: 'quiero armar una rutina simple semanal sin pasarme de agua'
          },
          {
            id: 'ajuste',
            label: 'Cambió el clima o dejó de crecer y quiero ajustar algo',
            phrase: 'cambió la estación o dejó de crecer y quiero probar un solo ajuste seguro'
          },
          {
            id: 'viaje',
            label: 'Voy a salir de viaje y no quiero que se dañe',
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
        checkTip: 'Puedes tomarle una foto general y otra de una hoja de cerca usando el botón Foto abajo.',
        visual: 'plant-id',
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
        customPlaceholder: 'Describe sus hojas o añade una foto…'
      },
      {
        id: 'sitio',
        tabLabel: '2. Dónde iría',
        question: '¿Cómo es el lugar donde piensas colocarla?',
        help: 'Conocer la luz y si hay mascotas evita ubicarla en un sitio riesgoso.',
        checkTip: 'Mira qué tan cerca está de una ventana y si le da sol directo o solo claridad suave.',
        visual: 'window-light',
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
        checkTip: 'Levanta un momento la maceta y mira la base para confirmar si tiene agujeros por donde salga el agua.',
        visual: 'soil-finger',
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
