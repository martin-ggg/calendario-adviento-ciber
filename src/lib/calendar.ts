/**
 * Desbloqueo secuencial: al principio solo está abierta la puerta 1 y
 * cada puerta se abre al completar (conseguir la flag de) la anterior.
 * No hay fechas, ni racha, ni premio por hacer los días en un momento concreto.
 */
export const TOTAL_DAYS = 25;

export function lockedMessage(n: number): string {
  return `Completa el día ${n - 1} para abrir la puerta ${n}`;
}
