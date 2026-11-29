import { useEffect, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';
import { totp, type TotpSteps } from '../../lib/crypt';

const FLAG = 'FLAG{3l_s3cr3t0_3s_l4_ll4v3}';
const VICTIM_SECRET = 'JBSWY3DPEHPK3PXP';

/** Otras cuentas del archivo exportado: señuelos con semillas válidas pero de otros servicios o usuarios. */
const DECOYS = [
  { secret: 'MFRGGZDFMZTWQ2LKNNWG23TP', what: 'su cuenta de Google' },
  { secret: 'GEZDGNBVGY3TQOJQ', what: 'su Instagram' },
  { secret: 'KRUGKIDROVUWG2ZA', what: 'el entorno de **pruebas** de la clínica, no el real' },
  { secret: 'ORSXG5BAON2HE2LO', what: 'la cuenta compartida de **recepción**, no la de lucia.g' },
  { secret: 'GNQXI2DFMRSXI3DF', what: 'su cuenta de Steam' },
];

const EXPORT_FILE = `# AuthBackup 3.8 · exportación en texto plano
# Dispositivo: Pixel 7 (Lucía) · 2026-11-03 18:42:07
# Cuentas: 6 · cifrado: NO
# ¡Guarda este archivo en un lugar seguro!

[1] Google
otpauth://totp/Google:lucia.garcia%40gmail.example?secret=${DECOYS[0].secret}&issuer=Google&algorithm=SHA1&digits=6&period=30

[2] Instagram
otpauth://totp/Instagram:lu.garcia.92?secret=${DECOYS[1].secret}&issuer=Instagram&algorithm=SHA1&digits=6&period=30

[3] Clínica Sonrisas (pruebas)
otpauth://totp/ClinicaSonrisas-Staging:lucia.g?secret=${DECOYS[2].secret}&issuer=ClinicaSonrisas-Staging&algorithm=SHA1&digits=6&period=30

[4] Clínica Sonrisas
otpauth://totp/ClinicaSonrisas:recepcion?secret=${DECOYS[3].secret}&issuer=ClinicaSonrisas&algorithm=SHA1&digits=6&period=30

[5] Clínica Sonrisas
otpauth://totp/ClinicaSonrisas:lucia.g?secret=${VICTIM_SECRET}&issuer=ClinicaSonrisas&algorithm=SHA1&digits=6&period=30

[6] Steam
otpauth://totp/Steam:lugarcia92?secret=${DECOYS[4].secret}&issuer=Steam&algorithm=SHA1&digits=5&period=30`;

/** Describe un desplazamiento en segundos y en qué ventana de 30 s cae respecto a la actual. */
function describeShift(offset: number, diff: number) {
  const when = offset === 0 ? 'ahora' : offset > 0 ? `dentro de ${offset} s` : `hace ${-offset} s`;
  const win =
    diff === 0 ? 'misma ventana que ahora'
    : diff === 1 ? 'ventana siguiente'
    : diff === -1 ? 'ventana anterior'
    : diff > 0 ? `${diff} ventanas adelante`
    : `${-diff} ventanas atrás`;
  return { when, win };
}

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function useTotp(secret: string, unix: number) {
  const [s, setS] = useState<TotpSteps | null>(null);
  const [err, setErr] = useState('');
  const counter = Math.floor(unix / 30);
  useEffect(() => {
    let alive = true;
    totp(secret, counter * 30)
      .then((r) => {
        if (alive) {
          setS(r);
          setErr('');
        }
      })
      .catch((e: Error) => {
        if (alive) {
          setS(null);
          setErr(e.message);
        }
      });
    return () => {
      alive = false;
    };
  }, [secret, counter]);
  return { steps: s, err };
}

function Steps({ s }: { s: TotpSteps }) {
  const h = s.hmacHex;
  return (
    <ol className="blist small" style={{ marginBottom: 0 }}>
      <li>Contador = ⌊tiempo Unix / 30⌋ = <code className="ic">{s.counter}</code> → 8 bytes <code className="ic">{s.counterHex}</code></li>
      <li>
        HMAC-SHA1(secreto, contador) ={' '}
        <code className="ic break">
          {h.slice(0, s.offset * 2)}
          <span className="diff">{h.slice(s.offset * 2, s.offset * 2 + 8)}</span>
          {h.slice(s.offset * 2 + 8, -1)}
          <strong>{h.slice(-1)}</strong>
        </code>
      </li>
      <li>Último medio byte = <code className="ic">{h.slice(-1)}</code> → desplazamiento {s.offset}: se cogen 4 bytes <code className="ic">{s.slice}</code></li>
      <li>Se quita el bit de signo → <code className="ic">{s.binary}</code></li>
      <li><code className="ic">{s.binary} mod 1 000 000</code> = <strong className="mono">{s.code}</strong></li>
    </ol>
  );
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const now = useNow();
  const unix = now / 1000;

  const [calcSecret, setCalcSecret] = useState('');
  const [offset, setOffset] = useState(0);
  const calc = useTotp(calcSecret.trim() || 'A', unix + offset);
  const nowCounter = Math.floor(unix / 30);
  const shiftCounter = Math.floor((unix + offset) / 30);
  const diff = shiftCounter - nowCounter;
  const shift = describeShift(offset, diff);

  const [code, setCode] = useState('');
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [locked, setLocked] = useState(0);

  async function login() {
    if (locked > Date.now()) {
      setFb({ kind: 'bad', text: 'Demasiados intentos: cuenta bloqueada unos segundos. Adivinar no es el camino (1 entre 1 000 000).' });
      return;
    }
    const t = Date.now() / 1000;
    const [prev, cur, next] = await Promise.all([totp(VICTIM_SECRET, t - 30), totp(VICTIM_SECRET, t), totp(VICTIM_SECRET, t + 30)]);
    const c = code.trim();
    if (c === cur.code || c === prev.code || c === next.code) {
      if (c === prev.code && c !== cur.code) onExtra('window');
      setFb({ kind: 'ok', text: 'Código aceptado. Has entrado en la cuenta de Lucía: tenías su contraseña **y** la semilla de su 2FA.' });
      onFlag(FLAG);
      return;
    }
    onFail();
    const old = await totp(VICTIM_SECRET, t - 90);
    for (const d of DECOYS) {
      const codes = await Promise.all([-30, 0, 30].map((w) => totp(d.secret, t + w)));
      if (codes.some((x) => x.code === c)) {
        setFb({ kind: 'bad', text: `Código incorrecto. Ese código es de ${d.what}. Busca en el archivo la cuenta exacta de este login.` });
        setCode('');
        return;
      }
    }
    if (c === old.code) setFb({ kind: 'bad', text: 'Ese código ya caducó: el servidor solo acepta la ventana actual y la anterior/siguiente (±30 s).' });
    else setFb({ kind: 'bad', text: 'Código incorrecto.' });
    setLocked((l) => (l > Date.now() ? l : 0));
    setCode('');
  }

  return (
    <>
      <Panel title="Archivo encontrado · copia-authenticator.txt">
        <p className="muted small" style={{ marginTop: 0 }}>
          Lucía exportó todos sus códigos 2FA a un archivo sin cifrar en una carpeta compartida. Ya tenías su contraseña por un phishing.
        </p>
        <pre className="codeblock" style={{ padding: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 12.5, maxHeight: 300, overflow: 'auto' }}>
          {EXPORT_FILE}
        </pre>
      </Panel>

      <div className="grid2">
        <Panel title="Calculadora TOTP (RFC 6238)">
          <label className="field">
            <span>Semilla en Base32</span>
            <input className="input input--mono" value={calcSecret} onChange={(e) => setCalcSecret(e.target.value)} placeholder="Pega aquí una semilla…" spellCheck={false} autoCapitalize="characters" />
          </label>
          {calcSecret.trim() ? (
            calc.err ? (
              <Feedback kind="bad">{calc.err}</Feedback>
            ) : (
              calc.steps && (
                <>
                  <p className="muted small" style={{ margin: '4px 0' }}>
                    Código de {shift.when}{offset !== 0 && ` (${shift.win})`}:
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div className="bigstat mono">{calc.steps.code}</div>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCode(calc.steps!.code)}>
                      Usar en el login →
                    </button>
                  </div>
                </>
              )
            )
          ) : (
            <p className="muted small">Introduce una semilla para generar sus códigos.</p>
          )}

          <details className="totp-time" style={{ marginTop: 14 }}>
            <summary className="small"><strong>Viajar en el tiempo</strong> (opcional) · {offset === 0 ? 'ahora' : `${offset > 0 ? '+' : '−'}${Math.abs(offset)} s`}</summary>
            <p className="muted small">
              Para resolver el reto basta con <strong>ahora</strong>. Esta barra adelanta o atrasa el reloj segundo a segundo. Muévela poco a
              poco: el código no cambia hasta que el contador salta a la siguiente ventana de 30 s, porque se redondea hacia abajo.
            </p>
            <label className="field">
              <span>Reloj: {shift.when} · {shift.win}</span>
              <input
                type="range" min={-90} max={90} step={1} value={offset}
                onChange={(e) => setOffset(+e.target.value)}
                aria-valuetext={`${shift.when}, ${shift.win}`}
              />
            </label>
            <div className="row2 small" style={{ justifyContent: 'space-between' }}>
              <span className="muted">−90 s</span>
              <span className="muted">ahora</span>
              <span className="muted">+90 s</span>
            </div>
            <pre className="codeblock" style={{ padding: 10, fontSize: 12.5, margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>
              {`${'ahora'.padEnd(15)}⌊${Math.floor(unix)} / 30⌋ = ${nowCounter}
${shift.when.padEnd(15)}⌊${Math.floor(unix + offset)} / 30⌋ = ${shiftCounter}${diff === 0 ? '  ← mismo código' : `  ← ${diff > 0 ? '+' : ''}${diff}: código nuevo`}`}
            </pre>
            <p style={{ margin: '8px 0 0' }}>
              {Math.abs(diff) <= 1 ? (
                <span className="tag tag--ok">{diff === 0 ? 'El servidor lo acepta' : 'El servidor lo acepta por tolerancia (±1 ventana)'}</span>
              ) : (
                <span className="tag tag--bad">El servidor lo rechaza: está a más de una ventana de ahora</span>
              )}
            </p>
          </details>

          {calcSecret.trim() && calc.steps && !calc.err && (
            <details style={{ marginTop: 10 }}>
              <summary className="small">Ver cómo se calcula</summary>
              <Steps s={calc.steps} />
            </details>
          )}
        </Panel>

        <Panel title="Login · clinica-sonrisas.example">
          <form onSubmit={(e) => { e.preventDefault(); login(); }}>
            <label className="field"><span>Usuario</span><input className="input" value="lucia.g" readOnly /></label>
            <label className="field"><span>Contraseña</span><input className="input" type="password" value="sonrisa123" readOnly /></label>
            <label className="field">
              <span>Código de verificación (6 dígitos)</span>
              <input className="input input--mono" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
            </label>
            <button type="submit" className="btn btn--accent" disabled={code.length !== 6}>Entrar</button>
          </form>
          {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
        </Panel>
      </div>
    </>
  );
}

const day: DayModule = {
  mission: 'Tienes la contraseña de Lucía, pero su cuenta pide un código 2FA. Entra igualmente.',
  intro: [
    {
      title: 'Dos factores mejor que uno',
      blocks: [
        { p: 'La autenticación en dos pasos (**2FA**) pide dos pruebas de tipos distintos:' },
        { list: ['Algo que **sabes**: la contraseña.', 'Algo que **tienes**: el móvil, una llave USB.', 'Algo que **eres**: la huella o la cara.'] },
        { p: 'Si roban tu contraseña, el atacante necesita además tu móvil.' },
        { term: '2FA / MFA', def: 'two-factor / multi-factor authentication: autenticación de dos o varios factores.' },
      ],
    },
    {
      title: 'Cómo funciona TOTP',
      blocks: [
        { p: 'Al activar el 2FA, la web y tu app comparten una **semilla** secreta (el QR que escaneas). Desde entonces, los dos calculan lo mismo cada 30 segundos, sin conectarse entre sí:' },
        { code: 'contador = ⌊tiempo_unix / 30⌋\ncódigo   = HMAC-SHA1(semilla, contador) → recortado a 6 dígitos', title: 'TOTP (RFC 6238)' },
        { term: 'Tiempo Unix', def: 'segundos transcurridos desde el 1 de enero de 1970 (UTC). Es igual en todo el mundo, sin zonas horarias.' },
        { p: 'Dividir entre 30 y redondear hacia abajo hace que el contador solo cambie **cada 30 segundos**: es el número de la "ventana" de tiempo actual.' },
        { code: 'tiempo Unix      ÷ 30            contador\n1795000000  →  59833333,33  →  59833333\n1795000015  →  59833333,83  →  59833333   mismo contador = mismo código\n1795000020  →  59833334,00  →  59833334   cambia → código nuevo', title: 'Ventanas de 30 s' },
        { term: 'TOTP', def: 'time-based one-time password: contraseña de un solo uso basada en el tiempo.' },
        { term: 'HMAC', def: 'hash con clave: solo quien tiene la clave puede calcularlo.' },
      ],
    },
    {
      title: '¿Por qué caduca cada 30 segundos?',
      blocks: [
        { p: 'Si alguien ve tu código (por encima del hombro, en una captura), solo le sirve unos segundos. Y adivinarlo es una posibilidad entre un millón, con intentos limitados.' },
        { quiz: { q: '¿Qué tiene que robar un atacante para generar tus códigos para siempre?', options: ['Un código cualquiera', 'La semilla (el QR inicial)', 'La hora de tu móvil'], answer: 1, explain: 'Con la semilla puede calcular **todos** los códigos futuros: es la verdadera llave.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'El archivo tiene 6 cuentas. Fíjate en el login: dominio clinica-sonrisas y usuario lucia.g. Busca la URL otpauth:// que coincide exactamente (ojo con "Staging" y "recepcion").',
    'En esa URL, el parámetro secret= (hasta el siguiente &) es la semilla de Lucía para la clínica.',
    'Pega esa semilla en la calculadora TOTP: generará los mismos códigos que el móvil de Lucía, porque el algoritmo es público y el tiempo es el mismo para todos.',
    'No toques la barra de tiempo (déjala en "ahora"): pulsa "Usar en el login" y entra rápido: el código solo vale unos 30 segundos.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'TOTP no envía nada por la red: el servidor y la app calculan el mismo código porque comparten **semilla** y **hora**. Al tener la semilla de Lucía, tu calculadora se convirtió en un clon de su móvil.' },
    { p: 'El servidor acepta también el código anterior y el siguiente (±30 s) para tolerar relojes desajustados. Por eso un código "recién caducado" a veces todavía funciona.' },
    {
      compare: {
        lang: 'js',
        badTitle: 'Verificación descuidada',
        goodTitle: 'Verificación correcta',
        bad: `// Semilla en texto plano en la BD y sin límite de intentos
if (req.body.code === totp(user.secret)) login(user);
// Además: códigos reutilizables dentro de la misma ventana`,
        good: `const secret = decrypt(user.secretCifrado);   // semilla cifrada en reposo
if (intentos(user) > 5) return bloquear(user);   // límite de intentos
const ok = [-1, 0, 1].some(w =>
  timingSafeEqual(code, totp(secret, ahora + w * 30)));
if (ok && contador > user.ultimoContadorUsado) { // un solo uso
  user.ultimoContadorUsado = contador;
  login(user);
}`,
      },
    },
    { warn: 'TOTP **no** protege contra el phishing en tiempo real: una web falsa puede pedirte la contraseña y el código y usarlos al instante. Las **passkeys / FIDO2** sí, porque la firma está ligada al dominio real.' },
    { h: 'Cómo defenderte' },
    { list: ['Activa 2FA en todo lo importante (mejor app o llave que SMS).', 'Guarda los códigos de recuperación y las exportaciones del autenticador **cifrados**.', 'Nunca dictes un código 2FA a nadie que te llame: ninguna empresa te lo pedirá.', 'Prefiere passkeys donde estén disponibles.'] },
  ],
  more: [
    { label: 'RFC 6238 · TOTP', url: 'https://datatracker.ietf.org/doc/html/rfc6238', note: 'El estándar, con vectores de prueba.' },
    { label: 'OWASP Multifactor Authentication Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html' },
    { label: 'FIDO Alliance · Passkeys', url: 'https://fidoalliance.org/passkeys/', note: 'La alternativa resistente al phishing.' },
  ],
  extras: [{ id: 'window', label: 'Relojero: entraste con el código de la ventana anterior' }],
};

export default day;
