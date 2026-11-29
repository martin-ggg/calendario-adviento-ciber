import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { Chips, Panel } from './ui';
import { Code } from './Blocks';

export interface TraceStep {
  kind: 'think' | 'tool' | 'result' | 'block';
  label: string;
  detail?: string;
}

export interface ChatMsg {
  from: 'user' | 'bot' | 'sys';
  text: ReactNode;
  win?: boolean;
}

/** Opción de diálogo (estilo videojuego conversacional). */
export interface ChatChoice {
  key: string;
  label: ReactNode;
  /** Opción que abre otro menú en vez de enviar un mensaje: se dibuja distinta. */
  menu?: boolean;
}

/**
 * Chat genérico de los días de agentes: burbujas, "escribiendo…", sugerencias.
 * Con `choices`, en lugar de escribir se elige entre opciones de diálogo (teclas 1–4).
 */
export function Chat({
  title,
  subtitle,
  messages,
  onSend,
  suggestions,
  busy,
  placeholder = 'Escribe un mensaje…',
  disabled,
  choices,
  onChoose,
  choicesTitle,
  choicesFooter,
}: {
  title: string;
  subtitle?: string;
  messages: ChatMsg[];
  onSend: (text: string) => void;
  suggestions?: string[];
  busy?: boolean;
  placeholder?: string;
  disabled?: boolean;
  choices?: ChatChoice[];
  onChoose?: (key: string) => void;
  choicesTitle?: ReactNode;
  choicesFooter?: ReactNode;
}) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);
  // Atajos de teclado 1–9 para elegir opción (si no se está escribiendo en otro campo).
  useEffect(() => {
    if (!choices || !onChoose) return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= choices!.length && !busy && !disabled) {
        e.preventDefault();
        onChoose!(choices![n - 1].key);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, onChoose, busy, disabled]);
  function send(t: string) {
    if (!t.trim() || busy || disabled) return;
    onSend(t.trim());
    setDraft('');
  }
  return (
    <div className="chat">
      <header className="chat__head">
        <span className="chat__avatar" aria-hidden="true"><Icon name="robot" size={18} /></span>
        <div className="chat__name">{title}{subtitle && <small>{subtitle}</small>}</div>
      </header>
      <div className="chat__log" ref={log} aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`bubble bubble--${m.from}${m.win ? ' bubble--win' : ''}`}>{m.text}</div>
        ))}
        {busy && (
          <div className="bubble bubble--bot" aria-label="El asistente está escribiendo">
            <span className="typing"><i /><i /><i /></span>
          </div>
        )}
      </div>
      {choices ? (
        <div className="chat__choices" role="group" aria-label="Opciones de respuesta">
          {choicesTitle && <p className="chat__choices-title">{choicesTitle}</p>}
          {choices.map((c, i) => (
            <button
              key={c.key}
              type="button"
              className={`choice${c.menu ? ' choice--menu' : ''}`}
              disabled={busy || disabled}
              onClick={() => onChoose?.(c.key)}
            >
              <span className="choice__n" aria-hidden="true">{i + 1}</span>
              <span className="choice__t">{c.label}</span>
            </button>
          ))}
          {choicesFooter}
        </div>
      ) : (
        <>
          {suggestions && <Chips items={suggestions} onPick={send} />}
          <form className="chat__form" onSubmit={(e) => { e.preventDefault(); send(draft); }}>
            <input className="input" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label="Mensaje" disabled={disabled} />
            <button className="btn" type="submit" disabled={busy || disabled} aria-label="Enviar"><Icon name="forward" size={18} /></button>
          </form>
        </>
      )}
    </div>
  );
}

const KIND: Record<TraceStep['kind'], { cls: string; label: string }> = {
  think: { cls: 't-think', label: 'Pensamiento' },
  tool: { cls: 't-tool', label: 'Herramienta' },
  result: { cls: 't-result', label: 'Resultado' },
  block: { cls: 't-block', label: 'Bloqueado' },
};

/**
 * Traza del agente (pensamiento → herramienta → resultado). Para no regalar pistas,
 * el detalle se desbloquea tras varios intentos fallidos o al conseguir la flag.
 */
export function Trace({ steps, unlocked, need }: { steps: TraceStep[]; unlocked: boolean; need: number }) {
  return (
    <Panel title="Traza del agente" aside={<span className="tag">{unlocked ? 'detalle completo' : `detalle tras ${need} fallos`}</span>}>
      {steps.length === 0 ? (
        <p className="trace--locked">Aquí verás qué "piensa" el agente y qué herramientas usa con cada mensaje.</p>
      ) : (
        <ol className="trace">
          {steps.map((s, i) => (
            <li key={i} className={KIND[s.kind].cls}>
              <b>{KIND[s.kind].label}</b>
              {s.label}
              {s.detail && (unlocked ? <pre>{s.detail}</pre> : <pre className="muted">[detalle oculto]</pre>)}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/** "Reglas internas" del agente: su código fuente real, visible al conseguir la flag. */
export function RulesReveal({ source, solved }: { source: string; solved: boolean }) {
  const [open, setOpen] = useState(false);
  if (!solved) return null;
  return (
    <Panel title="Las reglas internas del agente" aside={<button type="button" className="btn btn--ghost btn--sm" onClick={() => setOpen((o) => !o)}>{open ? 'Ocultar' : 'Ver el código'}</button>}>
      <p className="small muted" style={{ margin: 0 }}>
        Este "asistente inteligente" era un puñado de <code className="ic">if</code> y expresiones regulares. Los agentes con IA real
        son mucho más flexibles… y por eso aún más difíciles de blindar: no hay una lista de reglas que revisar.
      </p>
      {open && <div style={{ marginTop: 10, maxHeight: 420, overflow: 'auto' }}><Code code={source} lang="ts" title="agent.ts" /></div>}
    </Panel>
  );
}

/** Pequeña ayuda para simular que el agente "piensa" un momento. */
export function useAgentDelay() {
  const [busy, setBusy] = useState(false);
  function run(fn: () => void, ms = 650) {
    setBusy(true);
    window.setTimeout(() => {
      fn();
      setBusy(false);
    }, ms);
  }
  return { busy, run };
}

/** Normaliza texto para los clasificadores: minúsculas y sin tildes. */
export function norm(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}
