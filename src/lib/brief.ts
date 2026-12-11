import type { Brief } from '#lib/types';

export type BriefGoal = NonNullable<Brief['goal']>;
export type BriefField = Exclude<keyof Brief, never>;
export type BriefTarget = BriefField | 'symptom';

export interface BriefOption {
  label: string;
  value: string;
  hint?: string;
}

export interface BriefQuestion {
  id: string;
  target: BriefTarget;
  title: string;
  help: string;
  chip: string;
  options: BriefOption[];
  /** Lo que la IA asumirá si el usuario no responde. */
  assumption: string;
  /** Qué cambia en la respuesta si la suposición es falsa. */
  detail: string;
}

/** Deduce la intención según las 3 tareas de Herbario cuando el mensaje ya la dice. */
function inferGoal(input: string): BriefGoal | '' {
  const t = input.toLowerCase();
  if (/no s[ée] qu[ée] le pasa|no s[ée] qu[ée] pedir/.test(t)) return 'diagnosticar';
  if (/amarill|mancha|enroll|seca|seco|plaga|bicho|pulg|ara[ñn]a|pudr|marchit|se cae|telara|mal olor|tallo blando/.test(t)) {
    return 'diagnosticar';
  }
  if (/elegir|escoger|qu[ée] planta.*(compr|pon|tener)|recomiend|opciones|busco una planta|quiero una planta|planta para|me regalaron/.test(t)) {
    return 'elegir';
  }
  if (/cuidar|rutina|riego|regar|estaci[óo]n|viaje|ajust|abono|fertiliz|trasplant|poda|luz|humedad|no s[ée] qu[ée] planta es|identificar|c[óo]mo se llama/.test(t)) {
    return 'cuidar';
  }
  return '';
}

/** Lee los datos que el usuario ya escribió para no volver a preguntarlos. */
export function detectBrief(input: string): Partial<Brief> {
  const t = input.toLowerCase();
  const out: Partial<Brief> = {};

  if (/sin sol directo|no le da el sol|nada de sol/.test(t)) out.light = 'poca';
  else if (/sol directo|mucho sol|pleno sol|sol de (la )?(mañana|tarde)/.test(t)) out.light = 'sol';
  else if (/poca luz|sombra|sin sol|ventana norte|orientaci[óo]n norte/.test(t)) out.light = 'poca';
  else if (/luz indirecta|semisombra|junto a (la )?ventana|ventana/.test(t)) out.light = 'indirecta';

  if (/cada (2|dos) semanas|quincenal|poco riego|riego espaciado|casi no riego|cuando me acuerdo/.test(t)) out.water = 'bajo';
  else if (/cada (7|8|9|10|siete|ocho|nueve|diez) d|una vez a la semana|semanal/.test(t)) out.water = 'medio';
  else if (/cada (3|4|5|tres|cuatro|cinco) d|todos los d|riego abundante|mucho riego/.test(t)) out.water = 'alto';

  if (/no drena|sin (orificio|agujero)|no tiene (orificio|agujero)/.test(t)) out.drainage = 'no';
  else if (/drena|orificio|agujero/.test(t)) out.drainage = 'si';

  if (/no (tengo|hay) (mascotas|niñ)|sin mascotas/.test(t)) out.pets = 'sin_mascotas';
  else if (/gato|perro|mascota|niñ|beb[ée]/.test(t)) out.pets = 'mascotas';

  if (/poco espacio|pequeñ|escritorio|estante|balc[óo]n/.test(t)) out.space = 'pequeno';
  else if (/espacio amplio|sal[óo]n|terraza|patio/.test(t)) out.space = 'amplio';

  if (/hace (una|1) semana|menos de una semana|desde (ayer|hace poco)|empez[óo] (esta|la) semana/.test(t)) {
    out.since = 'menos_semana';
  } else if (/hace (dos|2|tres|3) semanas|un par de semanas/.test(t)) out.since = 'semanas';
  else if (/hace (un|1) mes|meses|desde hace tiempo/.test(t)) out.since = 'meses';

  if (/abon|fertiliz/.test(t)) out.recent = 'abono';
  else if (/trasplant|cambi[ée] de maceta|cambio de maceta/.test(t)) out.recent = 'trasplante';
  else if (/no (la )?he (abonado|trasplantado)|sin abono|sin trasplant/.test(t)) out.recent = 'nada';

  if (/mal olor|huele mal|podrid/.test(t)) out.soil = 'mal_olor';
  else if (/tierra.*(mojad|h[úu]med|encharc)|sustrato.*(mojad|h[úu]med|encharc)|agua en el plato/.test(t)) out.soil = 'humeda';
  else if (/tierra.*seca|sustrato.*seco/.test(t)) out.soil = 'seca';

  if (/tallo blando|huele mal|mal olor|muchos bichos|podrid/.test(t)) out.urgency = 'grave';
  else if (/una (sola )?hoja vieja|hoja vieja de abajo/.test(t)) out.urgency = 'normal';
  else if (/varias hojas|muchas hojas/.test(t)) out.urgency = 'varias';

  if (/viento|corriente|aire acondicionado|calefacci[óo]n|radiador/.test(t)) out.drafts = 'si';
  if (/viaj|fuera de casa|salgo varios d[íi]as/.test(t)) out.travel = 'si';
  if (/me regalaron|regalo/.test(t)) out.gifted = 'si';

  return out;
}

