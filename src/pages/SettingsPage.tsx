import { useCallback, useState } from 'react';
import { NavBar } from '../components/NavBar';
import { Toast } from '../components/Toast';
import { useProgress } from '../lib/progress';
import { useSettings, type ThemePref } from '../lib/settings';

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'system', label: 'Sistema' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
];

export function SettingsPage() {
  const { theme, unlockAll, set } = useSettings();
  const [toast, setToast] = useState<string | null>(null);
  const clear = useCallback(() => setToast(null), []);
  const soon = () => setToast('Disponible próximamente');
  const progress = useProgress();

  return (
    <>
      <NavBar back />
      <main className="page">
        <h1 className="page-title display">Ajustes</h1>

        <section className="group" aria-labelledby="s-tema">
          <h2 id="s-tema" className="group__label">Apariencia</h2>
          <div className="list">
            <div className="row">
              <p>Tema</p>
              <div className="segmented" role="group" aria-label="Tema">
                {THEMES.map((t) => (
                  <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => set({ theme: t.id })}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="group__note">En "Sistema" sigue la configuración de tu dispositivo.</p>
        </section>

        <section className="group" aria-labelledby="s-prog">
          <h2 id="s-prog" className="group__label">Progreso</h2>
          <div className="list">
            <div className="row">
              <p>Exportar progreso<small>Código de texto o QR para hacer copia o pasarlo a otro dispositivo.</small></p>
              <button type="button" className="row-btn" onClick={soon}>Exportar</button>
            </div>
            <div className="row">
              <p>Importar progreso<small>Pega un código exportado desde otro dispositivo.</small></p>
              <button type="button" className="row-btn" onClick={soon}>Importar</button>
            </div>
            <div className="row">
              <p>Borrar mi progreso<small>Flags, intentos, pistas y logros de este navegador. No se puede deshacer.</small></p>
              <button type="button" className="row-btn" style={{ color: 'var(--bad)' }} onClick={() => {
                if (window.confirm('¿Seguro que quieres borrar todo tu progreso? No se puede deshacer.')) {
                  progress.reset();
                  setToast('Progreso borrado');
                }
              }}>Borrar</button>
            </div>
          </div>
        </section>

        {import.meta.env.DEV && (
          <section className="group" aria-labelledby="s-dev">
            <h2 id="s-dev" className="group__label">Desarrollo</h2>
            <div className="list">
              <label className="row">
                <p>Desbloquear todas las puertas<small>Abre todas sin tener que completar la anterior. Desactívalo para ver el orden real: solo la 1 abierta al principio.</small></p>
                <input type="checkbox" className="switch" checked={unlockAll} onChange={(e) => set({ unlockAll: e.target.checked })} />
              </label>
            </div>
            <p className="group__note">Solo visible en desarrollo (npm run dev).</p>
          </section>
        )}
      </main>
      <Toast message={toast} onDone={clear} />
    </>
  );
}
