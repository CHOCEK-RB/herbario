import type { Term } from '../types';

/** Términos botánicos iniciales editables y borrables por el usuario. */
export const DEFAULT_GLOSSARY: Term[] = [
  {
    word: 'sustrato',
    plain: 'la tierra donde vive la planta',
    def: 'Mezcla en la que crecen las raíces; su capacidad de drenar y airearse es clave.'
  },
  {
    word: 'drenaje',
    plain: 'que el agua pueda escapar',
    def: 'Salida del agua sobrante por los agujeros de la maceta; si se estanca, las raíces se pudren.'
  },
  {
    word: 'clorosis',
    plain: 'amarilleo de la hoja',
    def: 'Pérdida del verde normal de la hoja por falta de luz, exceso de riego o falta de nutrientes.'
  },
  {
    word: 'asfixia radicular',
    plain: 'raíces ahogadas',
    def: 'Los poros del sustrato se llenan de agua y las raíces se quedan sin oxígeno.'
  },
  {
    word: 'luz indirecta',
    plain: 'claridad sin sol directo',
    def: 'Luz abundante junto a una ventana o filtrada por una cortina, sin rayos directos sobre la hoja.'
  },
  {
    word: 'esqueje',
    plain: 'tallo para sacar otra planta',
    def: 'Trozo de tallo u hoja que se corta para que eche raíces y forme una planta nueva.'
  }
];