function hasSymptom(input: string): boolean {
  return /amarill|mancha|enroll|seca|seco|borde|plaga|bicho|pulg|ara[ñn]a|pudr|marchit|ca[íi]d|no crece|telara|punto|tallo blando|mal olor/.test(
    input.toLowerCase()
  );
}

const GOAL: BriefQuestion = {
  id: 'goal',
  target: 'goal',
  title: '¿En qué te ayudo hoy?',
  help: 'Así adapto la respuesta a tu tarea: resolver un problema, elegir una planta o cuidarla día a día.',
  chip: 'Tarea',
  options: [
    { label: 'Resolver un problema', value: 'diagnosticar', hint: 'Hoja amarilla, bichos…' },
    { label: 'Elegir una planta', value: 'elegir', hint: 'Luz, espacio y rutina' },
    { label: 'Cuidar una planta', value: 'cuidar', hint: 'Rutina y ajustes' }
  ],
  assumption: 'Quieres resolver un problema visible en tu planta.',
  detail: 'Si buscas elegir una planta nueva o armar una rutina de cuidado, los pasos cambian.'
};

const SYMPTOM: BriefQuestion = {
  id: 'symptom',
  target: 'symptom',
  title: '¿Qué notas en la planta?',
  help: 'Revisamos primero lo que se ve en hojas, tallo o debajo de las hojas.',
  chip: 'Síntoma',
  options: [
    { label: 'Hojas amarillas', value: 'amarillas' },
    { label: 'Manchas o bordes secos', value: 'manchas' },
    { label: 'Bichos o manchas debajo', value: 'bichos' },
    { label: 'Tallo blando o mal olor', value: 'urgente' },
    { label: 'No crece como antes', value: 'lenta' }
  ],
  assumption: 'Notas un cambio leve en las hojas.',
  detail: 'Si hay tallo blando, mal olor o muchos bichos, conviene actuar de inmediato.'
};

const URGENCY: BriefQuestion = {
  id: 'urgency',
  target: 'urgency',
  title: '¿Es solo una hoja vieja o ves señales graves?',
  help: 'Si es una hoja vieja de abajo suele ser normal; si hay tallo blando, mal olor o muchos bichos, actuamos ya.',
  chip: 'Gravedad',
  options: [
    { label: 'Solo 1 hoja vieja de abajo', value: 'normal', hint: 'Suele ser normal' },
    { label: 'Afecta a varias hojas', value: 'varias' },
    { label: 'Tallo blando, mal olor o muchos bichos', value: 'grave', hint: 'Urgente' }
  ],
  assumption: 'Afecta a varias hojas pero no hay señales urgentes.',
  detail: 'Si es una hoja vieja no hace falta cambiar nada; si es urgente actuamos sin esperar.'
};

const SOIL: BriefQuestion = {
  id: 'soil',
  target: 'soil',
  title: 'Al meter el dedo en la tierra, ¿cómo está?',
  help: 'Sentir la tierra y comprobar si huele mal descarta rápido exceso o falta de agua.',
  chip: 'Tierra',
  options: [
    { label: 'Seca', value: 'seca' },
    { label: 'Húmeda o encharcada', value: 'humeda' },
    { label: 'Huele mal', value: 'mal_olor', hint: 'Señal urgente' }
  ],
  assumption: 'La tierra está húmeda pero sin mal olor.',
  detail: 'Si está seca o huele mal, el primer cambio seguro es completamente distinto.'
};

const DRAINAGE: BriefQuestion = {
  id: 'drainage',
  target: 'drainage',
  title: '¿La maceta drena o queda agua en el plato?',
  help: 'El agua acumulada en el fondo o el plato pudre las raíces.',
  chip: 'Drenaje',
  options: [
    { label: 'Sí, drena y sin agua en el plato', value: 'si' },
    { label: 'No tiene agujeros o acumula agua', value: 'no', hint: 'Riesgo de encharque' }
  ],
  assumption: 'La maceta tiene drenaje y el plato queda vacío.',
  detail: 'Si el agua se estanca, vaciar el plato o cambiar drenaje va primero.'
};

const WATER: BriefQuestion = {
  id: 'water',
  target: 'water',
  title: '¿Cada cuántos días sueles acordarte de regar?',
  help: 'Así ajustamos el consejo a tu rutina real, sin calendarios imposibles.',
  chip: 'Riego',
  options: [
    { label: 'Cada 3-5 días', value: 'alto' },
    { label: 'Una vez por semana', value: 'medio' },
    { label: 'Cada 2 semanas o cuando me acuerdo', value: 'bajo' }
  ],
  assumption: 'Riegas aproximadamente una vez por semana.',
  detail: 'Con riegos muy seguidos o muy espaciados, la causa o las plantas adecuadas cambian.'
};

