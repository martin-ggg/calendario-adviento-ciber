import { useEffect, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';

const FLAG = 'FLAG{http_3n_cl4r0_s3_l33_t0d0}';
const GW = { ip: '192.168.1.1', mac: 'a4:2b:b0:11:00:01' };
const ME = { ip: '192.168.1.66', mac: '3c:7c:3f:66:66:66' };

interface Pkt {
  n: number;
  proto: string;
  dst: string;
  info: string;
  detail: string;
  secret?: boolean;
  host?: string;
}

const BANK = 'banco-sol.example';
const INTRA = 'intranet-antigua.clinica-sonrisas.example';

const VICTIM_TRAFFIC: Omit<Pkt, 'n'>[] = [
  { proto: 'DNS', dst: '192.168.1.1', host: BANK, info: `Consulta A ${BANK}`, detail: `Domain Name System (query)
  Name: ${BANK}
  Type: A
(El DNS clásico viaja sin cifrar: ves qué dominios visita.)` },
  { proto: 'DNS', dst: '192.168.1.23', host: BANK, info: `Respuesta A ${BANK} → 198.51.100.20`, detail: `Domain Name System (response)
  ${BANK}: type A, addr 198.51.100.20` },
  { proto: 'TLS', dst: '198.51.100.20:443', host: BANK, info: `Client Hello (SNI=${BANK})`, detail: `Transport Layer Security
  Handshake: Client Hello
  Extension server_name: ${BANK}   ← el nombre del sitio va en claro
  Cipher suites: TLS_AES_128_GCM_SHA256, …` },
  { proto: 'TLS', dst: '198.51.100.20:443', host: BANK, info: 'Server Hello, Certificate (cifrado en TLS 1.3)', detail: `Transport Layer Security
  Handshake: Server Hello
  A partir de aquí todo va cifrado con la clave de sesión acordada.` },
  { proto: 'TLS', dst: '198.51.100.20:443', host: BANK, info: 'Application Data (612 bytes) → banco', detail: `Transport Layer Security
  Application Data
  Encrypted: 17 03 03 02 64 c1 9a 0e 5d 44 b2 f8 31 …
(Por el tamaño y el momento, probablemente sea el formulario de login…
 pero sin la clave de sesión no se puede leer ni una letra.)` },
  { proto: 'TLS', dst: '198.51.100.20:443', host: BANK, info: 'Application Data (1 387 bytes) ← banco', detail: `Transport Layer Security
  Application Data
  Encrypted: 17 03 03 05 6b 8e 1f c4 2a 99 d0 3b 77 e2 …
(La respuesta del banco: solo ves que existe y cuánto ocupa.)` },
  { proto: 'DNS', dst: '192.168.1.1', host: INTRA, info: `Consulta A ${INTRA}`, detail: `Domain Name System (query)
  Name: ${INTRA}` },
  { proto: 'HTTP', dst: '203.0.113.40:80', host: INTRA, info: 'GET /login HTTP/1.1', detail: `Hypertext Transfer Protocol
GET /login HTTP/1.1
Host: ${INTRA}
User-Agent: Mozilla/5.0 (Windows NT 10.0)
Accept: text/html` },
  {
    proto: 'HTTP', dst: '203.0.113.40:80', host: INTRA, info: 'POST /login HTTP/1.1 (application/x-www-form-urlencoded)', secret: true,
    detail: `Hypertext Transfer Protocol
POST /login HTTP/1.1
Host: ${INTRA}
Content-Type: application/x-www-form-urlencoded
Content-Length: 41

usuario=dra.perez&clave=Muela-Feliz-77`,
  },
  { proto: 'TLS', dst: '142.250.0.10:443', host: 'www.google.example', info: 'Application Data (512 bytes)', detail: `Transport Layer Security
  Application Data (cifrado)` },
];
const FILTERS = [
  { id: 'all', label: 'Todo', test: () => true },
  { id: 'bank', label: BANK, test: (p: Pkt) => p.host === BANK },
  { id: 'intra', label: 'intranet (HTTP)', test: (p: Pkt) => p.host === INTRA },
] as const;

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [arp, setArp] = useState<string>(GW.mac);
  const [forward, setForward] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [pkts, setPkts] = useState<Pkt[]>([]);
  const [sel, setSel] = useState<Pkt | null>(null);
  const [cred, setCred] = useState({ u: '', p: '' });
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [quiz, setQuiz] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const poisoned = arp === ME.mac;

  // Tráfico de la víctima, paquete a paquete
  useEffect(() => {
    if (!capturing) return;
    let i = 0;
    const id = window.setInterval(() => {
      if (!poisoned) {
        // Sin envenenar, en una red conmutada solo ves broadcast
        setPkts((p) => [...p, { n: (p.at(-1)?.n ?? 0) + 1, proto: 'ARP', dst: 'ff:ff:ff:ff:ff:ff', info: 'Who has 192.168.1.1? Tell 192.168.1.23', detail: 'Address Resolution Protocol (request, broadcast)\n(Es lo único de la víctima que te llega: el switch/AP no te envía su tráfico.)' }].slice(-20));
        return;
      }
      if (!forward) {
        setPkts((p) => [...p, { n: (p.at(-1)?.n ?? 0) + 1, proto: 'TCP', dst: '203.0.113.40:80', info: '[TCP Retransmission] (la víctima no recibe respuesta)', detail: 'Los paquetes llegan a ti, pero no los reenvías al router: la víctima se queda sin Internet. Muy sospechoso.' }].slice(-40));
        return;
      }
      // La víctima navega dos veces por el mismo recorrido y luego se va de la cafetería.
      if (i >= VICTIM_TRAFFIC.length * 2) {
        setCapturing(false);
        return;
      }
      const t = VICTIM_TRAFFIC[i % VICTIM_TRAFFIC.length];
      i++;
      setPkts((p) => [...p, { ...t, n: (p.at(-1)?.n ?? 0) + 1 }].slice(-60));
    }, 900);
    return () => window.clearInterval(id);
  }, [capturing, poisoned, forward]);

  function spoof() {
    setArp(ME.mac);
    setFb({ kind: 'info', text: `Has enviado respuestas ARP falsas: "${GW.ip} está en ${ME.mac}". La víctima ahora te manda a ti lo que iba para el router.` });
  }

  function login() {
    if (cred.u === 'dra.perez' && cred.p === 'Muela-Feliz-77') {
      setFb({ kind: 'ok', text: 'Has entrado en la intranet antigua con las credenciales capturadas. HTTP no cifra nada.' });
      onFlag(FLAG);
    } else {
      onFail();
      setFb({ kind: 'bad', text: 'Credenciales incorrectas.' });
    }
  }

  return (
    <>
      <div className="grid2">
        <Panel title="Red · Cafetería_WiFi_Gratis">
          <div className="table-wrap">
          <table className="table">
            <tbody>
              <tr><td>Router</td><td className="mono small">{GW.ip}</td><td className="mono small">{GW.mac}</td></tr>
              <tr><td>Víctima</td><td className="mono small">192.168.1.23</td><td className="mono small">f0:18:98:23:23:23</td></tr>
              <tr><td>Tú</td><td className="mono small">{ME.ip}</td><td className="mono small">{ME.mac}</td></tr>
            </tbody>
          </table>
          </div>
          <h4 className="muted small" style={{ margin: '12px 0 4px' }}>TABLA ARP DE LA VÍCTIMA</h4>
          <p className="mono small" style={{ margin: 0 }}>
            {GW.ip} → <span style={poisoned ? { color: 'var(--bad)', fontWeight: 700 } : undefined}>{arp}</span> {poisoned && <span className="tag tag--bad">envenenada</span>}
          </p>
          <div className="row2" style={{ marginTop: 12 }}>
            <button type="button" className="btn btn--accent btn--sm" onClick={spoof} disabled={poisoned}>arpspoof: suplantar al router</button>
            <label className="row2 small"><input type="checkbox" className="switch" checked={forward} onChange={(e) => setForward(e.target.checked)} /> Reenviar paquetes (ip_forward)</label>
          </div>
        </Panel>
        <Panel title="Captura (tipo Wireshark)" aside={<button type="button" className={`btn btn--sm${capturing ? ' btn--ghost' : ''}`} onClick={() => setCapturing((c) => !c)}>{capturing ? 'Parar' : 'Capturar'}</button>}>
          {pkts.some((p) => p.host) && (
            <div className="chips" role="group" aria-label="Filtro de visualización" style={{ marginBottom: 8 }}>
              <span className="small muted">Filtro:</span>
              {FILTERS.map((f) => (
                <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>
              ))}
            </div>
          )}
          <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
            <table className="table">
              <thead><tr><th>#</th><th>Proto</th><th>Destino</th><th>Info</th></tr></thead>
              <tbody>
                {pkts.filter((p) => (FILTERS.find((f) => f.id === filter) ?? FILTERS[0]).test(p)).map((p) => (
                  <tr key={p.n} onClick={() => setSel(p)} style={{ cursor: 'pointer', background: sel?.n === p.n ? 'var(--fill)' : undefined }}>
                    <td className="mono small">{p.n}</td>
                    <td><span className={`tag ${p.proto === 'HTTP' ? 'tag--bad' : p.proto === 'TLS' ? 'tag--ok' : ''}`}>{p.proto}</span></td>
                    <td className="small mono" style={{ overflowWrap: 'anywhere' }}>{p.host ?? p.dst}</td>
                    <td className="small">{p.info}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!pkts.length && <p className="muted small">Pulsa "Capturar" para ver lo que pasa por tu tarjeta de red.</p>}
          {!capturing && pkts.some((p) => p.host) && <p className="small muted" style={{ marginBottom: 0 }}>La víctima ha dejado de navegar. Pulsa "Capturar" otra vez si quieres ver su tráfico de nuevo.</p>}
          {sel && <pre className="codeblock" style={{ padding: 12, marginTop: 10, whiteSpace: 'pre-wrap', fontSize: 12.5 }}>{sel.detail}</pre>}
        </Panel>
      </div>
      <div className="grid2">
        <Panel title="intranet-antigua.clinica-sonrisas.example (http://)">
          <form onSubmit={(e) => { e.preventDefault(); login(); }}>
            <div className="row2">
              <input className="input" placeholder="usuario" value={cred.u} onChange={(e) => setCred({ ...cred, u: e.target.value })} aria-label="Usuario" autoCapitalize="off" />
              <input className="input" placeholder="contraseña" value={cred.p} onChange={(e) => setCred({ ...cred, p: e.target.value })} aria-label="Contraseña" autoCapitalize="off" />
              <button className="btn btn--accent" type="submit">Entrar</button>
            </div>
          </form>
          {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
        </Panel>
        <Panel title="Extra · ¿qué has visto de la visita al banco (HTTPS)?">
          <p className="small muted" style={{ marginTop: 0 }}>
            La víctima también entra en <code className="ic">{BANK}</code>. En la captura, pulsa el filtro <strong>{BANK}</strong> y abre sus paquetes (DNS y TLS) antes de responder.
          </p>
          <div className="quiz__opts">
            {['Usuario y contraseña', 'Solo el dominio (DNS y SNI), las IP, la hora y el tamaño de los datos', 'Nada en absoluto'].map((o, i) => (
              <button key={o} type="button" className={`opt${quiz === i ? (i === 1 ? ' is-ok' : ' is-bad') : ''}`} onClick={() => { setQuiz(i); if (i === 1) onExtra('https'); }}>{o}</button>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}

const day: DayModule = {
  mission: 'Estás en la wifi de una cafetería. Ponte en medio del tráfico de la víctima y entra con lo que captures.',
  intro: [
    {
      title: 'Ponerse en medio',
      blocks: [
        { term: 'Man in the middle', def: 'MITM: el atacante se coloca entre la víctima y su destino, y todo el tráfico pasa por él sin que ninguno de los dos lo note.' },
        { p: 'En una wifi pública, todos los dispositivos están en la misma red local. El router es la "puerta de salida": cada equipo le envía lo que va hacia Internet.' },
      ],
    },
    {
      title: 'ARP: quién es quién en la red local',
      blocks: [
        { p: 'Dentro de una red local, los paquetes se entregan por **dirección MAC**, no por IP. Para saber la MAC del router, tu equipo pregunta a toda la red: "¿quién tiene la 192.168.1.1?". **ARP** no tiene autenticación: cualquiera puede responder… y tu equipo se lo cree.' },
        { term: 'ARP spoofing', def: 'enviar respuestas ARP falsas ("el router soy yo") para que una víctima te envíe su tráfico.' },
        { tip: 'Si el atacante no reenvía los paquetes al router de verdad, la víctima se queda sin Internet. Para pasar desapercibido, hay que reenviarlos.' },
      ],
    },
    {
      title: '¿Y entonces qué ve?',
      blocks: [
        { p: 'Todo lo que viaje **en claro**: consultas DNS, webs `http://`, formularios… Lo que vaya por **HTTPS** pasa cifrado: el atacante ve con quién hablas, pero no qué dices.' },
        { quiz: { q: 'Envías tu contraseña en un formulario de una web `http://` en una wifi pública. ¿Quién puede leerla?', options: ['Solo la web', 'Cualquiera que esté en medio: la wifi, otro usuario con ARP spoofing, el operador…', 'Nadie, las wifi tienen contraseña'], answer: 1, explain: 'HTTP es texto plano. Y la contraseña del wifi la conocen todos los clientes de la cafetería.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Empieza capturando: sin hacer nada, solo ves avisos de difusión (ARP). La víctima no te envía su tráfico. Tienes que convencerla de que tú eres el router.',
    'Usa arpspoof y activa el reenvío de paquetes: si no reenvías, la víctima pierde la conexión y no hace nada interesante.',
    'Busca en la captura los paquetes HTTP (en rojo) y abre el POST /login: los datos del formulario viajan legibles al final del paquete.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Con ARP spoofing hiciste que la víctima creyera que tu MAC era la del router. Con el reenvío activado, su tráfico siguió funcionando… pasando por ti. El login de la intranet antigua iba por **HTTP** y la contraseña viajaba en claro.' },
    { p: 'La visita al banco, en cambio, iba por **HTTPS**: solo viste el dominio (en la consulta DNS y en el SNI del saludo TLS), las IP y el tamaño. Si el atacante intentara descifrarlo poniendo su propio certificado, el navegador mostraría el aviso que viste el día 7.' },
    {
      compare: {
        lang: 'nginx',
        badTitle: 'Servir el login por HTTP',
        goodTitle: 'Solo HTTPS + HSTS',
        bad: `server {
  listen 80;
  server_name intranet-antigua.clinica.example;
  location /login { proxy_pass http://app; }
}`,
        good: `server { listen 80; return 301 https://$host$request_uri; }
server {
  listen 443 ssl;
  http2 on;
  ssl_certificate …;  ssl_certificate_key …;
  # El navegador no volverá a usar HTTP con este dominio
  add_header Strict-Transport-Security "max-age=63072000; includeSubDomains; preload" always;
}`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['En redes públicas, solo webs HTTPS; mejor aún, una VPN de confianza.', 'Nunca aceptes avisos de certificado en una wifi pública.', 'Administradores: HTTPS en todo (también en lo "interno"), HSTS y redirección de HTTP a HTTPS.', 'En redes de empresa: Dynamic ARP Inspection y aislamiento de clientes en el wifi.'] },
  ],
  more: [
    { label: 'Wireshark', url: 'https://www.wireshark.org/', note: 'El analizador de tráfico real (practica en tu propia red).' },
    { label: 'MDN · Strict-Transport-Security', url: 'https://developer.mozilla.org/es/docs/Web/HTTP/Headers/Strict-Transport-Security' },
    { label: 'OWASP · Manipulator-in-the-middle attack', url: 'https://owasp.org/www-community/attacks/Manipulator-in-the-middle_attack' },
  ],
  extras: [{ id: 'https', label: 'Sabes exactamente qué deja ver HTTPS' }],
};

export default day;
