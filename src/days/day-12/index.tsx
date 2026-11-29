import { useEffect, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';
import { b64url, b64urlDecode, b64urlText, hmac, te } from '../../lib/crypt';

const FLAG = 'FLAG{4lg_n0n3_3s_n4d4_s3gur0}';
const SECRET = 'navidad';
const WORDLIST = ['123456', 'password', 'secret', 'secreto', 'clave', 'admin', 'jwt', 'token', 'clinica', 'sonrisa', 'qwerty', 'changeme', 'supersecret', 'dentista', 'navidad', 'invierno', 'madrid', 'letmein'];

async function signHS256(input: string, key: string) {
  return b64url(await hmac('SHA-256', te.encode(key), te.encode(input)));
}

async function issue(payload: object) {
  const h = b64urlText(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64urlText(JSON.stringify(payload));
  return `${h}.${p}.${await signHS256(`${h}.${p}`, SECRET)}`;
}

/** Verificador VULNERABLE: se fía del campo "alg" que viene dentro del propio token. */
async function verify(token: string): Promise<{ ok: true; claims: Record<string, unknown> } | { ok: false; error: string }> {
  const parts = token.trim().split('.');
  if (parts.length !== 3) return { ok: false, error: 'Token mal formado: deben ser 3 partes separadas por puntos' };
  let header: { alg?: string };
  let claims: Record<string, unknown>;
  try {
    header = JSON.parse(b64urlDecode(parts[0]));
    claims = JSON.parse(b64urlDecode(parts[1]));
  } catch {
    return { ok: false, error: 'No se puede decodificar la cabecera o el contenido (Base64url + JSON)' };
  }
  const alg = String(header.alg ?? '');
  if (alg.toLowerCase() === 'none') {
    // "Sin algoritmo, no hay firma que comprobar"… 😬
  } else if (alg === 'HS256') {
    const expected = await signHS256(`${parts[0]}.${parts[1]}`, SECRET);
    if (expected !== parts[2]) return { ok: false, error: 'invalid signature' };
  } else return { ok: false, error: `Algoritmo no soportado: ${alg}` };
  if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) return { ok: false, error: 'jwt expired' };
  return { ok: true, claims };
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [original, setOriginal] = useState('');
  const [token, setToken] = useState('');
  const [header, setHeader] = useState('');
  const [payload, setPayload] = useState('');
  const [sigKey, setSigKey] = useState('');
  const [resp, setResp] = useState<{ status: number; body: string } | null>(null);
  const [crack, setCrack] = useState<string | null>(null);

  useEffect(() => {
    issue({ sub: 'lucia.g', rol: 'paciente', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 }).then((t) => {
      setOriginal(t);
      setToken(t);
      decode(t);
    });
  }, []);

  function decode(t = token) {
    const [h, p] = t.split('.');
    try {
      setHeader(JSON.stringify(JSON.parse(b64urlDecode(h)), null, 2));
      setPayload(JSON.stringify(JSON.parse(b64urlDecode(p)), null, 2));
    } catch {
      setHeader('// no se pudo decodificar');
    }
  }

  async function encode(withKey: boolean) {
    try {
      const h = b64urlText(JSON.stringify(JSON.parse(header)));
      const p = b64urlText(JSON.stringify(JSON.parse(payload)));
      const sig = withKey ? await signHS256(`${h}.${p}`, sigKey) : token.split('.')[2] ?? '';
      setToken(`${h}.${p}.${sig}`);
    } catch {
      setResp({ status: 0, body: 'El JSON de la cabecera o del contenido no es válido.' });
    }
  }

  async function call(path: string) {
    const v = await verify(token);
    if (!v.ok) {
      onFail();
      setResp({ status: 401, body: JSON.stringify({ error: v.error }, null, 2) });
      return;
    }
    if (path === '/api/perfil') {
      setResp({ status: 200, body: JSON.stringify({ usuario: v.claims.sub, rol: v.claims.rol, citas: 2 }, null, 2) });
      return;
    }
    if (v.claims.rol !== 'admin') {
      onFail();
      setResp({ status: 403, body: JSON.stringify({ error: 'Se requiere rol admin', tu_rol: v.claims.rol }, null, 2) });
      return;
    }
    const alg = JSON.parse(b64urlDecode(token.split('.')[0])).alg;
    onExtra(String(alg).toLowerCase() === 'none' ? 'none' : 'crack');
    setResp({ status: 200, body: JSON.stringify({ mensaje: `Hola, ${v.claims.sub}. Panel de administración.`, flag: FLAG }, null, 2) });
    onFlag(FLAG);
  }

  async function runCrack() {
    const [h, p, s] = original.split('.');
    for (const w of WORDLIST) {
      if ((await signHS256(`${h}.${p}`, w)) === s) {
        setCrack(w);
        return;
      }
    }
    setCrack('');
  }

  const [th, tp, ts] = token.split('.');

  return (
    <>
      <Panel title="Tu token (cabecera Authorization: Bearer …)">
        <textarea className="input input--mono" rows={3} value={token} onChange={(e) => setToken(e.target.value)} aria-label="Token JWT" spellCheck={false} />
        <p className="mono small break" style={{ margin: '8px 0 0' }}>
          <span style={{ color: 'var(--accent)' }}>{th}</span>.<span style={{ color: 'var(--on)' }}>{tp}</span>.<span style={{ color: 'var(--gold)' }}>{ts}</span>
        </p>
        <div className="row2" style={{ marginTop: 8 }}>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => decode()}>Decodificar ↓</button>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => { setToken(original); decode(original); }}>Restaurar original</button>
        </div>
      </Panel>
      <div className="grid2">
        <Panel title="Editor">
          <label className="field"><span style={{ color: 'var(--accent)' }}>Cabecera (JSON)</span><textarea className="input input--mono" rows={4} value={header} onChange={(e) => setHeader(e.target.value)} spellCheck={false} /></label>
          <label className="field"><span style={{ color: 'var(--on)' }}>Contenido (JSON)</span><textarea className="input input--mono" rows={6} value={payload} onChange={(e) => setPayload(e.target.value)} spellCheck={false} /></label>
          <div className="row2">
            <button className="btn btn--sm" type="button" onClick={() => encode(false)}>Codificar ↑ (sin tocar la firma)</button>
          </div>
          <div className="row2" style={{ marginTop: 8 }}>
            <input className="input input--mono" style={{ height: 34 }} value={sigKey} onChange={(e) => setSigKey(e.target.value)} placeholder="clave HS256…" aria-label="Clave para firmar" />
            <button className="btn btn--sm btn--ghost" type="button" disabled={!sigKey} onClick={() => encode(true)}>Codificar y firmar con esta clave</button>
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>Para dejar la firma vacía, borra lo que hay después del segundo punto en el token.</p>
        </Panel>
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <Panel title="API de la clínica">
            <div className="row2">
              <button className="btn btn--sm" type="button" onClick={() => call('/api/perfil')}>GET /api/perfil</button>
              <button className="btn btn--sm btn--accent" type="button" onClick={() => call('/api/admin')}>GET /api/admin</button>
            </div>
            {resp && (
              <pre className="codeblock" style={{ padding: 12, marginTop: 10, whiteSpace: 'pre-wrap' }}>
                {resp.status ? `HTTP ${resp.status}\n` : ''}{resp.body}
              </pre>
            )}
          </Panel>
          <Panel title="Extra · ataque de diccionario a la clave HS256">
            <p className="small muted" style={{ marginTop: 0 }}>Prueba {WORDLIST.length} claves comunes contra la firma del token original (HMAC-SHA256 real, offline).</p>
            <button className="btn btn--sm btn--ghost" type="button" onClick={runCrack} disabled={!original}>Lanzar diccionario</button>
            {crack !== null && (crack ? <Feedback kind="ok">{`¡Clave encontrada! El servidor firma con \`${crack}\`. Ya puedes fabricar tokens válidos.`}</Feedback> : <Feedback kind="bad">No está en el diccionario.</Feedback>)}
          </Panel>
        </div>
      </div>
    </>
  );
}

