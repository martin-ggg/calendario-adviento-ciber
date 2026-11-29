import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import type { DayInfo, Piece } from '../data/days';
import { prefersReducedMotion, type DoorState } from '../lib/settings';

interface Props {
  info: DayInfo;
  piece: Piece;
  state: DoorState;
  onLocked: (day: number) => void;
}

const STATE_LABEL: Record<DoorState, string> = {
  locked: 'bloqueada',
  available: 'disponible',
  done: 'completada',
};

/** Ojo de cerradura (pieza del día 25). */
function Keyhole() {
  return (
    <svg className="door__keyhole" viewBox="0 0 40 60" aria-hidden="true">
      <circle cx="20" cy="18" r="13" fill="currentColor" />
      <path d="M13 26 L9 56 H31 L27 26 Z" fill="currentColor" />
    </svg>
  );
}

export function Door({ info, piece, state, onLocked }: Props) {
  const navigate = useNavigate();
  const [anim, setAnim] = useState<'open' | 'shake' | null>(null);
  const locked = state === 'locked';
  const done = state === 'done';
  const final = piece.part === 'keyhole';
  const tone = `tone-${piece.tone}`;

  function handleClick() {
    if (anim) return;
    if (locked) {
      onLocked(info.day);
      if (!prefersReducedMotion()) {
        setAnim('shake');
        window.setTimeout(() => setAnim(null), 460);
      }
      return;
    }
    if (prefersReducedMotion()) {
      navigate(`/dia/${info.day}`);
      return;
    }
    setAnim('open');
    window.setTimeout(() => navigate(`/dia/${info.day}`), 300);
  }

  const classes = ['door', locked ? 'door--locked' : tone, final && 'door--final', anim === 'open' && 'is-opening']
    .filter(Boolean)
    .join(' ');

  const label = `Día ${info.day}${locked ? '' : `: ${info.title}`}, ${STATE_LABEL[state]}`;

  return (
    <div
      className={`door-wrap${anim === 'shake' ? ' is-shaking' : ''}${locked ? '' : ` ${tone}`}`}
      style={{ gridColumn: `${piece.col[0]} / ${piece.col[1]}`, gridRow: `${piece.row[0]} / ${piece.row[1]}` }}
    >
      <button type="button" className={classes} onClick={handleClick} aria-label={label} aria-disabled={locked || undefined}>
        {final ? (
          <>
            <Keyhole />
            <span className="door__num display" aria-hidden="true">25</span>
          </>
        ) : (
          <>
            <span className="door__num display" aria-hidden="true">{info.day}</span>
            <span className={done ? 'door__icon door__icon--big' : 'door__icon'} aria-hidden="true">
              <Icon name={info.icon} size={20} strokeWidth={done ? 1.6 : 1.9} />
            </span>
            {!locked && !done && (
              <span className="door__title" aria-hidden="true">
                {info.short}
              </span>
            )}
          </>
        )}
        {done && (
          <span className="badge badge--pro" title="Completada: flag conseguida">
            <Icon name="check" size={16} strokeWidth={3} />
          </span>
        )}
      </button>
    </div>
  );
}
