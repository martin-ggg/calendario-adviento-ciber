import { useEffect, useState, type ReactNode } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { FakeBrowser, Feedback, Panel } from '../kit/ui';
import { b64decode, b64encode, b64url, b64urlDecode, b64urlText, hmac, te } from '../../lib/crypt';

const FLAG = 'FLAG{l4_c00k13_3r4_m14}';
const START = b64encode(JSON.stringify({ usuario: 'lucia.g', rol: 'paciente' }));

interface Cookie {
  name: string;
  value: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string;
}

/** "Servidor" de la clínica: se fía de lo que diga la cookie. */
function server(path: string, cookies: Cookie[]): { status: number; body: ReactNode; who?: string } {
  const raw = cookies.find((c) => c.name === 'sesion')?.value;
  if (!raw) return { status: 302, body: <p>No has iniciado sesión. Redirigiendo a /login…</p> };
  let s: { usuario?: string; rol?: string };
  try {
    s = JSON.parse(b64decode(raw));
  } catch (e) {
    return {
      status: 500,
      body: (
        <pre className="codeblock" style={{ padding: 12, whiteSpace: 'pre-wrap' }}>
          {`500 Internal Server Error\nSyntaxError: ${(e as Error).message}\n    at leerSesion (/srv/clinica/sesion.js:12)\n    // const s = JSON.parse(atob(req.cookies.sesion))`}
        </pre>
      ),
    };
  }
  const name = s.usuario ?? 'desconocido';
  if (path === '/admin') {
    if (s.rol === 'admin' || s.rol === 'administrador') {
      return {
        status: 200,
        who: name,
        body: (
          <div className="site">
            <h1>Panel de administración</h1>
            <p>Bienvenido/a, {name}. Rol: <strong>{s.rol}</strong></p>
            <ul>
              <li>Exportar historiales médicos (1 284 pacientes)</li>
              <li>Gestionar usuarios y permisos</li>
              <li>Clave de la API de pagos: <code className="ic">{FLAG}</code></li>
            </ul>
          </div>
        ),
      };
    }
    return { status: 403, body: <p>403 · Acceso denegado. Esta sección es solo para el rol <code className="ic">admin</code>. Tu rol: <code className="ic">{String(s.rol)}</code></p> };
  }
  return {
    status: 200,
    who: name,
    body: (
      <div className="site">
        <h1>Hola, {name}</h1>
        <p>Rol: <strong>{String(s.rol)}</strong></p>
        <p>Próxima cita: jueves 17:30 · Revisión con la Dra. Pérez</p>
      </div>
    ),
  };
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [cookies, setCookies] = useState<Cookie[]>([
    { name: 'sesion', value: START, httpOnly: false, secure: true, sameSite: 'Lax' },
    { name: 'tema', value: 'oscuro', httpOnly: false, secure: false, sameSite: 'Lax' },
  ]);
  const [path, setPath] = useState('/panel');
  const [loaded, setLoaded] = useState(() => server('/panel', cookies));
  const [tool, setTool] = useState('');
  const [toolOut, setToolOut] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  function go(url: string) {
    const p = url.replace(/^https?:\/\/[^/]+/, '') || '/';
    setPath(p);
    const r = server(p, cookies);
    setLoaded(r);
    if (p === '/admin' && r.status === 200) onFlag(FLAG);
    else if (p === '/admin' || r.status === 500) onFail();
  }

  function edit(i: number, value: string) {
    setCookies((cs) => cs.map((c, j) => (j === i ? { ...c, value } : c)));
  }

  return (
    <>
      <FakeBrowser url={`https://clinica-sonrisas.example${path}`} onGo={go}>
        <div className="site__nav">
          <button type="button" onClick={() => go('/panel')}>Mi panel</button>
          <button type="button" onClick={() => go('/admin')}>Administración</button>
          <span className="muted">Estado: {loaded.status}</span>
        </div>
        {loaded.body}
      </FakeBrowser>

      <div className="grid2">
        <Panel title="Herramientas de desarrollo · Aplicación › Cookies">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Nombre</th><th>Valor (editable)</th><th>HttpOnly</th><th>Secure</th></tr>
              </thead>
              <tbody>
                {cookies.map((c, i) => (
                  <tr key={c.name}>
                    <td className="mono">{c.name}</td>
                    <td><input className="input input--mono" style={{ height: 36, fontSize: 12.5 }} value={c.value} onChange={(e) => edit(i, e.target.value)} aria-label={`Valor de la cookie ${c.name}`} spellCheck={false} /></td>
                    <td>{c.httpOnly ? '✓' : '—'}</td>
                    <td>{c.secure ? '✓' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>Al cambiar una cookie, recarga la página (botón → de la barra o los enlaces) para que el navegador la vuelva a enviar.</p>
        </Panel>

        <Panel title="Base64: codificar / decodificar">
          <textarea className="input input--mono" value={tool} onChange={(e) => setTool(e.target.value)} placeholder="Pega aquí un texto…" rows={3} aria-label="Texto para Base64" />
          <div className="row2" style={{ marginTop: 8 }}>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => {
              try {
                const t = b64decode(tool);
                setTool(t);
                setToolOut({ kind: 'ok', text: 'Decodificado.' });
                onExtra('decode');
              } catch {
                setToolOut({ kind: 'bad', text: 'Eso no es Base64 válido.' });
              }
            }}>Decodificar</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => {
              try {
                setTool(b64encode(tool));
                setToolOut({ kind: 'ok', text: 'Codificado.' });
              } catch {
                setToolOut({ kind: 'bad', text: 'No se pudo codificar.' });
              }
            }}>Codificar</button>
          </div>
          {toolOut && <Feedback kind={toolOut.kind}>{toolOut.text}</Feedback>}
        </Panel>
      </div>
    </>
  );
}

/* ---------- Explicación final: la misma cookie, pero firmada (HMAC real) ---------- */
const SERVER_KEY = te.encode('clave-del-servidor-que-nunca-sale-de-alli');

function SignedDemo() {
  const [cookie, setCookie] = useState('');
  const [res, setRes] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  useEffect(() => {
    (async () => {
      const payload = b64urlText(JSON.stringify({ usuario: 'lucia.g', rol: 'paciente' }));
      const sig = b64url(await hmac('SHA-256', SERVER_KEY, te.encode(payload)));
      setCookie(`${payload}.${sig}`);
    })();
  }, []);
  async function verify() {
    const [payload, sig] = cookie.split('.');
    if (!payload || !sig) return setRes({ kind: 'bad', text: 'Formato incorrecto: falta la firma.' });
    const expected = b64url(await hmac('SHA-256', SERVER_KEY, te.encode(payload)));
    if (expected !== sig) return setRes({ kind: 'bad', text: '401 · Firma no válida: la cookie ha sido modificada. Sesión rechazada.' });
    try {
      const s = JSON.parse(b64urlDecode(payload));
      setRes({ kind: 'ok', text: `Firma correcta. Sesión de ${s.usuario} con rol ${s.rol}.` });
    } catch {
      setRes({ kind: 'bad', text: 'Contenido ilegible.' });
    }
  }
  return (
    <Panel title="Pruébalo: cookie firmada con HMAC-SHA256">
      <p className="small muted" style={{ marginTop: 0 }}>Formato <code className="ic">datos.firma</code>. Cambia el rol en los datos (decodifica, edita, recodifica en Base64url) e intenta pasarla.</p>
      <textarea className="input input--mono" rows={3} value={cookie} onChange={(e) => setCookie(e.target.value)} aria-label="Cookie firmada" />
      <button type="button" className="btn" style={{ marginTop: 8 }} onClick={verify}>Enviar al servidor</button>
      {res && <Feedback kind={res.kind}>{res.text}</Feedback>}
    </Panel>
  );
}

const day: DayModule = {
  mission: 'Estás dentro del portal como paciente. Consigue entrar en /admin.',
  intro: [
    {
      title: 'HTTP no tiene memoria',
      blocks: [
        { p: 'Cada petición HTTP es independiente: el servidor no "recuerda" que hace un segundo hiciste login. Para eso existen las **cookies**: el servidor le dice al navegador "guarda esto" y el navegador lo reenvía en cada petición.' },
        { code: 'HTTP/1.1 200 OK\nSet-Cookie: sesion=abc123; HttpOnly; Secure; SameSite=Lax\n\n--- siguientes peticiones del navegador ---\nGET /panel HTTP/1.1\nCookie: sesion=abc123', title: 'Así viaja una cookie' },
      ],
    },
    {
      title: 'Dos formas de hacer sesiones',
      blocks: [
        { list: ['**Identificador opaco**: la cookie es un número aleatorio largo; los datos (usuario, rol) se guardan en el servidor.', '**Datos en la cookie**: la cookie lleva los datos. Solo es seguro si están **firmados** (o cifrados), porque el usuario puede editar sus cookies cuando quiera.'] },
        { term: 'Base64', def: 'forma de escribir bytes con letras y números. No es cifrado: cualquiera lo decodifica.' },
      ],
    },
    {
      title: 'Los atributos de una cookie',
      blocks: [
        { term: 'HttpOnly', def: 'JavaScript no puede leerla (protege del robo por XSS, día 11).' },
        { term: 'Secure', def: 'solo viaja por HTTPS.' },
        { term: 'SameSite', def: 'no se envía en peticiones que vienen de otras webs (frena el CSRF).' },
        { quiz: { q: 'Las cookies las guarda tu navegador. ¿Puedes cambiarlas tú?', options: ['No, están protegidas', 'Sí, desde las herramientas de desarrollo (F12)'], answer: 1, explain: 'El cliente siempre está bajo control del usuario. **Nunca te fíes de lo que viene del cliente.**' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Abre la cookie "sesion" en las herramientas de desarrollo. Ese valor no es aleatorio: parece Base64. Cópialo en la herramienta de Base64 y decodifícalo.',
    'Dentro hay un JSON con tu usuario y tu rol. El servidor se cree lo que pone. ¿Qué rol pide /admin? Lo dice el error 403.',
    'Cambia "paciente" por "admin" en el JSON, codifícalo otra vez en Base64, pega el resultado como valor de la cookie y visita /admin.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'La sesión era un JSON en Base64, sin firma. Base64 no protege nada: lo decodificaste, cambiaste el rol y el servidor se lo creyó. Es un fallo de **control de acceso** (A01 en el OWASP Top 10): la decisión de quién es admin estaba en manos del cliente.' },
    {
      compare: {
        lang: 'js',
        badTitle: 'Confiar en la cookie',
        goodTitle: 'Sesión en el servidor (o firmada)',
        bad: `const s = JSON.parse(atob(req.cookies.sesion));
if (s.rol === 'admin') mostrarPanelAdmin();`,
        good: `// Opción A: identificador aleatorio + datos en el servidor
const s = await sesiones.get(req.cookies.sid); // sid = 128 bits aleatorios
if (s?.rol === 'admin') mostrarPanelAdmin();

// Opción B: datos firmados con HMAC (clave solo en el servidor)
const s = verificarFirma(req.cookies.sesion, CLAVE_SERVIDOR);
if (!s) return res.status(401).end();

// Y siempre: Set-Cookie: sid=…; HttpOnly; Secure; SameSite=Lax`,
      },
    },
    { p: 'Prueba la opción B aquí abajo: es una firma HMAC real. Puedes leer los datos, pero en cuanto cambias un carácter la firma deja de cuadrar y, sin la clave del servidor, no puedes rehacerla.' },
  ],
  Outro: SignedDemo,
  more: [
    { label: 'OWASP Top 10 · A01 Broken Access Control', url: 'https://owasp.org/Top10/A01_2021-Broken_Access_Control/' },
    { label: 'OWASP Session Management Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html' },
    { label: 'MDN · Cookies HTTP', url: 'https://developer.mozilla.org/es/docs/Web/HTTP/Cookies', note: 'Atributos, alcance y seguridad.' },
  ],
  extras: [{ id: 'decode', label: 'Decodificaste la cookie con Base64' }],
};

export default day;
