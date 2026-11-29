import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import { Icon } from '../../components/Icon';
import { md } from './Blocks';

/** Barra de feedback estilo Duolingo: verde si va bien, roja si no, neutra para avisos. */
export function Feedback({ kind, children }: { kind: 'ok' | 'bad' | 'info'; children: ReactNode }) {
  return (
    <div className={`fb fb--${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>
      <span className="fb__icon" aria-hidden="true">{kind === 'ok' ? '✓' : kind === 'bad' ? '✗' : 'i'}</span>
      <div>{typeof children === 'string' ? md(children) : children}</div>
    </div>
  );
}

/**
 * Botones de "insertar carácter" para no teclear payloads a mano en el móvil.
 * Inserta en la posición del cursor del input enlazado.
 */
export function InsertBar({
  inputRef,
  value,
  onChange,
  chars,
}: {
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  value: string;
  onChange: (v: string) => void;
  chars: string[];
}) {
  function insert(c: string) {
    const el = inputRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + c + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + c.length, start + c.length);
    });
  }
  return (
    <div className="insertbar" role="group" aria-label="Insertar caracteres">
      {chars.map((c) => (
        <button key={c} type="button" className="keycap" onClick={() => insert(c)} aria-label={`Insertar ${c}`}>
          {c === ' ' ? '␣' : c}
        </button>
      ))}
    </div>
  );
}

/** Botones de sugerencia (chips) que rellenan o envían un texto. */
export function Chips({ items, onPick, label = 'Sugerencias' }: { items: string[]; onPick: (s: string) => void; label?: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {items.map((s) => (
        <button key={s} type="button" className="chip" onClick={() => onPick(s)}>
          {s}
        </button>
      ))}
    </div>
  );
}

/** Navegador falso: barra de dirección editable + contenido. Nada sale a Internet. */
export function FakeBrowser({
  url,
  onGo,
  children,
  secure = true,
  editable = true,
  actions,
}: {
  url: string;
  onGo?: (url: string) => void;
  children: ReactNode;
  secure?: boolean;
  editable?: boolean;
  actions?: ReactNode;
}) {
  const [draft, setDraft] = useState(url);
  useEffect(() => setDraft(url), [url]);
  function submit(e: FormEvent) {
    e.preventDefault();
    onGo?.(draft.trim());
  }
  return (
    <div className="fbrowser">
      <form className="fbrowser__bar" onSubmit={submit}>
        <span className="fbrowser__dots" aria-hidden="true"><i /><i /><i /></span>
        <span className={`fbrowser__lock${secure ? '' : ' is-insecure'}`} aria-label={secure ? 'Conexión segura' : 'No seguro'}>
          <Icon name="lock" size={14} />
        </span>
        <input
          className="fbrowser__url"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          readOnly={!editable}
          aria-label="Barra de direcciones"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
        />
        {editable && (
          <button type="submit" className="fbrowser__go" aria-label="Ir">
            <Icon name="forward" size={16} />
          </button>
        )}
        {actions}
      </form>
      <div className="fbrowser__page">{children}</div>
    </div>
  );
}

export interface TermLine {
  kind: 'in' | 'out' | 'err' | 'ok' | 'dim';
  text: string;
}

/** Terminal simulado. El intérprete de comandos lo pone cada día (sin eval). */
export function Terminal({
  lines,
  onCommand,
  prompt = '$',
  suggestions,
  readOnly,
}: {
  lines: TermLine[];
  onCommand: (cmd: string) => void;
  prompt?: string;
  suggestions?: string[];
  /** Solo salida: sin línea para escribir. */
  readOnly?: boolean;
}) {
  const [cmd, setCmd] = useState('');
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lines]);
  function run(c: string) {
    if (!c.trim()) return;
    setHist((h) => [c, ...h]);
    setHi(-1);
    onCommand(c.trim());
    setCmd('');
  }
  return (
    <div className="term" onClick={() => inp.current?.focus()}>
      <div className="term__out" aria-live="polite">
        {lines.map((l, i) => (
          <pre key={i} className={`term__l term__l--${l.kind}`}>
            {l.kind === 'in' ? `${prompt} ${l.text}` : l.text}
          </pre>
        ))}
        <div ref={end} />
      </div>
      {!readOnly && (<form
        className="term__in"
        onSubmit={(e) => {
          e.preventDefault();
          run(cmd);
        }}
      >
        <span aria-hidden="true">{prompt}</span>
        <input
          ref={inp}
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && hist.length) {
              e.preventDefault();
              const n = Math.min(hist.length - 1, hi + 1);
              setHi(n);
              setCmd(hist[n]);
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              const n = hi - 1;
              setHi(Math.max(-1, n));
              setCmd(n < 0 ? '' : hist[n]);
            }
          }}
          aria-label="Comando"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
        />
      </form>)}
      {suggestions && <Chips items={suggestions} onPick={run} label="Comandos sugeridos" />}
    </div>
  );
}

/** Confeti ligero (CSS). Se omite con prefers-reduced-motion por la regla global. */
export function Confetti() {
  const colors = ['var(--red)', 'var(--gold)', 'var(--on)', 'var(--text)'];
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: colors[i % colors.length],
            animationDelay: `${(i % 9) * 60}ms`,
            animationDuration: `${1100 + ((i * 53) % 700)}ms`,
            transform: `rotate(${i * 29}deg)`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Celebración al conseguir una flag: la bandera se iza, ondea y la flag se "estampa".
 * La flag ya queda registrada; esto solo lo celebra. Esc o el botón la cierran.
 */
export function FlagWin({
  flag,
  title,
  count,
  total,
  onClose,
  onFinal,
}: {
  flag: string;
  title?: string;
  count?: number;
  total?: number;
  onClose: () => void;
  onFinal: () => void;
}) {
  const primary = useRef<HTMLButtonElement>(null);
  const multi = typeof count === 'number' && typeof total === 'number';
  const all = multi && count >= total!;
  useEffect(() => {
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="flagwin" role="dialog" aria-modal="true" aria-labelledby="flagwin-title" onClick={onClose}>
      <Confetti />
      <div className="flagwin__card" onClick={(e) => e.stopPropagation()}>
        <div className="flagwin__rays" aria-hidden="true" />
        <svg className="flagwin__flag" viewBox="0 0 120 120" aria-hidden="true">
          <rect className="flagwin__pole" x="28" y="10" width="6" height="104" rx="3" />
          <g className="flagwin__cloth">
            <path d="M34 16 C 52 8, 70 24, 92 16 L 92 58 C 70 66, 52 50, 34 58 Z" />
            <path className="flagwin__mark" d="M52 37 l 8 8 l 15 -16" />
          </g>
        </svg>
        <p className="flagwin__eyebrow">{multi ? `${title} · ${count} de ${total}` : 'Día completado'}</p>
        <h2 id="flagwin-title" className="flagwin__title">{all ? '¡Todas las flags!' : '¡Flag conseguida!'}</h2>
        <code className="flagwin__code">{flag}</code>
        <div className="flagwin__actions">
          {multi && !all ? (
            <button ref={primary} type="button" className="pill pill--strong" onClick={onClose}>Seguir buscando</button>
          ) : (
            <>
              <button ref={primary} type="button" className="pill pill--strong" onClick={onFinal}>Ver la explicación final →</button>
              <button type="button" className="pill" onClick={onClose}>Seguir en el reto</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Recordatorio compacto de la flag ya conseguida. */
export function FlagReveal({ flag, onUse, text }: { flag: string; onUse?: () => void; text?: string }) {
  return (
    <div className="flagbox" role="status">
      <Icon name="flag" size={20} />
      <div>
        <small>{text ?? '¡Flag conseguida!'}</small>
        <code>{flag}</code>
      </div>
      {onUse && (
        <button type="button" className="pill pill--strong" onClick={onUse}>
          Entregar
        </button>
      )}
    </div>
  );
}

/** Panel con título pequeño (para dividir un reto en zonas). */
export function Panel({ title, children, className = '', aside }: { title?: ReactNode; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      {(title || aside) && (
        <header className="panel__head">
          {title && <h4>{title}</h4>}
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}