const RECENT: BriefQuestion = {
  id: 'recent',
  target: 'recent',
  title: '¿La moviste, abonaste o cambiaste de maceta hace poco?',
  help: 'Recordar qué pasó en las últimas semanas ayuda a elegir un solo cambio seguro.',
  chip: 'Cambios previos',
  options: [
    { label: 'La aboné', value: 'abono' },
    { label: 'La cambié de maceta', value: 'trasplante' },
    { label: 'Nada de eso', value: 'nada' }
  ],
  assumption: 'No la has abonado ni cambiado de maceta recientemente.',
  detail: 'Un abono o trasplante reciente cambia la causa principal.'
};

const LIGHT: BriefQuestion = {
  id: 'light',
  target: 'light',
  title: '¿Cuánta luz llega al lugar durante el día?',
  help: 'Fíjate si entra sol directo o si cortinas y muebles tapan la luz.',
  chip: 'Luz',
  options: [
    { label: 'Sol directo', value: 'sol', hint: 'Varias horas de sol' },
    { label: 'Luz indirecta', value: 'indirecta', hint: 'Cerca de una ventana' },
    { label: 'Poca luz', value: 'poca', hint: 'Interior o sombra' }
  ],
  assumption: 'El espacio recibe luz indirecta.',
  detail: 'Si hay poca luz o sol directo, las plantas que sobreviven y el riego cambian.'
};

const PETS: BriefQuestion = {
  id: 'pets',
  target: 'pets',
  title: '¿Hay mascotas o niños en casa?',
  help: 'Si hay mascotas o niños que puedan tocar o morder la planta, descarto las tóxicas primero.',
  chip: 'Convivencia',
  options: [
    { label: 'Sí, hay mascotas o niños', value: 'mascotas' },
    { label: 'No', value: 'sin_mascotas' }
  ],
  assumption: 'No hay mascotas ni niños pequeños en casa.',
  detail: 'Si los hay, descarto todas las plantas tóxicas antes de comparar opciones.'
};

const SPACE: BriefQuestion = {
  id: 'space',
  target: 'space',
  title: '¿Cuánto espacio hay para la maceta?',
  help: 'Vemos dónde cabe sin estorbar y si tiene sitio para crecer.',
  chip: 'Espacio',
  options: [
    { label: 'Poco espacio', value: 'pequeno', hint: 'Mesa, estante o rincón' },
    { label: 'Espacio amplio', value: 'amplio', hint: 'Suelo o ventana grande' }
  ],
  assumption: 'Cabe una maceta mediana sin estorbar.',
  detail: 'Con poco espacio descarto plantas grandes o de crecimiento rápido.'
};

const TRAVEL: BriefQuestion = {
  id: 'travel',
  target: 'travel',
  title: '¿Sueles viajar o pasar varios días fuera?',
  help: 'Sirve para elegir plantas resistentes o dejar instrucciones simples a quien la riegue.',
  chip: 'Viajes',
  options: [
    { label: 'Sí, a veces salgo varios días', value: 'si' },
    { label: 'Casi siempre estoy en casa', value: 'no' }
  ],
  assumption: 'No pasas largas temporadas fuera de casa.',
  detail: 'Si viajas con frecuencia, conviene priorizar plantas que toleren sequía.'
};

function isAnswered(question: BriefQuestion, brief: Brief): boolean {
  if (question.target === 'symptom') return false;
  return !!brief[question.target];
}

/**
 * Preguntas que de verdad cambian la respuesta, alineadas a las 3 tareas de Herbario.
 * Solo devuelve las que el mensaje no responde ya.
 */
export function questionsFor(input: string, brief: Brief = {}): BriefQuestion[] {
  if (input.trim().length < 4) return [];

  const detected = detectBrief(input);
  const answered: Brief = { ...detected, ...brief };
  const goal = (brief.goal || inferGoal(input)) as BriefGoal | '';
  const out: BriefQuestion[] = [];

  if (!goal) out.push(GOAL);

  if (goal === 'diagnosticar') {
    if (!hasSymptom(input)) out.push(SYMPTOM);
    out.push(URGENCY, SOIL, DRAINAGE, WATER, RECENT);
  } else if (goal === 'elegir') {
    if (answered.gifted === 'si') {
      out.push(LIGHT, SPACE, PETS);
    } else {
      out.push(PETS, LIGHT, SPACE, WATER, TRAVEL);
    }
  } else if (goal === 'cuidar' || goal === 'identificar') {
    out.push(LIGHT, WATER, SOIL, TRAVEL);
  }

  return out.filter((q) => !isAnswered(q, answered));
}