const day: DayModule = {
  mission: 'Tienes un token de paciente. Llama a /api/admin como administradora sin conocer la clave del servidor.',
  intro: [
    {
      title: 'Un pase con tus datos dentro',
      blocks: [
        { p: 'Muchas APIs no usan cookies de sesión sino **tokens**: tras el login te dan un texto que envías en cada petición. El formato más común es **JWT**.' },
        { term: 'JWT', def: 'JSON Web Token: tres trozos en Base64url separados por puntos: cabecera.contenido.firma' },
        { code: '{"alg":"HS256","typ":"JWT"}          ← cabecera\n{"sub":"lucia.g","rol":"paciente"}    ← contenido (claims)\nHMAC-SHA256(cabecera.contenido, clave) ← firma', title: 'Las tres partes' },
      ],
    },
    {
      title: 'La firma es lo único que lo protege',
      blocks: [
        { p: 'El contenido **no está cifrado**: cualquiera lo lee y lo puede cambiar. Lo que impide que cambies `paciente` por `admin` es la firma: si tocas un carácter, deja de cuadrar y el servidor rechaza el token.' },
        { p: 'Bueno… siempre que el servidor **compruebe** bien la firma. La cabecera trae un campo `alg` que dice con qué algoritmo se firmó. ¿Debería el servidor fiarse de lo que dice el propio token?' },
      ],
    },
    {
      title: 'Dos fallos clásicos',
      blocks: [
        { list: ['**alg: none**: el estándar permite tokens "sin firmar". Algunas librerías los aceptaban si el token lo pedía.', '**Clave débil**: HS256 usa una clave compartida. Si es una palabra común, se puede adivinar offline probando un diccionario contra la firma.'] },
        { quiz: { q: '¿Quién debería decidir con qué algoritmo se verifica un token?', options: ['El campo alg del token', 'El servidor, con una lista fija de algoritmos permitidos'], answer: 1, explain: 'Si el atacante controla el token, controla el `alg`. El servidor debe imponerlo.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Pulsa "Decodificar": verás la cabecera y el contenido en JSON. Cambia tu rol, codifica y llama a /api/admin. ¿Qué responde y por qué?',
    'El servidor rechaza la firma… pero ¿qué algoritmo dice la cabecera? Mira qué pasa si la cabecera pide un algoritmo que no use firma.',
    'Pon "alg": "none" en la cabecera y "rol": "admin" en el contenido, codifica, y deja vacía la parte de la firma (el token debe acabar en un punto). Alternativa: usa el diccionario para sacar la clave y firma con ella.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'El verificador leía `alg` del propio token. Con `"alg": "none"` se saltaba la comprobación de la firma y aceptaba cualquier contenido. Es un fallo real que afectó a varias librerías de JWT en 2015.' },
    { p: 'Si usaste el diccionario: la clave era `navidad`. HMAC no se puede invertir, pero sí probar millones de claves por segundo contra un token. Las claves de HS256 deben ser aleatorias y largas (256 bits).' },
    {
      compare: {
        lang: 'js',
        badTitle: 'Fiarse del token',
        goodTitle: 'Imponer algoritmo y clave',
        bad: `const { alg } = decodeHeader(token);
if (alg !== 'none') verificarFirma(token, alg, 'navidad');
const user = decodePayload(token);`,
        good: `import jwt from 'jsonwebtoken';
const user = jwt.verify(token, process.env.JWT_SECRET, {
  algorithms: ['HS256'],     // lista blanca: nunca 'none'
  issuer: 'clinica-sonrisas',
  maxAge: '1h',
});
// JWT_SECRET: 32+ bytes aleatorios, no una palabra`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Fija los algoritmos aceptados en el servidor.', 'Claves largas y aleatorias (o firmas asimétricas: RS256/ES256).', 'Caducidad corta (`exp`) y forma de revocar tokens.', 'No metas datos sensibles en el contenido: no está cifrado.'] },
  ],
  more: [
    { label: 'jwt.io', url: 'https://jwt.io/', note: 'Decodificador e introducción a JWT.' },
    { label: 'Auth0 · Critical vulnerabilities in JWT libraries', url: 'https://auth0.com/blog/critical-vulnerabilities-in-json-web-token-libraries/', note: 'El artículo de 2015 sobre alg: none.' },
    { label: 'PortSwigger Academy · JWT attacks', url: 'https://portswigger.net/web-security/jwt' },
    { label: 'OWASP · JSON Web Token Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/JSON_Web_Token_for_Java_Cheat_Sheet.html' },
  ],
  extras: [
    { id: 'none', label: 'alg: none: entraste sin firma' },
    { id: 'crack', label: 'Rompiste la clave HS256 con el diccionario y firmaste tu token' },
  ],
};

export default day;
