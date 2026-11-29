import { useMemo, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';
import { analyze, comboWords, crackSeconds, humanTime, RATES, type SegKind } from './strength';

const FLAG = 'FLAG{l4_l0ngitud_g4n4}';
const YEARS_1000 = 1000 * 365.25 * 86400;
/** Bits necesarios para que una GPU (1e10/s) tarde 1000 años: log₂(1000 años × 1e10) ≈ 68. */
const TARGET_BITS = Math.ceil(Math.log2(YEARS_1000 * 1e10));

const KIND_LABEL: Record<SegKind, string> = {
  comun: 'contraseña común',
  palabra: 'palabra de diccionario',
  l33t: 'palabra con l33t',
  año: 'año',
  secuencia: 'secuencia de teclado',
  repetición: 'repetición',
  carácter: 'aleatorio',
};

const ALPHABETS = [
  { n: 10, label: 'Dígitos 0–9' },
  { n: 26, label: 'Minúsculas' },
  { n: 62, label: '+ Mayúsculas y números' },
  { n: 95, label: '+ Símbolos' },
];

/** Laboratorio de la lección: cada carácter es una "rueda" del candado que multiplica las combinaciones. */
function CombosLab() {
  const [n, setN] = useState(10);
  const [len, setLen] = useState(3);
  const bits = len * Math.log2(n);
  const whole = Math.floor(bits);
  return (
    <div className="panel" style={{ margin: '8px 0 14px' }}>
      <div className="chips" role="group" aria-label="Qué puede ir en cada rueda">
        {ALPHABETS.map((a) => (
          <button key={a.n} type="button" className="chip" aria-pressed={n === a.n} onClick={() => setN(a.n)}>
            {a.label} ({a.n})
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLen((l) => Math.max(1, l - 1))} aria-label="Quitar un carácter">−</button>
        <strong>{len} {len === 1 ? 'carácter' : 'caracteres'}</strong>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLen((l) => Math.min(20, l + 1))} aria-label="Añadir un carácter">+</button>
      </div>
      <div className="wheels" aria-hidden="true">
        {Array.from({ length: len }, (_, i) => (
          <span key={i} style={{ display: 'contents' }}>
            {i > 0 && <span>×</span>}
            <b>{n}</b>
          </span>
        ))}
      </div>
      <p style={{ margin: '4px 0' }} aria-live="polite">
        = <strong>{comboWords(bits)}</strong> {/[a-z]$/.test(comboWords(bits)) ? 'de ' : ''}combinaciones · una GPU las prueba todas{' '}
        <strong>{bits < Math.log2(1e10) ? 'en menos de un segundo' : `en ${humanTime(crackSeconds(bits, 1e10))}`}</strong>
      </p>
      <p className="muted small" style={{ margin: '10px 0 0' }}>
        Ese número equivale a duplicar <strong>{bits.toLocaleString('es-ES', { maximumFractionDigits: 1 })}</strong> veces partiendo de 1 (eso son los <em>bits</em>, en la siguiente tarjeta):
      </p>
      <div className="doubles" aria-hidden="true">
        {Array.from({ length: Math.min(whole, 140) }, (_, i) => <i key={i} />)}
        {bits > whole + 0.05 && <i className="is-part" />}
      </div>
    </div>
  );
}

const PAIRS: [string, string][] = [
  ['P@ssw0rd2024', 'kfjqowmzpa'],
  ['Xk9#qZ', 'zqmvtrplkwbn'],
  ['M4dr1d2024!', 'gatonubeescalerafaro'],
];

function Warmup({ onFail, onAllRight }: { onFail: () => void; onAllRight: (clean: boolean) => void }) {
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  if (round >= PAIRS.length) {
    return <Feedback kind="ok">Calentamiento superado. Ahora, la misión de verdad 👇</Feedback>;
  }
  const pair = PAIRS[round];
  const a = pair.map((p) => analyze(p));
  const best = a[0].bits > a[1].bits ? 0 : 1;
  function choose(i: number) {
    if (pick !== null) return;
    setPick(i);
    if (i !== best) {
      setMistakes((m) => m + 1);
      onFail();
    }
  }
  return (
    <Panel title={`Calentamiento ${round + 1}/${PAIRS.length} · ¿Cuál tardaría más en romperse?`}>
      <div className="quiz__opts">
        {pair.map((p, i) => (
          <button
            key={p}
            type="button"
            className={`opt${pick !== null && i === best ? ' is-ok' : ''}${pick === i && i !== best ? ' is-bad' : ''}`}
            onClick={() => choose(i)}
          >
            <span className="opt__key">{i ? 'B' : 'A'}</span>
            <code className="mono">{p}</code>
            {pick !== null && <span className="muted" style={{ marginLeft: 'auto' }}>{humanTime(crackSeconds(a[i].bits, 1e10))}</span>}
          </button>
        ))}
      </div>
      {pick !== null && (
        <>
          {/* Un solo string: Feedback solo interpreta **negrita** si recibe texto plano. */}
          <Feedback kind={pick === best ? 'ok' : 'bad'}>
            {`${pick === best ? 'Bien visto.' : 'Pues no.'} ${
              a[1 - best].smart
                ? `**${pair[1 - best]}** parece compleja, pero un atacante prueba antes palabras, sustituciones tipo l33t (a→@, o→0) y años: la trocea en pocos patrones.`
                : `**${pair[1 - best]}** usa más tipos de caracteres, pero es más corta: cada carácter extra multiplica el trabajo.`
            }`}
          </Feedback>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const nextRound = round + 1;
              setRound(nextRound);
              setPick(null);
              if (nextRound >= PAIRS.length) onAllRight(mistakes === 0);
            }}
          >
            Continuar
          </button>
        </>
      )}
    </Panel>
  );
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(true);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const a = useMemo(() => analyze(pw), [pw]);
  const onlyLower = pw.length > 0 && /^[a-z]+$/.test(pw);
  const fastSecs = crackSeconds(a.bits, 1e10);
  const strong = fastSecs >= YEARS_1000;
  const pct = Math.min(100, (a.bits / 80) * 100);

  function check() {
    if (!pw) return;
    if (!onlyLower) {
      onFail();
      setFb({ kind: 'bad', text: 'La misión exige **solo minúsculas de la a a la z**: sin mayúsculas, números, símbolos, espacios ni ñ.' });
      return;
    }
    if (!strong) {
      onFail();
      setFb({ kind: 'bad', text: `Con una GPU caería en **${humanTime(fastSecs)}**. Necesitas al menos 1000 años. ¿Qué pasa si la alargas?` });
      return;
    }
    const words = a.segments.filter((s) => s.kind === 'palabra').length;
    if (words >= 4) onExtra('passphrase');
    setFb({ kind: 'ok', text: `¡Aguanta **${humanTime(fastSecs)}** con solo 26 letras posibles! La longitud manda.` });
    onFlag(FLAG);
  }

  return (
    <>
      <Warmup onFail={onFail} onAllRight={(clean) => clean && onExtra('warmup')} />
      <Panel
        title="Misión · solo minúsculas, más de 1000 años"
        aside={<span className="tag">Todo se calcula en tu navegador</span>}
      >
        <p className="muted" style={{ marginTop: 0 }}>
          Crea una contraseña que, con un ataque offline con GPU (10 000 millones de intentos por segundo), tarde más de
          1000 años en caer. Regla: solo letras minúsculas <code className="ic">a–z</code>. No escribas una contraseña tuya de verdad.
        </p>
        <form
          className="row2"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <input
            className="input input--mono"
            type={show ? 'text' : 'password'}
            value={pw}
            onChange={(e) => {
              setPw(e.target.value);
              setFb(null);
            }}
            placeholder="escribe aquí…"
            aria-label="Contraseña de prueba"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
          />
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShow((s) => !s)}>
            {show ? 'Ocultar' : 'Mostrar'}
          </button>
          <button type="submit" className="btn btn--accent">Comprobar</button>
        </form>

        <div className="meter" style={{ margin: '14px 0 4px' }} aria-hidden="true">
          <i style={{ width: `${pct}%`, background: strong ? 'var(--ok)' : a.bits > 40 ? 'var(--gold)' : 'var(--bad)' }} />
        </div>
        <p className="muted small" style={{ margin: '0 0 12px' }}>
          {pw ? `${a.bits.toLocaleString('es-ES', { maximumFractionDigits: 1 })} de los ~${TARGET_BITS} bits que hacen falta para 1000 años` : `Objetivo: ~${TARGET_BITS} bits (duplicaciones)`}
        </p>

        <div className="grid3">
          <div>
            <div className="bigstat" style={{ fontSize: 'clamp(22px, 3.2vw, 32px)' }}>{pw ? humanTime(fastSecs) : '—'}</div>
            <span className="muted">en romperse con una GPU</span>
          </div>
          <div>
            <div className="bigstat">{a.bits.toLocaleString('es-ES', { maximumFractionDigits: 1 })}</div>
            <span className="muted">bits: el atacante tendría que probar unas {comboWords(a.bits)} {/[a-z]$/.test(comboWords(a.bits)) ? 'de ' : ''}combinaciones</span>
          </div>
          <div>
            <div className="bigstat">×26</div>
            <span className="muted">
              cada letra al azar que añadas (+4,7 bits){onlyLower ? ` → ${humanTime(crackSeconds(a.bits + Math.log2(26), 1e10))}` : ''}
            </span>
          </div>
        </div>

        {pw && (
          <>
            <h4 className="muted" style={{ margin: '16px 0 6px' }}>Cómo la ve un atacante</h4>
            <div className="blocks" aria-label="Trozos detectados">
              {a.segments.map((s, i) => (
                <span
                  key={i}
                  title={`${KIND_LABEL[s.kind]} · ${s.bits.toFixed(1)} bits`}
                  style={{ background: s.kind === 'carácter' ? 'var(--on)' : s.kind === 'palabra' ? 'var(--steel-2)' : 'var(--red)' }}
                >
                  {s.text} · {KIND_LABEL[s.kind]}
                </span>
              ))}
            </div>
            <table className="table" style={{ marginTop: 12 }}>
              <tbody>
                {RATES.map((r) => (
                  <tr key={r.id}>
                    <td>{r.label}<br /><span className="muted small">{r.note}</span></td>
                    <td style={{ fontWeight: 700 }}>{humanTime(crackSeconds(a.bits, r.rate))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="blist small" style={{ marginTop: 10 }}>
              <li>{onlyLower ? '✅' : '❌'} Solo minúsculas a–z</li>
              <li>{strong ? '✅' : '❌'} Más de 1000 años con GPU</li>
            </ul>
          </>
        )}
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: 'Demuestra que una contraseña solo con minúsculas puede ser más fuerte que una llena de símbolos.',
  intro: [
    {
      title: '¿Cómo se rompe una contraseña?',
      blocks: [
        { p: 'Casi nunca adivinando "a mano". Cuando roban la base de datos de una web, el atacante se lleva los **hashes** de las contraseñas (mañana lo verás) y prueba candidatas en su propio ordenador, sin límite de intentos: es un ataque **offline**.' },
        { term: 'Brute force', def: 'fuerza bruta: probar todas las combinaciones posibles, una a una.' },
        { p: 'Una sola tarjeta gráfica puede probar **miles de millones** de contraseñas por segundo contra un hash rápido como MD5 o SHA-256.' },
      ],
    },
    {
      title: 'Una contraseña es un candado de ruedas',
      blocks: [
        { p: 'Piensa en el candado de una bici con **3 ruedas** de 0 a 9. Cada rueda tiene 10 posiciones, así que hay 10 × 10 × 10 = **1000** combinaciones. Si el ladrón las prueba todas, acaba abriéndolo.' },
        { p: 'Una contraseña funciona igual: **cada carácter es una rueda**. Lo que cambia es cuántas posiciones tiene cada una (26 si solo usas minúsculas, 95 si usas de todo) y cuántas ruedas pones.' },
        { p: 'Juega con el candado: cambia qué puede ir en cada rueda y añade o quita ruedas. ¿Qué hace crecer más el número?' },
        { el: <CombosLab /> },
        { p: 'Pasar de minúsculas a "de todo" hace cada rueda unas 4 veces más grande. Pero **añadir una rueda** multiplica el total por 26 como mínimo, y puedes añadir todas las que quieras.' },
        { quiz: { q: '¿Qué candado tiene más combinaciones?', options: ['8 ruedas de 95 (mayúsculas, números y símbolos)', '14 ruedas de 26 (solo minúsculas)'], answer: 1, explain: '95⁸ ≈ 6,6 mil billones y 26¹⁴ ≈ 64 trillones: **unas diez mil veces más** con solo minúsculas.' } },
      ],
    },
    {
      title: 'Bits: contar duplicaciones',
      blocks: [
        { p: 'Los números de combinaciones se vuelven enormes enseguida, así que en seguridad se cuentan de otra forma: **cuántas veces hay que duplicar** (empezando en 1) para llegar a ese número.' },
        { code: '1 → 2 → 4 → 8 → 16 → 32 → … → 1024\n    1   2   3   4    5           10 duplicaciones\n\n1000 combinaciones ≈ 10 duplicaciones = 10 bits', title: 'Duplicar y contar' },
        { p: 'A cada duplicación la llamamos **1 bit**. La regla práctica: **un bit más = el doble de trabajo para el atacante**.' },
        { term: 'Entropía', def: 'cuántos bits (duplicaciones) mide la sorpresa de una contraseña: cuántas veces habría que duplicar para cubrir todas las opciones.' },
        { p: '¿Y por qué salen decimales? Una letra tiene 26 opciones. Duplicando 4 veces llegas a 16 (te quedas corto) y 5 veces a 32 (te pasas). 26 cae **entre medias**: hacen falta unas **4,7 duplicaciones**.' },
        { code: 'cada rueda con…   opciones   bits (duplicaciones)\nminúsculas           26          4,7\n+ mayúsculas         52          5,7\n+ números            62          6,0\n+ símbolos           95          6,6', title: 'Bits por carácter' },
        { warn: 'Ojo: no son los bits de la memoria. Guardar una letra en el ordenador ocupa 8 bits (un `char`), siempre un número entero. Estos bits miden **cuánto cuesta adivinarla**, por eso pueden tener decimales.' },
        { tip: 'Para quien le gusten las mates: duplicar x veces es 2ˣ, así que los bits son log₂(combinaciones). Con L caracteres de N opciones: **bits = L × log₂ N**.' },
      ],
    },
    {
      title: 'Pero los atacantes no son tontos',
      blocks: [
        { p: 'La cuenta del candado solo vale si cada rueda se gira **al azar**. Las personas no lo somos: usamos palabras, nombres, años y cambios previsibles como `a→@` u `o→0`. Los atacantes prueban primero eso, con diccionarios y reglas.' },
        { p: 'Por eso `P@ssw0rd2024` es débil: para un atacante son tres trozos (palabra común + l33t + año), no doce caracteres aleatorios.' },
        { term: 'l33t', def: 'escritura "leet": cambiar letras por números o símbolos parecidos (e→3, a→4). Las herramientas de cracking lo prueban automáticamente.' },
        { tip: 'Hoy usarás un estimador como el de **zxcvbn** (Dropbox): trocea tu contraseña en patrones y calcula lo que le costaría a un atacante listo.' },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Recuerda el candado: cada letra al azar es una rueda más y multiplica el tiempo por 26. Fíjate en cuánto sube el tiempo al añadir una letra.',
    'Hacen falta unos 69 bits (duplicaciones). Cada letra al azar suma 4,7; pero una palabra del diccionario cuenta como una sola "rueda" de unas 10 000 palabras (≈13 bits), no 4,7 por cada letra.',
    'Prueba con 15 o más letras sin sentido, o con 6 palabras sin relación entre ellas escritas juntas (por ejemplo, cosas que veas a tu alrededor).',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Has comprobado que **la longitud gana**: 15 minúsculas aleatorias (≈70 bits) aguantan más que 8 caracteres con símbolos (≈52 bits), y que lo que parece complejo (`P@ssw0rd2024`) puede ser trivial si sigue patrones humanos.' },
    { p: 'Calcular el tiempo así es una estimación: supone que el atacante sabe cómo construiste la contraseña. Es justo lo que hay que suponer en seguridad (principio de Kerckhoffs: el secreto debe ser la clave, no el método).' },
    { h: 'Qué debe hacer una web (NIST SP 800-63B)' },
    {
      compare: {
        lang: 'js',
        badTitle: 'Reglas de composición',
        goodTitle: 'Longitud + lista negra',
        bad: `// Obliga a mayúsculas, número y símbolo…
// y la gente acaba poniendo "Verano2024!"
if (pw.length < 8 ||
    !/[A-Z]/.test(pw) ||
    !/[0-9]/.test(pw) ||
    !/[^A-Za-z0-9]/.test(pw)) {
  error('Contraseña no válida');
}
// …y además caduca cada 90 días`,
        good: `// Mínimo 15 (o 8 si hay 2FA), máximo largo (64+)
// Se admiten espacios y cualquier carácter
if (pw.length < 15) error('Usa al menos 15 caracteres');
// Rechaza contraseñas filtradas o muy comunes
if (await estaEnFiltraciones(pw)) error('Esa contraseña ya ha aparecido en filtraciones');
// Medidor tipo zxcvbn para orientar, sin reglas raras
// Sin caducidad forzosa salvo sospecha de robo`,
      },
    },
    { h: 'Cómo defenderte' },
    {
      list: [
        'Usa un **gestor de contraseñas**: una contraseña larga y distinta por web, sin memorizarlas.',
        'Para la que sí memorizas (la del gestor), una **frase de contraseña** de 5–6 palabras al azar.',
        'Activa **2FA** (día 5): aunque roben la contraseña, no basta.',
        'Si desarrollas: guarda las contraseñas con un hash **lento** (Argon2id, bcrypt) y con sal (día 3). Así cada intento le cuesta mucho más al atacante.',
      ],
    },
  ],
  more: [
    { label: 'NIST SP 800-63B', url: 'https://pages.nist.gov/800-63-4/sp800-63b.html', note: 'La guía oficial de EE. UU. sobre autenticación: longitud sí, reglas de composición no.' },
    { label: 'OWASP Authentication Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', note: 'Buenas prácticas para implementar logins.' },
    { label: 'xkcd 936: Password Strength', url: 'https://xkcd.com/936/', note: 'La viñeta de "correct horse battery staple".' },
    { label: 'zxcvbn (Dropbox)', url: 'https://github.com/dropbox/zxcvbn', note: 'El estimador realista en el que se inspira el reto.' },
    { label: 'Have I Been Pwned · Passwords', url: 'https://haveibeenpwned.com/Passwords', note: 'Comprueba si una contraseña ha aparecido en filtraciones (con k-anonimato).' },
  ],
  extras: [
    { id: 'warmup', label: 'Calentamiento perfecto: los 3 sin fallar' },
    { id: 'passphrase', label: 'Frase de contraseña: lo lograste con 4+ palabras' },
  ],
};

export default day;
