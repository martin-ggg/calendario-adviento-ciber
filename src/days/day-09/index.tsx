import { useRef, useState, type ReactNode } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { FakeBrowser, Feedback, InsertBar, Panel } from '../kit/ui';
import { te } from '../../lib/crypt';

const FLAG = 'FLAG{1d0r_n0_c0mpru3b4_qu13n_3r3s}';
const HOST = 'https://clinica-sonrisas.example';
const ME = 2041;
const FIRST = 1800;
const LAST = 2058;
const BOSS = 1807;
const MAX_REQ = 300;

const NAMES = [
  'Lucía García', 'Marcos Ruiz', 'Ana Martín', 'Javier López', 'Carmen Sánchez', 'David Romero', 'Elena Navarro', 'Hugo Torres',
  'Irene Gil', 'Sara Molina', 'Raúl Ortega', 'Nuria Delgado', 'Óscar Castro', 'Marta Rubio', 'Iván Serrano', 'Lola Prieto',
];
const TREAT = ['Limpieza bucal', 'Empaste', 'Revisión anual', 'Ortodoncia (cuota)', 'Blanqueamiento', 'Endodoncia', 'Radiografía panorámica', 'Extracción'];

interface Invoice {
  id: number;
  paciente: string;
  dni: string;
  concepto: string;
  importe: number;
  rol?: string;
  notas_internas?: string;
}

/** Base de datos de facturas: ids seguidos del 1800 al 2058, con algunos huecos (facturas anuladas). */
function invoice(id: number): Invoice | null {
  if (id === ME) return { id, paciente: 'Lucía García', dni: '•••••241L', concepto: 'Revisión anual', importe: 45 };
  if (id === BOSS)
    return {
      id, paciente: 'Pablo Ruiz', rol: 'director', dni: '•••••807R', concepto: 'Implante premium', importe: 0,
      notas_internas: `Cortesía de la casa. No facturar. Código interno: ${FLAG}`,
    };
  if (id < FIRST || id > LAST || id % 11 === 0) return null;
  const n = id * 7919;
  return {
    id,
    paciente: NAMES[n % NAMES.length],
    dni: `•••••${String(id).slice(-3)}${'TRWAGMYFPDXBNJZSQVHLCKE'[id % 23]}`,
    concepto: TREAT[n % TREAT.length],
    importe: 30 + (n % 470),
  };
}

type Resp =
  | { kind: 'page'; status: 200; inv: Invoice; body: string }
  | { kind: 'forbidden' | 'missing' | 'nopage'; status: 403 | 404; body: string; id?: number }
  | { kind: 'json'; status: 200 | 404; inv: Invoice | null; body: string };

const page = (title: string, inner: string) => `<!doctype html><html><head><title>${title} · Clínica Sonrisas</title><link rel="stylesheet" href="/app.css"></head><body><nav>Mis facturas</nav><main>${inner}</main></body></html>`;

/**
 * El "servidor" de la clínica. La página HTML SÍ comprueba que la factura sea tuya;
 * la API que usa el botón de descarga, NO (el IDOR).
 */
