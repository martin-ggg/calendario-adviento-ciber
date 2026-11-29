import { useEffect, useRef, useState } from 'react';
import type { Card } from '../types';
import { Blocks } from './Blocks';

/**
 * Explicación por tarjetas que se van revelando (estilo Brilliant / Duolingo):
 * se lee una idea, se pulsa "Continuar" y aparece la siguiente.
 */
export function Lesson({ cards, onDone }: { cards: Card[]; onDone: () => void }) {
  const [shown, setShown] = useState(1);
  const last = useRef<HTMLElement>(null);
  useEffect(() => {
    if (shown > 1) last.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [shown]);
  const all = shown >= cards.length;
  return (
    <div className="lesson">
      <ol className="lesson__dots" aria-label={`Tarjeta ${shown} de ${cards.length}`}>
        {cards.map((_, i) => (
          <li key={i} className={i < shown ? 'on' : ''} />
        ))}
      </ol>
      {cards.slice(0, shown).map((c, i) => (
        <article key={i} className="lcard" ref={i === shown - 1 ? last : undefined}>
          <span className="lcard__n">{String(i + 1).padStart(2, '0')}</span>
          <h3 className="lcard__t">{c.title}</h3>
          <Blocks blocks={c.blocks} />
        </article>
      ))}
      <div className="lesson__foot">
        {all ? (
          <button type="button" className="pill pill--strong pill--go" onClick={onDone}>
            ¡Al reto! →
          </button>
        ) : (
          <button type="button" className="pill pill--strong" onClick={() => setShown((s) => s + 1)}>
            Continuar
          </button>
        )}
      </div>
    </div>
  );
}
