import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

/**
 * Progreso del usuario, guardado solo en este navegador (CLAUDE.md §10).
 * Nunca lo toca el código "vulnerable" de los retos: esos viven en iframes
 * con sandbox o en datos simulados.
 */
export interface DayProgress {
  /** Momento (ms) en que se consiguió la flag. */
  solvedAt?: number;
  /** Primer momento en que se abrió el reto. */
  startedAt?: number;
  /** Intentos fallidos (en el reto). */
  fails: number;
  /** Pistas reveladas. */
  hints: number;
  /** Logros extra del día (caminos de ataque, retos extra…). */
  extras: string[];
  /** Día 25: flags internas del reto final ya encontradas (el día se completa al tenerlas todas). */
  flags: string[];
}

type Store = Record<number, DayProgress>;
const KEY = 'adviento:progress';
const EMPTY: DayProgress = { fails: 0, hints: 0, extras: [], flags: [] };

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Store) : {};
  } catch {
    return {};
  }
}

interface Ctx {
  get: (day: number) => DayProgress;
  start: (day: number) => void;
  fail: (day: number) => void;
  hint: (day: number, n: number) => void;
  solve: (day: number) => void;
  extra: (day: number, id: string) => void;
  flag: (day: number, id: string) => void;
  reset: () => void;
  store: Store;
}

const ProgressContext = createContext<Ctx | null>(null);

export function ProgressProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store>(load);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch {
      /* sin almacenamiento: el progreso vive solo en esta pestaña */
    }
  }, [store]);

  const patch = useCallback((day: number, fn: (p: DayProgress) => DayProgress) => {
    setStore((s) => {
      const base = { ...EMPTY, ...s[day] };
      const next = fn(base);
      return next === base ? s : { ...s, [day]: next };
    });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      store,
      get: (day) => ({ ...EMPTY, ...store[day] }),
      start: (day) => patch(day, (p) => (p.startedAt ? p : { ...p, startedAt: Date.now() })),
      fail: (day) => patch(day, (p) => ({ ...p, fails: p.fails + 1 })),
      hint: (day, n) => patch(day, (p) => ({ ...p, hints: Math.max(p.hints, n) })),
      solve: (day) => patch(day, (p) => (p.solvedAt ? p : { ...p, solvedAt: Date.now() })),
      extra: (day, id) => patch(day, (p) => (p.extras.includes(id) ? p : { ...p, extras: [...p.extras, id] })),
      flag: (day, id) => patch(day, (p) => (p.flags.includes(id) ? p : { ...p, flags: [...p.flags, id] })),
      reset: () => setStore({}),
    }),
    [store, patch],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): Ctx {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress fuera de ProgressProvider');
  return ctx;
}
