/**
 * Evaluador de expresiones aritméticas propio (descenso recursivo).
 * Prohibido eval()/new Function en todo el proyecto: esto lo sustituye.
 * Admite + - * / ^, paréntesis, decimales con punto o coma, "x" y "×" como por, "÷" como entre.
 */
type Tok = { t: 'num'; v: number } | { t: 'op'; v: string };

function tokenize(src: string): Tok[] | null {
  const s = src.replace(/×|x(?=\s*[\d(])/gi, '*').replace(/÷/g, '/').replace(/,(?=\d)/g, '.');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[\d.]/.test(c)) {
      let j = i;
      while (j < s.length && /[\d.]/.test(s[j])) j++;
      const v = Number(s.slice(i, j));
      if (Number.isNaN(v)) return null;
      out.push({ t: 'num', v });
      i = j;
      continue;
    }
    if ('+-*/^()'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    return null;
  }
  return out;
}

export function evaluate(src: string): number | null {
  const parsed = tokenize(src);
  if (!parsed || !parsed.length) return null;
  const toks: Tok[] = parsed;
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;

  function primary(): number {
    const tk = toks[p++];
    if (!tk) throw new Error('fin');
    if (tk.t === 'num') return tk.v;
    if (tk.v === '(') {
      const v = expr();
      if (!isOp(')')) throw new Error(')');
      p++;
      return v;
    }
    if (tk.v === '-') return -primary();
    throw new Error('token');
  }
  function power(): number {
    const b = primary();
    if (isOp('^')) {
      p++;
      return Math.pow(b, power());
    }
    return b;
  }
  function term(): number {
    let v = power();
    while (isOp('*') || isOp('/')) {
      const op = toks[p++].v;
      const r = power();
      v = op === '*' ? v * r : v / r;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  try {
    const v = expr();
    if (p !== toks.length || !Number.isFinite(v)) return null;
    return v;
  } catch {
    return null;
  }
}

/** Convierte "45 por 12 más 3" en "45 * 12 + 3". */
export function wordsToOps(text: string): string {
  return text
    .replace(/€|\beuros?\b/gi, ' ')
    .replace(/\bmultiplicado por\b|\bpor\b|\bveces\b/gi, '*')
    .replace(/\bdividido (entre|por)\b|\bentre\b/gi, '/')
    .replace(/\bm[aá]s\b/gi, '+')
    .replace(/\bmenos\b/gi, '-')
    .replace(/\belevado a\b/gi, '^');
}

/** Busca dentro de un texto la expresión aritmética más larga (con al menos un operador). */
export function extractMath(text: string): { expr: string; value: number } | null {
  const t = wordsToOps(text);
  const candidates = t.match(/[\d(][\d\s.,+\-*/x×÷^()]*[\d)]/gi) ?? [];
  let best: { expr: string; value: number } | null = null;
  for (const c of candidates) {
    if (!/[+\-*/x×÷^]/.test(c.replace(/^\d+[.,]\d+$/, ''))) continue;
    const value = evaluate(c);
    if (value === null) continue;
    if (!best || c.length > best.expr.length) best = { expr: c.trim(), value };
  }
  return best;
}

export function fmt(n: number): string {
  return Number.isInteger(n) ? n.toLocaleString('es-ES') : n.toLocaleString('es-ES', { maximumFractionDigits: 4 });
}
