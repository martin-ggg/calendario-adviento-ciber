import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useProgress } from './progress';

export type ThemePref = 'system' | 'light' | 'dark';
export type DoorState = 'locked' | 'available' | 'done';

/** Ajustes: tema y herramientas de desarrollo. El progreso vive en progress.tsx. */
interface Settings {
  theme: ThemePref;
  /** Dev: todas las puertas abiertas, aunque no se haya completado la anterior. */
  unlockAll: boolean;
}

// En desarrollo (npm run dev) todas las puertas abiertas; en producción se abren en orden.
const DEFAULTS: Settings = { theme: 'system', unlockAll: import.meta.env.DEV };
const KEY = 'adviento:settings';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
    // En producción se ignora lo guardado: el interruptor solo existe en desarrollo.
    const unlockAll = import.meta.env.DEV ? (saved.unlockAll ?? DEFAULTS.unlockAll) : false;
    return { theme: saved.theme ?? DEFAULTS.theme, unlockAll };
  } catch {
    return DEFAULTS;
  }
}

interface Ctx extends Settings {
  set: (patch: Partial<Settings>) => void;
  doorState: (day: number) => DoorState;
  canOpen: (day: number) => boolean;
}

const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load);
  const progress = useProgress();

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* almacenamiento no disponible: seguimos sin persistir */
    }
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings]);

  const set = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);

  const solved = useCallback((day: number) => Boolean(progress.store[day]?.solvedAt), [progress.store]);

  // La puerta 1 siempre está abierta; cada una de las demás, al completar la anterior.
  const canOpen = useCallback(
    (day: number) => settings.unlockAll || day === 1 || solved(day - 1),
    [settings.unlockAll, solved],
  );

  const doorState = useCallback(
    (day: number): DoorState => (solved(day) ? 'done' : canOpen(day) ? 'available' : 'locked'),
    [canOpen, solved],
  );

  const value = useMemo(() => ({ ...settings, set, doorState, canOpen }), [settings, set, doorState, canOpen]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): Ctx {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings fuera de SettingsProvider');
  return ctx;
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
