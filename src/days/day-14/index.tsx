import { useEffect, useRef, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { FakeBrowser, Feedback, Panel } from '../kit/ui';

const FLAG = 'FLAG{c4ch3_3nv3n3n4d4_txid_pr3d3c1bl3}';
const TARGET = 'clinica-sonrisas.example';
const REAL_IP = '198.51.100.10';
const EVIL_IP = '203.0.113.66';
const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(4, '0')}`;
const rnd = (n: number) => Math.floor(Math.random() * n);

interface CacheEntry {
  ip: string;
  until: number;
  poisoned?: boolean;
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const txid = useRef(0x3a00 + rnd(0x400));
  const [patched, setPatched] = useState(false);
  const [nsLog, setNsLog] = useState<string[]>([]);
  const [cache, setCache] = useState<Record<string, CacheEntry>>({
    'google.example': { ip: '192.0.2.80', until: Date.now() + 3600_000 },
  });
  const [guess, setGuess] = useState('');
  const [burst, setBurst] = useState(1);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [victim, setVictim] = useState<null | 'real' | 'fake'>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  /** Siguiente consulta del resolver. Vulnerable: TXID secuencial y puerto fijo 53. */
  function nextQuery() {
    if (patched) return { id: rnd(65536), port: 1024 + rnd(64512) };
    txid.current = (txid.current + 1) & 0xffff;
    return { id: txid.current, port: 53 };
  }
  /** Otros clientes de la wifi también hacen consultas entre medias. */
  function background() {
    if (!patched) txid.current = (txid.current + rnd(3)) & 0xffff;
  }

  function probe() {
    background();
    const sub = `x${rnd(100000)}.atacante.example`;
    const q = nextQuery();
    setNsLog((l) => [`Consulta de 192.0.2.53:${q.port} → ${sub} · TXID ${hex(q.id)}`, ...l].slice(0, 12));
    setFb(null);
  }

  function attack() {
    const c = cache[TARGET];
    if (c && c.until > Date.now()) {
      setFb({ kind: 'info', text: `El resolver ya tiene **${TARGET}** en caché (le quedan ${Math.ceil((c.until - Date.now()) / 1000)} s de TTL), así que no pregunta a nadie: no hay carrera que ganar. Espera a que caduque.` });
      return;
    }
    const start = parseInt(guess.replace(/^0x/i, ''), 16);
    if (Number.isNaN(start)) {
      setFb({ kind: 'info', text: 'Escribe el TXID inicial de tu ráfaga en hexadecimal (por ejemplo 0x3A7F).' });
      return;
    }
    if (patched) onExtra('patched');
    background();
    const q = nextQuery();
    const ids = Array.from({ length: burst }, (_, i) => (start + i) & 0xffff);
    const hit = ids.includes(q.id) && q.port === 53;
    if (hit) {
      setCache((cc) => ({ ...cc, [TARGET]: { ip: EVIL_IP, until: Date.now() + 86400_000, poisoned: true } }));
      if (burst === 1) onExtra('sniper');
      setFb({ kind: 'ok', text: `¡Tu respuesta llegó primero con el TXID correcto (${hex(q.id)})! El resolver ha guardado **${TARGET} → ${EVIL_IP}** durante 24 horas. Ahora espera a que alguien de la wifi visite la clínica.` });
    } else {
      onFail();
      setCache((cc) => ({ ...cc, [TARGET]: { ip: REAL_IP, until: Date.now() + 20_000 } }));
      setFb({
        kind: 'bad',
        text: patched
          ? `Fallo. El resolver parcheado usó el TXID ${hex(q.id)} y el puerto de origen ${q.port}, ambos aleatorios: 1 entre ~4 000 millones por intento.`
          : `Fallo: el resolver usó el TXID **${hex(q.id)}** y tus ${burst} respuestas cubrían ${hex(ids[0])}–${hex(ids[ids.length - 1])}. Ganó la respuesta legítima y quedó en caché 20 s.`,
      });
    }
  }

  function visit() {
    const c = cache[TARGET];
    const fake = Boolean(c?.poisoned && c.until > Date.now());
    setVictim(fake ? 'fake' : 'real');
    if (fake) onFlag(FLAG);
  }

  return (
    <>
      <div className="grid2">
        <Panel title="Resolver DNS de la wifi · 192.0.2.53" aside={<label className="row2 small"><input type="checkbox" className="switch" checked={patched} onChange={(e) => setPatched(e.target.checked)} /> Parcheado</label>}>
          <table className="table">
            <thead><tr><th>Dominio en caché</th><th>IP</th><th>TTL</th></tr></thead>
            <tbody>
              {Object.entries(cache).map(([d, e]) => {
                const left = Math.max(0, Math.ceil((e.until - now) / 1000));
                return (
                  <tr key={d} style={left === 0 ? { opacity: 0.45 } : undefined}>
                    <td className="mono small">{d}</td>
                    <td className="mono small">{e.ip} {e.poisoned && <span className="tag tag--bad">envenenada</span>}</td>
                    <td className="mono small">{left ? `${left} s` : 'caducada'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Acepta la primera respuesta que coincida en dominio, <strong>TXID</strong> (16 bits) y puerto. {patched ? 'Ahora con TXID y puerto de origen aleatorios.' : 'Pregunta siempre desde el puerto 53.'}
          </p>
        </Panel>

        <Panel title="Tu servidor DNS · ns.atacante.example">
          <p className="small muted" style={{ marginTop: 0 }}>Eres el dueño de atacante.example: si el resolver te pregunta por un subdominio tuyo, ves su consulta.</p>
          <button className="btn btn--ghost btn--sm" type="button" onClick={probe}>Hacer que el resolver pregunte por un subdominio mío</button>
          <ul className="trace" style={{ marginTop: 10 }}>
            {nsLog.map((l, i) => <li key={i} className="t-result"><code>{l}</code></li>)}
          </ul>
        </Panel>
      </div>

      <Panel title={`Ataque · respuesta falsa "${TARGET} → ${EVIL_IP}"`}>
        <form className="row2" onSubmit={(e) => { e.preventDefault(); attack(); }}>
          <label className="row2 small">TXID inicial <input className="input input--mono" style={{ width: 120 }} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="0x…" aria-label="TXID inicial" /></label>
          <label className="row2 small">Respuestas en la ráfaga: <strong>{burst}</strong>
            <input type="range" min={1} max={10} value={burst} onChange={(e) => setBurst(+e.target.value)} aria-label="Tamaño de la ráfaga" />
          </label>
          <button className="btn btn--accent" type="submit">Provocar consulta + enviar ráfaga</button>
        </form>
        <p className="small muted">El botón hace que el resolver pregunte por {TARGET} y, a la vez, le lanza tus respuestas falsas con TXID consecutivos, antes de que llegue la de verdad.</p>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>

      <Panel title="Víctima conectada a la misma wifi">
        <button className="btn" type="button" onClick={visit}>La víctima abre {TARGET}</button>
        {victim && (
          <div style={{ marginTop: 12 }}>
            <FakeBrowser url={`https://${TARGET}/login`} editable={false} secure>
              {victim === 'real' ? (
                <div className="site"><h1>Clínica Sonrisas</h1><p>Servidor auténtico ({REAL_IP}). La víctima inicia sesión sin problemas.</p></div>
              ) : (
                <div className="site">
                  <h1>Clínica Sonrisas</h1>
                  <p>Copia idéntica servida desde <strong>{EVIL_IP}</strong> (tu servidor). La víctima escribe usuario y contraseña…</p>
                  <Feedback kind="ok">{`Credenciales capturadas. ${FLAG}`}</Feedback>
                  <p className="small muted">¿Y el candado? Si la web falsa no tiene un certificado válido para {TARGET}, el navegador mostraría un aviso (día 7). Por eso HTTPS frena este ataque… si la víctima no ignora el aviso.</p>
                </div>
              )}
            </FakeBrowser>
          </div>
        )}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: `Envenena la caché del resolver DNS de la wifi para que ${TARGET} apunte a tu servidor.`,
  intro: [
    {
      title: 'La agenda de Internet',
      blocks: [
        { p: 'Tu ordenador no sabe qué IP tiene `clinica-sonrisas.example`. Se lo pregunta a un **resolver DNS** (el de tu wifi, tu operador o 1.1.1.1), que a su vez pregunta a los servidores autoritativos del dominio y **guarda la respuesta en caché** durante un tiempo (TTL).' },
        { term: 'DNS', def: 'Domain Name System: traduce nombres de dominio a direcciones IP.' },
        { term: 'TTL', def: 'time to live: segundos que una respuesta puede quedarse en caché.' },
      ],
    },
    {
      title: 'Una carrera de respuestas',
      blocks: [
        { p: 'El DNS clásico va por UDP, sin conexión. El resolver lanza la pregunta y se queda con **la primera respuesta que encaje**: mismo dominio, mismo puerto y mismo **TXID**, un número de 16 bits (0–65 535) que puso en la pregunta.' },
        { p: 'Si un atacante consigue colar una respuesta falsa con el TXID correcto **antes** que la legítima, el resolver la guarda en caché y se la dará a todos sus clientes hasta que caduque.' },
        { term: 'DNS spoofing', def: 'falsificar respuestas DNS. Si afecta a la caché de un resolver, se llama envenenamiento de caché (cache poisoning).' },
      ],
    },
    {
      title: 'El punto débil: la previsibilidad',
      blocks: [
        { p: 'Adivinar un TXID aleatorio es difícil. Pero algunos resolvers antiguos usaban TXID **consecutivos** y siempre el mismo puerto. Si consigues ver un TXID, sabes cuál viene después.' },
        { quiz: { q: '¿Cómo podría un atacante ver qué TXID usa un resolver?', options: ['No puede', 'Haciendo que le pregunte por un dominio del propio atacante: la consulta llega a su servidor', 'Mirando la caché'], answer: 1, explain: 'Si controlas un dominio, controlas su servidor DNS y ves todas las consultas que recibe, con su TXID.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Primero espía: pulsa el botón de tu servidor DNS varias veces y fíjate en cómo cambian los TXID de las consultas que te llegan.',
    'Los TXID van seguidos, pero otros clientes de la wifi también hacen consultas entre medias, así que pueden saltar 1, 2 o 3. Usa una ráfaga que cubra varios números a partir del último que viste + 1.',
    'Justo después de ver un TXID (por ejemplo 0x3A80), lanza el ataque con TXID inicial 0x3A81 y una ráfaga de 4 o 5. Si falla, espera los 20 s de caché y repite. Luego haz que la víctima abra la web.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'El resolver usaba TXID secuenciales y el puerto 53 fijo. Espiando tus propias consultas aprendiste el contador, provocaste la consulta del dominio objetivo y ganaste la carrera con una ráfaga. Todos los clientes de la wifi pasaron a ir a tu IP durante 24 horas.' },
    { p: 'En 2008, Dan Kaminsky demostró que incluso con TXID aleatorios se podía envenenar cualquier resolver en segundos, preguntando por subdominios inventados (`x123.banco.example`) para no tener que esperar al TTL. La solución de urgencia fue aleatorizar también el **puerto de origen**: 16 + ~16 bits de azar. Activa "Parcheado" y compruébalo.' },
    {
      compare: {
        lang: 'text',
        badTitle: 'Resolver vulnerable',
        goodTitle: 'Resolver moderno',
        bad: `TXID: 0x3A81, 0x3A82, 0x3A83…  (secuencial)
Puerto de origen: 53 siempre
Sin validación DNSSEC
→ 1 de unos pocos intentos`,
        good: `TXID: aleatorio (16 bits)
Puerto de origen: aleatorio (~16 bits)
0x20: MAYÚSCULAS aleatorias en la pregunta (cLiNiCa-SoNrIsAs…)
DNSSEC: respuestas firmadas por el dominio
→ 1 entre miles de millones, y firmas imposibles de falsificar`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Usa HTTPS siempre (y HSTS): aunque el DNS mienta, el atacante no tiene un certificado válido.', 'DNS cifrado (DoH/DoT) hacia un resolver de confianza en redes públicas.', 'Administradores: resolvers actualizados, DNSSEC en tus dominios.'] },
  ],
  more: [
    { label: 'Cloudflare · ¿Qué es el envenenamiento de caché DNS?', url: 'https://www.cloudflare.com/es-es/learning/dns/dns-cache-poisoning/' },
    { label: 'An Illustrated Guide to the Kaminsky DNS Vulnerability', url: 'http://unixwiz.net/techtips/iguide-kaminsky-dns-vuln.html', note: 'La explicación clásica, paso a paso.' },
    { label: 'Cómo funciona DNS (cómic)', url: 'https://howdns.works/es/' },
  ],
  extras: [
    { id: 'sniper', label: 'Francotirador: acertaste con una sola respuesta' },
    { id: 'patched', label: 'Probaste el ataque contra el resolver parcheado' },
  ],
};

export default day;
