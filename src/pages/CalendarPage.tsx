import { useCallback, useState } from 'react';
import { Door } from '../components/Door';

import { NavBar } from '../components/NavBar';
import { Stats } from '../components/Stats';
import { Toast } from '../components/Toast';
import { DAYS, LAYOUT } from '../data/days';
import { lockedMessage } from '../lib/calendar';
import { useSettings } from '../lib/settings';

/** Portada: cabe siempre en una pantalla, sin scroll (info + candado). */
export function CalendarPage() {
  const { doorState } = useSettings();
  const [toast, setToast] = useState<string | null>(null);
  const clear = useCallback(() => setToast(null), []);

  return (
    <>
      <NavBar />
      <main className="page home">
        <section className="home__info">
          <h1 className="display">Ciber<br /> Adviento<span>.</span></h1>
          <Stats />
        </section>

        <section className="home__lock" aria-label="Calendario">
          <div className="calendar">
            {LAYOUT.map((piece) => (
              <Door
                key={piece.day}
                info={DAYS[piece.day - 1]}
                piece={piece}
                state={doorState(piece.day)}
                onLocked={(d) => setToast(lockedMessage(d))}
              />
            ))}
          </div>
        </section>
      </main>
      <Toast message={toast} onDone={clear} />
    </>
  );
}
