import { useEffect, useState } from 'react';
import type { DayModule } from './types';

/**
 * Lazy loading por día: cada día vive en `src/days/day-NN/index.tsx` con un
 * `export default` de tipo DayModule. Vite genera un chunk por día, que solo se
 * descarga al abrir su puerta (y lo pesado, como sql.js, se importa dentro).
 */
const modules = import.meta.glob<{ default: DayModule }>('./day-*/index.tsx');
const cache = new Map<number, DayModule>();

export function hasDay(day: number): boolean {
  return Boolean(modules[key(day)]);
}

function key(day: number) {
  return `./day-${String(day).padStart(2, '0')}/index.tsx`;
}

export function useDayModule(day: number, enabled: boolean): { mod: DayModule | null; error: boolean } {
  const [mod, setMod] = useState<DayModule | null>(() => cache.get(day) ?? null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setError(false);
    if (!enabled) return;
    const cached = cache.get(day);
    if (cached) {
      setMod(cached);
      return;
    }
    setMod(null);
    const loader = modules[key(day)];
    if (!loader) return;
    let alive = true;
    loader()
      .then((m) => {
        cache.set(day, m.default);
        if (alive) setMod(m.default);
      })
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [day, enabled]);

  return { mod, error };
}
