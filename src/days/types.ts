import type { ComponentType, ReactNode } from 'react';

/**
 * Bloques de contenido para la explicación inicial y la final.
 * El texto admite un mini-markdown seguro: **negrita**, `código`, _cursiva_ y [enlace](url).
 * Nunca se usa innerHTML: todo se convierte en elementos de React.
 */
export type Block =
  | { p: string }
  | { h: string }
  | { list: string[]; ordered?: boolean }
  /** Término técnico en inglés explicado en una línea (la primera vez que aparece). */
  | { term: string; def: string }
  | { code: string; lang?: string; title?: string; tone?: 'bad' | 'good' }
  | { compare: { bad: string; good: string; lang?: string; badTitle?: string; goodTitle?: string } }
  | { tip: string }
  | { warn: string }
  /** Pregunta rápida para comprobar que se ha entendido (no cuenta como intento). */
  | { quiz: { q: string; options: string[]; answer: number; explain: string } }
  | { el: ReactNode };

/** Una tarjeta de la explicación (se van revelando de una en una, estilo Brilliant). */
export interface Card {
  title: string;
  blocks: Block[];
}

export interface ChallengeProps {
  /** Ya se entregó la flag de este día. */
  solved: boolean;
  /** El reto ha soltado su flag: se registra sola y se celebra. */
  onFlag: (flag: string) => void;
  /** Intento fallido: cuenta para desbloquear pistas. */
  onFail: () => void;
  /** Logro extra (camino de ataque, reto extra…). No bloquea el avance. */
  onExtra: (id: string) => void;
  extras: string[];
  /** Día 25: ids de las flags ya conseguidas. */
  flagsFound: string[];
}

export interface Extra {
  id: string;
  label: string;
}

export interface DayModule {
  intro: Card[];
  /** Enunciado corto del reto, visible encima del reto. */
  mission: string;
  Challenge: ComponentType<ChallengeProps>;
  flag: string;
  /** Pistas escalonadas: de orientación a casi-solución, nunca la solución directa. */
  hints: string[];
  outro: Block[];
  /** Componente opcional de la explicación final (p. ej. probar la versión corregida). */
  Outro?: ComponentType;
  more: { label: string; url: string; note?: string }[];
  extras?: Extra[];
  /** Solo el día 25: varias flags. El día se completa al conseguirlas todas. */
  flags?: { id: string; flag: string; title: string }[];
}
