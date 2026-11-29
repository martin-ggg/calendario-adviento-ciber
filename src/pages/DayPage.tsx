import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { NavBar } from '../components/NavBar';
import { doorTone, getDay, type DayInfo } from '../data/days';
import { useDayModule } from '../days/registry';
import { Blocks } from '../days/kit/Blocks';
import { Lesson } from '../days/kit/Lesson';
import { FlagReveal, FlagWin } from '../days/kit/ui';
import type { DayModule } from '../days/types';
import { useProgress } from '../lib/progress';
import { useSettings } from '../lib/settings';

/**
 * Apartados de un día (CLAUDE.md §7). Se ven de uno en uno.
 * Las pistas no son un apartado: van en un desplegable dentro del reto.
 */
const SECTIONS = [
  { id: 'explicacion', title: 'Explicación', hint: 'El concepto en 1–2 minutos de lectura.' },
  { id: 'reto', title: 'Reto', hint: '' },
  { id: 'final', title: 'Explicación final', hint: 'Qué ha pasado, código vulnerable frente a corregido y cómo defenderse.' },
  { id: 'mas', title: 'Para saber más', hint: 'Referencias para seguir aprendiendo.' },
];
const TOTAL = SECTIONS.length + 1; // portada + 4 apartados
const S = { intro: 1, reto: 2, final: 3, mas: 4 };

/** Intentos fallidos necesarios para cada pista: 3, 5, 7… */
const hintAt = (i: number) => 3 + i * 2;

function useFitTitle(box: RefObject<HTMLDivElement | null>, title: RefObject<HTMLHeadingElement | null>, text: string, maxHeight = 0.5) {
  const [size, setSize] = useState<number | null>(null);
  useLayoutEffect(() => {
    const boxEl = box.current;
    const h1 = title.current;
    if (!boxEl || !h1) return;
    function fit() {
      if (!boxEl || !h1) return;
      const W = boxEl.clientWidth;
      const H = boxEl.clientHeight * maxHeight;
      let lo = 12;
      let hi = Math.max(lo, boxEl.clientHeight * 0.5);
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        h1.style.fontSize = `${mid}px`;
        const fits = h1.scrollWidth <= W + 1 && h1.scrollHeight <= H;
        if (fits) lo = mid;
        else hi = mid;
      }
      h1.style.fontSize = `${lo}px`;
      setSize(lo);
    }
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(boxEl);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [box, title, text, maxHeight]);
  return size;
}

/**
 * Portada brutalista: título condensado gigante. La parte del título que cae
 * sobre el bloque de color de la derecha se pinta del color del fondo.
 */
