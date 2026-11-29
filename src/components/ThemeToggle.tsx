import { Icon } from './Icon';
import { useSettings } from '../lib/settings';

/** Alterna claro/oscuro. Si está en "sistema", fija el contrario al actual. */
export function ThemeToggle() {
  const { theme, set } = useSettings();
  const systemDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const isDark = theme === 'dark' || (theme === 'system' && systemDark);
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={() => set({ theme: isDark ? 'light' : 'dark' })}
      aria-label={isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
      title={isDark ? 'Tema claro' : 'Tema oscuro'}
    >
      <Icon name={isDark ? 'sun' : 'moon'} size={19} />
    </button>
  );
}
