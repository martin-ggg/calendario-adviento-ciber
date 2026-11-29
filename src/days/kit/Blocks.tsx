import { useState, type ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import type { Block } from '../types';

/**
 * Mini-markdown en línea, seguro: **negrita**, `código`, _cursiva_, [texto](url).
 * Se trocea con una expresión regular y se generan elementos de React (nada de innerHTML).
 */
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;

export function md(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i} className="ic">{part.slice(1, -1)}</code>;
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (link) {
      const href = /^https:\/\//.test(link[2]) ? link[2] : '#';
      return (
        <a key={i} href={href} target="_blank" rel="noreferrer noopener" className="link">
          {link[1]}
        </a>
      );
    }
    return part;
  });
}

export function Code({ code, title, tone, lang }: { code: string; title?: string; tone?: 'bad' | 'good'; lang?: string }) {
  return (
    <figure className={`codeblock${tone ? ` codeblock--${tone}` : ''}`}>
      {(title || tone) && (
        <figcaption>
          {tone === 'bad' && <span className="codeblock__tag">✗ Vulnerable</span>}
          {tone === 'good' && <span className="codeblock__tag">✓ Corregido</span>}
          {title && <span>{title}</span>}
          {lang && <span className="codeblock__lang">{lang}</span>}
        </figcaption>
      )}
      <pre>
        <code>{code}</code>
      </pre>
    </figure>
  );
}

function Quiz({ q, options, answer, explain }: { q: string; options: string[]; answer: number; explain: string }) {
  const [pick, setPick] = useState<number | null>(null);
  const ok = pick === answer;
  return (
    <div className="quiz">
      <p className="quiz__q">{md(q)}</p>
      <div className="quiz__opts">
        {options.map((o, i) => (
          <button
            key={i}
            type="button"
            className={`opt${pick === i ? (ok ? ' is-ok' : ' is-bad') : ''}${pick !== null && i === answer ? ' is-answer' : ''}`}
            onClick={() => setPick(i)}
            aria-pressed={pick === i}
          >
            <span className="opt__key">{String.fromCharCode(65 + i)}</span> {md(o)}
          </button>
        ))}
      </div>
      {pick !== null && (
        <p className={`quiz__fb ${ok ? 'is-ok' : 'is-bad'}`} role="status">
          <strong>{ok ? '¡Exacto! ' : 'No exactamente. '}</strong>
          {md(explain)}
        </p>
      )}
    </div>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        if ('p' in b) return <p key={i}>{md(b.p)}</p>;
        if ('h' in b) return <h3 key={i}>{md(b.h)}</h3>;
        if ('list' in b) {
          const L = b.ordered ? 'ol' : 'ul';
          return (
            <L key={i} className="blist">
              {b.list.map((x, j) => (
                <li key={j}>{md(x)}</li>
              ))}
            </L>
          );
        }
        if ('term' in b)
          return (
            <p key={i} className="gloss">
              <span className="gloss__word">{b.term}</span>
              <span>{md(b.def)}</span>
            </p>
          );
        if ('code' in b) return <Code key={i} code={b.code} title={b.title} tone={b.tone} lang={b.lang} />;
        if ('compare' in b)
          return (
            <div key={i} className="compare">
              <Code code={b.compare.bad} tone="bad" title={b.compare.badTitle} lang={b.compare.lang} />
              <Code code={b.compare.good} tone="good" title={b.compare.goodTitle} lang={b.compare.lang} />
            </div>
          );
        if ('tip' in b)
          return (
            <p key={i} className="callout callout--tip">
              <Icon name="sparkles" size={18} /> <span>{md(b.tip)}</span>
            </p>
          );
        if ('warn' in b)
          return (
            <p key={i} className="callout callout--warn">
              <Icon name="flame" size={18} /> <span>{md(b.warn)}</span>
            </p>
          );
        if ('quiz' in b) return <Quiz key={i} {...b.quiz} />;
        return <div key={i}>{b.el}</div>;
      })}
    </>
  );
}