function DayCover({ info, open, onStart, done }: { info: DayInfo; open: boolean; onStart: () => void; done: boolean }) {
  const title = open ? info.title : 'Puerta cerrada';
  const boxRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const size = useFitTitle(boxRef, titleRef, title);
  const style = size ? { fontSize: `${size}px` } : undefined;
  return (
    <section className={`cover ${open ? `tone-${doorTone(info.day)}` : 'door--locked'}`} aria-labelledby="day-title">
      <div className="cover__box" ref={boxRef}>
        <div className="cover__block" aria-hidden="true">
          <span className="cover__blocknum">{String(info.day).padStart(2, '0')}</span>
          <Icon name={open ? info.icon : 'lock'} size={64} strokeWidth={1.25} className="cover__blockicon" />
        </div>

        <div className="cover__titlewrap">
          <h1 id="day-title" ref={titleRef} className="cover__title cover__title--solid" style={style}>{title}</h1>
          <span className="cover__title cover__title--outline" style={style} aria-hidden="true">{title}</span>
        </div>

        <div className="cover__sub">
          <span>Día {info.day}{done ? ' ✓' : ''}</span>
          {open && (
            <button type="button" className="cover__go" onClick={onStart} aria-label="Empezar el día">
              <Icon name="forward" size={26} strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="cover__lists">
          {open ? (
            <>
              <ul className="rawlist">
                {SECTIONS.map((s) => (
                  <li key={s.id}>{s.title}</li>
                ))}
              </ul>
              <ul className="rawlist">
                <li>{info.phrase}</li>
                <li>{done ? 'Completado' : '10–15 minutos'}</li>
              </ul>
            </>
          ) : (
            <ul className="rawlist">
              <li>Se abre al completar el día {info.day - 1}</li>
              <li><Link to="/">Volver al calendario</Link></li>
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function StepShell({ index, children, hint, hidden, wide }: { index: number; children: ReactNode; hint?: string; hidden?: boolean; wide?: boolean }) {
  const s = SECTIONS[index];
  return (
    <section className={`step${wide ? ' step--wide' : ''}`} aria-labelledby={`step-${s.id}`} hidden={hidden}>
      <header className="step__head">
        <span className="step__num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <div>
          <h2 id={`step-${s.id}`} className="step__title">{s.title}</h2>
          {(hint ?? s.hint) && <p className="step__hint">{hint ?? s.hint}</p>}
        </div>
      </header>
      <div className="step__scroll">{children}</div>
    </section>
  );
}

function Placeholder() {
  return <div className="step__body">Este día todavía no tiene contenido.</div>;
}

/* ---------------- Pistas (desplegable dentro del reto) ---------------- */
function HintsDrawer({ mod, day }: { mod: DayModule; day: number }) {
  const progress = useProgress();
  const p = progress.get(day);
  const solved = Boolean(p.solvedAt);
  const ready = mod.hints.filter((_, i) => solved || p.fails >= hintAt(i)).length;
  return (
    <details className="hintsdrawer">
      <summary>
        <Icon name="sparkles" size={16} />
        <span>Pistas</span>
        <span className="hintsdrawer__meta">
          {ready > 0 ? `${ready} de ${mod.hints.length} disponible${ready > 1 ? 's' : ''}` : `la primera se abre con ${hintAt(0)} intentos fallidos`}
          {' · '}intentos fallidos: {p.fails}
        </span>
      </summary>
      <ol className="hints__list">
        {mod.hints.map((h, i) => {
          const available = solved || p.fails >= hintAt(i);
          const revealed = i < p.hints;
          return (
            <li key={i} className={`hint${revealed ? ' is-open' : ''}${available ? '' : ' is-locked'}`}>
              <span className="hint__n">Pista {i + 1}</span>
              {revealed ? (
                <p>{h}</p>
              ) : available ? (
                <button type="button" className="pill" onClick={() => progress.hint(day, i + 1)} disabled={i > p.hints}>
                  {i > p.hints ? 'Abre antes la anterior' : 'Ver pista'}
                </button>
              ) : (
                <p className="hint__lock"><Icon name="lock" size={14} /> Tras {hintAt(i)} intentos fallidos</p>
              )}
            </li>
          );
        })}
      </ol>
      <p className="hints__count small">Nunca te damos la solución directa.</p>
    </details>
  );
}

/** Cada día monta su propia vista desde cero (sin arrastrar estado del día anterior). */
export function DayRoute() {
  const { n } = useParams();
  return <DayPage key={n} />;
}

function DayPage() {
  const { n } = useParams();
  const day = Number(n);
  const info = getDay(day);
  const navigate = useNavigate();
  const { canOpen } = useSettings();
  const progress = useProgress();
  const [step, setStep] = useState(0); // 0 = portada, 1..4 = apartados
  const [retoMounted, setRetoMounted] = useState(false);
  const [win, setWin] = useState<{ flag: string; title?: string; count?: number; total?: number } | null>(null);

  const open = info ? canOpen(day) : false;
  const { mod, error } = useDayModule(day, open);
  const p = progress.get(day);
  const solved = Boolean(p.solvedAt);

  // Al cambiar de día, volvemos a su portada.
  useEffect(() => {
    setStep(0);
    setRetoMounted(false);
    setWin(null);
    window.scrollTo(0, 0);
    if (info) document.title = `Día ${info.day} · ${info.title} · Ciber Adviento`;
    return () => {
      document.title = 'Ciber Adviento';
    };
  }, [info]);

  useEffect(() => {
    if (step === S.reto) {
      setRetoMounted(true);
      progress.start(day);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, day]);

  const { fail, extra, solve, flag: addFlag } = progress;
  // La flag se registra sola en cuanto el reto la suelta: no hay que teclearla.
  const modRef = useRef(mod);
  modRef.current = mod;
  const pRef = useRef(p);
  pRef.current = p;
  const onFlag = useCallback(
    (f: string) => {
      const m = modRef.current;
      const cur = pRef.current;
      if (!m) return;
      if (m.flags) {
        const hit = m.flags.find((x) => x.flag === f);
        if (!hit || cur.flags.includes(hit.id)) return;
        addFlag(day, hit.id);
        const count = cur.flags.length + 1;
        if (count >= m.flags.length) solve(day);
        pRef.current = { ...cur, flags: [...cur.flags, hit.id] };
        setWin({ flag: f, title: hit.title, count, total: m.flags.length });
        return;
      }
      if (cur.solvedAt) return;
      solve(day);
      pRef.current = { ...cur, solvedAt: Date.now() };
      setWin({ flag: f });
    },
    [day, addFlag, solve],
  );
  const onFail = useCallback(() => fail(day), [fail, day]);
  const onExtra = useCallback((id: string) => extra(day, id), [extra, day]);

  const go = useCallback((to: number) => setStep(Math.max(0, Math.min(TOTAL - 1, to))), []);

  // Flechas del teclado para avanzar/retroceder (salvo si se está escribiendo).
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable="true"], iframe')) return;
      if (e.key === 'ArrowRight') setStep((s) => Math.min(TOTAL - 1, s + 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!info) return <Navigate to="/" replace />;

  const last = step === TOTAL - 1;

  const challengeProps = { solved, extras: p.extras, flagsFound: p.flags, onFlag, onFail, onExtra };

  let body: ReactNode = null;
  if (step === 0 || !open) {
    body = <DayCover info={info} open={open} onStart={() => go(1)} done={solved} />;
  } else if (error) {
    body = <div className="step__body">No se ha podido cargar el día. Comprueba la conexión y vuelve a intentarlo.</div>;
  } else if (!mod) {
    body = <div className="step__body">Cargando el día…</div>;
  } else if (step === S.intro) {
    body = (
      <StepShell index={0} key="intro">
        <Lesson cards={mod.intro} onDone={() => go(S.reto)} />
      </StepShell>
    );
  } else if (step === S.final) {
    body = (
      <StepShell index={2} key="final">
        {solved || (mod.flags && p.flags.length > 0) ? (
          <div className="prose">
            <Blocks blocks={mod.outro} />
            {mod.Outro && <mod.Outro />}
          </div>
        ) : (
          <div className="locked-step">
            <Icon name="lock" size={28} />
            <p>La explicación final se abre al conseguir la flag. ¡Así no te destripamos el reto!</p>
            <button type="button" className="pill pill--strong" onClick={() => go(S.reto)}>Ir al reto</button>
          </div>
        )}
      </StepShell>
    );
  } else if (step === S.mas) {
    body = (
      <StepShell index={3} key="mas">
        <ul className="morelist">
          {mod.more.map((m) => (
            <li key={m.url}>
              <a href={m.url} target="_blank" rel="noreferrer noopener">
                <strong>{m.label}</strong>
                {m.note && <span>{m.note}</span>}
              </a>
            </li>
          ))}
        </ul>
        {mod.extras && mod.extras.length > 0 && (
          <div className="achievements">
            <h3>Logros del día · {mod.extras.filter((x) => p.extras.includes(x.id)).length} de {mod.extras.length}</h3>
            <ul>
              {mod.extras.map((x) => {
                const got = p.extras.includes(x.id);
                return (
                  <li key={x.id} className={got ? 'got' : ''}>
                    <Icon name={got ? 'star' : 'lock'} size={16} filled={got} /> {got ? x.label : 'Logro oculto: sigue explorando el reto'}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </StepShell>
    );
  }

  // El reto se queda montado (oculto) al cambiar de apartado para no perder lo hecho.
  const showReto = open && mod && step === S.reto;
  const reto =
    open && mod && retoMounted ? (
      <StepShell index={1} key="reto" hint={mod.mission} hidden={!showReto} wide>
        {solved && !mod.flags && <FlagReveal flag={mod.flag} text="Flag conseguida · día completado" />}
        <div className="challenge">
          <mod.Challenge {...challengeProps} />
        </div>
        <HintsDrawer mod={mod} day={day} />
      </StepShell>
    ) : null;

  return (
    <>
      <NavBar back />
      <main className={`page day tone-${doorTone(day)}`} key={day}>
        {step === S.reto && !mod && open ? <Placeholder /> : null}
        {step !== S.reto && body}
        {reto}
        {win && (
          <FlagWin
            {...win}
            onClose={() => setWin(null)}
            onFinal={() => {
              setWin(null);
              go(S.final);
            }}
          />
        )}

        {open && step > 0 && (
          <nav className="stepper" aria-label="Apartados del día">
            <button type="button" className="pill" onClick={() => go(step - 1)}>
              <Icon name="back" size={18} /> <span className="hide-sm">Anterior</span>
            </button>
            <ol className="stepper__track">
              {Array.from({ length: TOTAL }, (_, i) => (
                <li key={i}>
                  <button
                    type="button"
                    className={i === step ? 'is-current' : i < step ? 'is-done' : ''}
                    onClick={() => go(i)}
                    aria-label={i === 0 ? 'Portada' : SECTIONS[i - 1].title}
                    aria-current={i === step ? 'step' : undefined}
                  />
                </li>
              ))}
            </ol>
            {last ? (
              <button type="button" className="pill pill--strong" onClick={() => navigate('/')}>
                Volver al calendario <Icon name="forward" size={18} />
              </button>
            ) : (
              <button type="button" className="pill pill--strong" onClick={() => go(step + 1)}>
                <span className="hide-sm">Siguiente</span> <Icon name="forward" size={18} />
              </button>
            )}
          </nav>
        )}
      </main>
    </>
  );
}