function respond(url: string): Resp {
  const m = /^(?:https?:\/\/[^/]+)?(\/[^?#]*)(?:\?([^#]*))?/.exec(url.trim());
  const path = m?.[1] ?? '/';
  const q = new URLSearchParams(m?.[2] ?? '');

  const api = /^\/api\/v1\/facturas\/(\d+)\/?$/.exec(path);
  if (api) {
    const inv = invoice(+api[1]);
    return { kind: 'json', status: inv ? 200 : 404, inv, body: JSON.stringify(inv ?? { error: 'not found' }, null, 2) };
  }
  if (path === '/facturas' && /^\d+$/.test(q.get('id') ?? '')) {
    const id = +q.get('id')!;
    const inv = invoice(id);
    if (!inv) return { kind: 'missing', status: 404, id, body: page('No encontrada', `<h1>404</h1><p>La factura ${id} no existe.</p>`) };
    if (id !== ME)
      return { kind: 'forbidden', status: 403, id, body: page('Prohibido', '<h1>403</h1><p>No tienes permiso para ver esta factura.</p>') };
    return {
      kind: 'page', status: 200, inv,
      body: page(`Factura ${id}`, `<h1>Factura nº ${id}</h1><dl><dt>Paciente</dt><dd>${inv.paciente}</dd><dt>DNI</dt><dd>${inv.dni}</dd><dt>Concepto</dt><dd>${inv.concepto}</dd><dt>Importe</dt><dd>${inv.importe.toFixed(2)} €</dd></dl><a href="/api/v1/facturas/${id}">Descargar en JSON</a>`),
    };
  }
  return { kind: 'nopage', status: 404, body: page('No encontrada', '<h1>404</h1><p>Página no encontrada.</p>') };
}

const size = (r: Resp) => te.encode(r.body).length + 180; // + cabeceras HTTP aproximadas
const pathOf = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/';

interface Row { n: number; payload: number; status: number; size: number; url: string }

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [url, setUrl] = useState(`${HOST}/facturas?id=${ME}`);
  const [seenOther, setSeenOther] = useState(false);
  const reqRef = useRef<HTMLInputElement>(null);
  const [req, setReq] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sort, setSort] = useState<'n' | 'size'>('n');
  const [hide404, setHide404] = useState(false);
  const [toolMsg, setToolMsg] = useState<{ kind: 'bad' | 'info'; text: string } | null>(null);

  const r = respond(url);

  function go(u: string) {
    const full = u.startsWith('/') ? HOST + u : u;
    setUrl(full);
    const res = respond(full);
    if (res.kind === 'json') onExtra('api');
    if (res.kind === 'forbidden') onExtra('page403');
    if (res.kind === 'forbidden' || res.kind === 'missing' || (res.kind === 'json' && !res.inv)) onFail();
    if (res.kind === 'json' && res.inv && res.inv.id !== ME) setSeenOther(true);
    if (res.kind === 'json' && res.inv?.id === BOSS) onFlag(FLAG);
  }

  function sendToTool() {
    setReq(`GET ${pathOf(url)}`);
    setRows(null);
    setToolMsg({ kind: 'info', text: 'Petición copiada. Ahora marca entre **§ §** el trozo que la herramienta debe ir cambiando.' });
    requestAnimationFrame(() => reqRef.current?.focus());
  }

  function launch() {
    const marks = req.split('§').length - 1;
    if (marks !== 2) {
      onFail();
      setRows(null);
      setToolMsg({ kind: 'bad', text: marks === 0 ? 'No has marcado ninguna posición: la herramienta mandaría siempre la misma petición. Rodea con **§ §** el número que quieres ir cambiando.' : 'Tiene que haber exactamente **dos** §: uno al principio y otro al final del trozo que cambia.' });
      return;
    }
    const a = parseInt(range.from, 10);
    const b = parseInt(range.to, 10);
    if (!(Number.isFinite(a) && Number.isFinite(b) && b >= a)) {
      setToolMsg({ kind: 'bad', text: 'Pon un rango de números válido (desde ≤ hasta).' });
      return;
    }
    if (b - a + 1 > MAX_REQ) {
      setToolMsg({ kind: 'bad', text: `Como mucho ${MAX_REQ} peticiones por ataque.` });
      return;
    }
    const target = req.replace(/^GET\s+/i, '');
    const out: Row[] = [];
    for (let p = a; p <= b; p++) {
      const u = target.replace(/§[^§]*§/, String(p));
      const res = respond(u);
      out.push({ n: out.length + 1, payload: p, status: res.status, size: size(res), url: u });
    }
    onExtra('intruder');
    setRows(out);
    const ok = out.filter((x) => x.status === 200).length;
    setToolMsg({ kind: 'info', text: `${out.length} peticiones enviadas con tu cookie de Lucía: **${ok}** con 200, **${out.length - ok}** con error.` });
  }

  let shown = rows ?? [];
  if (hide404) shown = shown.filter((x) => x.status !== 404);
  if (sort === 'size') shown = [...shown].sort((x, y) => y.size - x.size);

  let content: ReactNode;
  if (r.kind === 'page') {
    content = (
      <div className="site">
        <h1>Factura nº {r.inv.id}</h1>
        <dl className="kv">
          <dt>Paciente</dt><dd>{r.inv.paciente}</dd>
          <dt>DNI</dt><dd>{r.inv.dni}</dd>
          <dt>Concepto</dt><dd>{r.inv.concepto}</dd>
          <dt>Importe</dt><dd>{r.inv.importe.toFixed(2)} €</dd>
        </dl>
        <p className="small muted">Sesión iniciada como Lucía García</p>
        <button type="button" className="link small" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }} onClick={() => go(`/api/v1/facturas/${r.inv.id}`)}>
          Descargar en JSON
        </button>
      </div>
    );
  } else if (r.kind === 'forbidden') {
    content = <div className="site"><h1>403 · Prohibido</h1><p>No tienes permiso para ver la factura {r.id}: no pertenece a tu cuenta.</p></div>;
  } else if (r.kind === 'missing') {
    content = <div className="site"><h1>404</h1><p>La factura {r.id} no existe.</p></div>;
  } else if (r.kind === 'nopage') {
    content = <div className="site"><h1>404</h1><p>Página no encontrada.</p></div>;
  } else {
    content = <pre className="codeblock" style={{ padding: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0 }}>{r.body}</pre>;
  }

  return (
    <>
      <FakeBrowser
        url={url}
        onGo={go}
        actions={
          <button type="button" className="btn btn--ghost btn--sm" onClick={sendToTool} title="Copia esta petición a la herramienta de abajo">
            Enviar a la herramienta
          </button>
        }
      >
        <div className="site__nav">
          <button type="button" onClick={() => go(`/facturas?id=${ME}`)}>Mis facturas</button>
          <span className="muted">HTTP {r.status} · {size(r)} B</span>
        </div>
        {content}
      </FakeBrowser>
      {seenOther && <Feedback kind="info">La página comprobaba de quién era la factura… pero la **API no**. Con tu sesión de Lucía estás leyendo datos de otra persona: eso es un IDOR. Ahora encuentra la del director entre todas.</Feedback>}

      <Panel title="Herramienta de peticiones automáticas (tipo Burp Intruder)">
        <p className="small muted" style={{ marginTop: 0 }}>
          Repite una petición muchas veces cambiando solo el trozo marcado entre <code className="ic">§ §</code>, con tu cookie de sesión, y apunta el código y el tamaño de cada respuesta.
          Usa <strong>Enviar a la herramienta</strong> en el navegador para copiar la petición que estés viendo.
        </p>
        <form onSubmit={(e) => { e.preventDefault(); launch(); }}>
          <label className="field">
            <span>Petición</span>
            <input ref={reqRef} className="input input--mono" value={req} onChange={(e) => setReq(e.target.value)} placeholder="GET /ruta?param=§valor§" spellCheck={false} autoCapitalize="off" />
          </label>
          <InsertBar inputRef={reqRef} value={req} onChange={setReq} chars={['§']} />
          <div className="row2" style={{ marginTop: 8, alignItems: 'center' }}>
            <span className="small">Probar números del</span>
            <input className="input input--mono" style={{ maxWidth: 100 }} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-label="Desde" inputMode="numeric" placeholder="desde" />
            <span className="small">al</span>
            <input className="input input--mono" style={{ maxWidth: 100 }} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-label="Hasta" inputMode="numeric" placeholder="hasta" />
            <button className="btn" type="submit" disabled={!req}>Lanzar ataque</button>
          </div>
        </form>
        {toolMsg && <Feedback kind={toolMsg.kind}>{toolMsg.text}</Feedback>}
        {rows && (
          <>
            <div className="row2" style={{ marginTop: 10, alignItems: 'center' }}>
              <div className="segmented" role="group" aria-label="Ordenar resultados">
                <button type="button" aria-pressed={sort === 'n'} onClick={() => setSort('n')}>Orden de envío</button>
                <button type="button" aria-pressed={sort === 'size'} onClick={() => setSort('size')}>Tamaño ↓</button>
              </div>
              <label className="small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={hide404} onChange={(e) => setHide404(e.target.checked)} /> Ocultar 404
              </label>
            </div>
            <div className="table-wrap" style={{ maxHeight: 280, overflowY: 'auto', marginTop: 8 }}>
              <table className="table">
                <thead><tr><th>#</th><th>payload</th><th>estado</th><th>tamaño</th><th /></tr></thead>
                <tbody>
                  {shown.map((x) => (
                    <tr key={x.n}>
                      <td className="mono small">{x.n}</td>
                      <td className="mono">{x.payload}</td>
                      <td><span className={`tag ${x.status === 200 ? 'tag--ok' : 'tag--bad'}`}>{x.status}</span></td>
                      <td className="mono small">{x.size} B</td>
                      <td><button type="button" className="btn btn--ghost btn--sm" onClick={() => go(x.url)} aria-label={`Abrir la respuesta ${x.payload} en el navegador`}>Ver</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: 'Eres Lucía, una paciente. Encuentra la factura del director de la clínica entre cientos de facturas.',
  intro: [
    {
      title: 'Autenticación ≠ autorización',
      blocks: [
        { list: ['**Autenticación**: ¿quién eres? (login).', '**Autorización**: ¿puedes hacer esto? (¿esta factura es tuya?).'] },
        { p: 'Muchas webs comprueban lo primero y se olvidan de lo segundo en cada petición.' },
      ],
    },
    {
      title: 'IDOR',
      blocks: [
        { term: 'IDOR', def: 'Insecure Direct Object Reference: referencia directa e insegura a un objeto. La URL o la API dice qué objeto quieres (`?id=2041`) y el servidor te lo da sin comprobar que sea tuyo.' },
        { code: 'GET /facturas?id=2041   → tu factura\nGET /facturas?id=2040   → ¿la de otra persona?', title: 'El ataque más simple de la web' },
        { p: 'Es tan común que el control de acceso roto es el **número 1** del OWASP Top 10. En 2019, First American expuso así 885 millones de documentos con datos bancarios.' },
      ],
    },
    {
      title: 'Enumeración',
      blocks: [
        { p: 'Si los identificadores son números seguidos, un atacante puede probarlos todos con un script y quedarse con los que devuelven `200 OK`. Herramientas como **Burp Intruder** lo automatizan: coges una petición real, marcas entre `§ §` el trozo que quieres ir cambiando y le das una lista de valores.' },
        { code: 'GET /pedidos?id=§1500§      ← plantilla\n\nGET /pedidos?id=1          → 404   310 B\nGET /pedidos?id=2          → 200   845 B\nGET /pedidos?id=3          → 200  1290 B   ← ¿por qué tan grande?', title: 'Así se ve un ataque de enumeración' },
        { p: 'Con cientos de respuestas nadie las lee una a una: se miran el **código de estado** y el **tamaño**. La respuesta rara (más grande, más pequeña) suele ser la interesante.' },
        { term: 'Payload', def: 'el valor que el atacante mete en la petición; aquí, cada número que se prueba.' },
        { quiz: { q: 'La URL usa ids aleatorios tipo `a3f9c1e2-…` en lugar de 2041. ¿Problema resuelto?', options: ['Sí, ya no se pueden adivinar', 'No del todo: si un id se filtra (un enlace compartido, un log) sigue sin haber comprobación de permisos'], answer: 1, explain: 'Los ids difíciles de adivinar dificultan la enumeración, pero **la defensa es comprobar el dueño en el servidor**.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'La barra de direcciones es editable: cambia id=2041 por 2040 y pulsa Intro. La página se defiende… pero los datos de tu factura también salen por otro sitio. ¿Qué hace el enlace "Descargar en JSON"?',
    'Abre tu factura en JSON y mira la URL: el número ahora va en la ruta. Cámbialo a mano por otro y comprueba si esta vez el servidor te deja.',
    'Hay cientos de facturas: estando en la URL de la API, pulsa "Enviar a la herramienta" y rodea el número con § (…/facturas/§2041§). Las facturas antiguas tienen números más bajos: prueba un rango amplio por debajo del tuyo.',
    'No abras las respuestas una a una: ordena por "Tamaño ↓". La factura del director lleva un campo que las demás no tienen.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'La página `/facturas?id=…` sí comprobaba que la factura fuera tuya (por eso te daba **403**). Pero la API `/api/v1/facturas/{id}`, la que usaba el botón de descarga, solo comprobaba que hubiera sesión, no de quién era la factura. Un solo endpoint olvidado basta.' },
    { p: 'Después vino la **enumeración**: con la petición marcada (`§2041§`) y un rango de números, la herramienta pidió cientos de facturas en segundos. Ordenando por tamaño, la del director destacaba por su campo `notas_internas`. En una clínica real sería una brecha de datos de salud, con multas importantes por el RGPD.' },
    {
      compare: {
        lang: 'js',
        badTitle: 'La API busca por id y ya',
        goodTitle: 'Filtra por el dueño en el servidor',
        bad: `// La página web sí comprobaba el dueño… la API no
app.get('/api/v1/facturas/:id', auth, async (req, res) => {
  const f = await db.facturas.findById(req.params.id);
  if (!f) return res.status(404).end();
  res.json(f);
});`,
        good: `app.get('/api/v1/facturas/:id', auth, async (req, res) => {
  const f = await db.facturas.findOne({
    id: req.params.id,
    pacienteId: req.user.id,   // ← solo si es tuya
  });
  if (!f) return res.status(404).end(); // 404, no 403: no reveles que existe
  res.json(f);
});`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Comprueba permisos en **cada** petición, en el servidor, para cada objeto.', 'Centraliza la autorización (middleware, políticas) en lugar de repetirla a mano.', 'Ids no secuenciales (UUID) como capa extra, nunca como única defensa.', 'Limita la tasa de peticiones y vigila patrones de enumeración en los logs.'] },
  ],
  more: [
    { label: 'OWASP Top 10 · A01 Broken Access Control', url: 'https://owasp.org/Top10/A01_2021-Broken_Access_Control/' },
    { label: 'PortSwigger Academy · IDOR', url: 'https://portswigger.net/web-security/access-control/idor', note: 'Laboratorios gratuitos de IDOR y control de acceso.' },
    { label: 'OWASP API Security · BOLA', url: 'https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/', note: 'El mismo fallo en APIs: el nº 1 del Top 10 de APIs.' },
  ],
  extras: [
    { id: 'intruder', label: 'Automatizaste la enumeración con la herramienta' },
    { id: 'api', label: 'Encontraste la API /api/v1/facturas/{id}' },
    { id: 'page403', label: 'Comprobaste que la página web sí bloqueaba facturas ajenas' },
  ],
};

export default day;
