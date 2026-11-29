import { useRef, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Chips, Feedback, Panel } from '../kit/ui';

const FLAG = 'FLAG{d3n3g4r_p0r_d3f3ct0_y_0rd3n}';

/* ---------- Motor de reglas: primera regla que coincide, si no, la política ---------- */
type Action = 'permitir' | 'denegar';
interface Rule {
  line: number;
  action: Action;
  proto: 'tcp' | 'udp' | 'cualquiera';
  src: { ip: number; mask: number } | null; // null = cualquiera
  ports: [number, number] | null;
  text: string;
}

function ipToInt(ip: string): number | null {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
  return ((p[0] << 24) | (p[1] << 16) | (p[2] << 8) | p[3]) >>> 0;
}

function parseRules(src: string): { rules: Rule[]; policy: Action; errors: string[] } {
  const rules: Rule[] = [];
  const errors: string[] = [];
  let policy: Action = 'permitir';
  src.split('\n').forEach((raw, i) => {
    const line = raw.replace(/#.*/, '').trim().toLowerCase();
    if (!line) return;
    const n = i + 1;
    const pol = /^politica\s+(permitir|denegar)$/.exec(line.replace('política', 'politica'));
    if (pol) {
      policy = pol[1] as Action;
      return;
    }
    const m = /^(permitir|denegar)\s+(tcp|udp|cualquiera)\s+desde\s+(\S+)\s+puerto\s+(\S+)$/.exec(line);
    if (!m) {
      errors.push(`Línea ${n}: no entiendo "${raw.trim()}". Formato: permitir|denegar tcp|udp desde IP|RED/MÁSCARA|cualquiera puerto N|N-M|cualquiera`);
      return;
    }
    let s: Rule['src'] = null;
    if (m[3] !== 'cualquiera') {
      const [ip, bits = '32'] = m[3].split('/');
      const v = ipToInt(ip);
      const b = Number(bits);
      if (v === null || !(b >= 0 && b <= 32)) {
        errors.push(`Línea ${n}: dirección no válida "${m[3]}"`);
        return;
      }
      const mask = b === 0 ? 0 : (0xffffffff << (32 - b)) >>> 0;
      s = { ip: (v & mask) >>> 0, mask };
    }
    let ports: Rule['ports'] = null;
    if (m[4] !== 'cualquiera') {
      const r = /^(\d+)(?:-(\d+))?$/.exec(m[4]);
      if (!r) {
        errors.push(`Línea ${n}: puerto no válido "${m[4]}"`);
        return;
      }
      ports = [+r[1], r[2] ? +r[2] : +r[1]];
    }
    rules.push({ line: n, action: m[1] as Action, proto: m[2] as Rule['proto'], src: s, ports, text: raw.trim() });
  });
  return { rules, policy, errors };
}

interface Packet {
  src: string;
  proto: 'tcp' | 'udp';
  port: number;
  what: string;
  legit: boolean;
}

/** Tráfico entrante al servidor de la clínica durante un minuto. */
const TRAFFIC: Packet[] = [
  { src: '81.34.12.9', proto: 'tcp', port: 443, what: 'Paciente pide cita (HTTPS)', legit: true },
  { src: '198.51.100.23', proto: 'tcp', port: 22, what: 'Fuerza bruta SSH: root / 123456', legit: false },
  { src: '88.2.17.140', proto: 'tcp', port: 80, what: 'Visita por http:// (se redirige a HTTPS)', legit: true },
  { src: '45.155.205.1', proto: 'tcp', port: 3306, what: 'Escaneo de MySQL', legit: false },
  { src: '203.0.113.7', proto: 'tcp', port: 22, what: 'Administradora entra por SSH desde la oficina', legit: true },
  { src: '198.51.100.23', proto: 'tcp', port: 443, what: 'Exploit contra la web (/wp-login.php)', legit: false },
  { src: '62.43.99.5', proto: 'tcp', port: 443, what: 'Paciente consulta factura', legit: true },
  { src: '185.220.101.4', proto: 'tcp', port: 23, what: 'Botnet probando Telnet', legit: false },
  { src: '45.155.205.1', proto: 'tcp', port: 16379, what: 'Escaneo de Redis', legit: false },
  { src: '198.51.100.88', proto: 'tcp', port: 22, what: 'Fuerza bruta SSH: admin / admin', legit: false },
  { src: '203.0.113.7', proto: 'tcp', port: 443, what: 'Administradora usa la web', legit: true },
  { src: '91.126.4.33', proto: 'udp', port: 53, what: 'Petición DNS abierta (amplificación)', legit: false },
  { src: '77.27.150.2', proto: 'tcp', port: 443, what: 'Paciente paga con tarjeta', legit: true },
];

function decide(p: Packet, rules: Rule[], policy: Action): { action: Action; by: string } {
  const ip = ipToInt(p.src)!;
  for (const r of rules) {
    if (r.proto !== 'cualquiera' && r.proto !== p.proto) continue;
    if (r.src && ((ip & r.src.mask) >>> 0) !== r.src.ip) continue;
    if (r.ports && (p.port < r.ports[0] || p.port > r.ports[1])) continue;
    return { action: r.action, by: `línea ${r.line}` };
  }
  return { action: policy, by: 'política por defecto' };
}

const START = `# Reglas del servidor de la clínica (se leen de arriba abajo)
# La primera que coincide decide. Si ninguna coincide, se aplica la política.
politica permitir
`;

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [src, setSrc] = useState(START);
  const [results, setResults] = useState<{ p: Packet; action: Action; by: string }[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);

  function add(line: string) {
    setSrc((s) => (s.endsWith('\n') || !s ? s : `${s}\n`) + line + '\n');
  }

  function simulate() {
    const { rules, policy, errors: errs } = parseRules(src);
    setErrors(errs);
    if (errs.length) {
      setResults(null);
      return;
    }
    const res = TRAFFIC.map((p) => ({ p, ...decide(p, rules, policy) }));
    setResults(res);
    const legitBlocked = res.filter((r) => r.p.legit && r.action === 'denegar').length;
    const attacksPassed = res.filter((r) => !r.p.legit && r.action === 'permitir').length;
    if (!legitBlocked && !attacksPassed) {
      if (policy === 'denegar') onExtra('default-deny');
      if (rules.length <= 5) onExtra('minimal');
      setFb({ kind: 'ok', text: `¡Perfecto! ${res.filter((r) => r.p.legit).length} conexiones legítimas pasan y los ${res.filter((r) => !r.p.legit).length} ataques se quedan fuera.` });
      onFlag(FLAG);
    } else {
      onFail();
      setFb({
        kind: 'bad',
        text: [attacksPassed && `${attacksPassed} ataque${attacksPassed > 1 ? 's' : ''} ha${attacksPassed > 1 ? 'n' : ''} pasado`, legitBlocked && `${legitBlocked} ${legitBlocked > 1 ? 'conexiones legítimas bloqueadas' : 'conexión legítima bloqueada'} (¡pacientes enfadados!)`].filter(Boolean).join(' y ') + '.',
      });
    }
  }

  return (
    <div className="grid2">
      <Panel title="Reglas del firewall">
        <textarea ref={ta} className="input input--mono" rows={12} value={src} onChange={(e) => setSrc(e.target.value)} spellCheck={false} aria-label="Reglas del firewall" />
        <Chips
          label="Plantillas"
          items={['permitir tcp desde cualquiera puerto 443', 'permitir tcp desde 203.0.113.7 puerto 22', 'denegar tcp desde 198.51.100.0/24 puerto cualquiera', 'politica denegar']}
          onPick={add}
        />
        <button type="button" className="btn btn--accent" onClick={simulate}>Simular un minuto de tráfico</button>
        {errors.map((e) => <Feedback key={e} kind="bad">{e}</Feedback>)}
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
      <Panel title={`Tráfico entrante a 10.0.16.10 ${results ? '· resultado' : ''}`}>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Origen</th><th>Destino</th><th>Qué es</th>{results && <th>Decisión</th>}</tr></thead>
            <tbody>
              {(results ?? TRAFFIC.map((p) => ({ p, action: null, by: '' }))).map((r, i) => {
                const wrong = r.action && ((r.p.legit && r.action === 'denegar') || (!r.p.legit && r.action === 'permitir'));
                return (
                  <tr key={i} style={wrong ? { background: 'var(--bad-bg)' } : undefined}>
                    <td className="mono small">{r.p.src}</td>
                    <td className="mono small">{r.p.proto}/{r.p.port}</td>
                    <td className="small">{r.p.legit ? '🙂' : '😈'} {r.p.what}</td>
                    {r.action && (
                      <td className="small">
                        <span className={`tag ${r.action === 'permitir' ? 'tag--ok' : 'tag--bad'}`}>{r.action === 'permitir' ? 'pasa' : 'bloqueado'}</span>
                        <br /><span className="muted">{r.by}</span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>🙂 legítimo · 😈 ataque. Una regla <code className="ic">desde 198.51.100.0/24</code> cubre de 198.51.100.0 a 198.51.100.255.</p>
      </Panel>
    </div>
  );
}

const day: DayModule = {
  mission: 'Escribe las reglas del firewall de la clínica: fuera todos los ataques, sin cortar a ningún paciente.',
  intro: [
    {
      title: 'El portero de la red',
      blocks: [
        { p: 'Un **firewall** decide qué conexiones entran (y salen) de un equipo o una red, según reglas: origen, destino, protocolo y puerto.' },
        { p: 'Ayer viste lo que un escaneo encuentra. Un buen firewall hace que ese escaneo solo vea lo imprescindible.' },
      ],
    },
    {
      title: 'Cómo se leen las reglas',
      blocks: [
        { p: 'Las reglas se comprueban **en orden** y la **primera que coincide** decide. Si ninguna coincide, se aplica la **política por defecto**.' },
        { code: 'permitir tcp desde 203.0.113.7 puerto 22    # SSH solo desde la oficina\npermitir tcp desde cualquiera puerto 443     # web para todos\npolitica denegar                              # todo lo demás, fuera', title: 'Sintaxis de hoy (parecida a ufw/iptables)' },
        { term: 'CIDR', def: 'forma de escribir un rango de IP: `198.51.100.0/24` son las 256 direcciones que empiezan por 198.51.100.' },
      ],
    },
    {
      title: 'Lista negra o lista blanca',
      blocks: [
        { list: ['**Lista negra** (política permitir): bloqueas lo malo que conoces. Lo malo que no conoces, entra.', '**Lista blanca** (política denegar): solo entra lo que has permitido expresamente. Es el principio de **denegar por defecto**.'] },
        { quiz: { q: 'Quieres bloquear a un atacante que ataca tu web (443), pero dejar la web abierta al resto. ¿Dónde va la regla que lo deniega?', options: ['Después de "permitir … puerto 443"', 'Antes de "permitir … puerto 443"'], answer: 1, explain: 'Si va después, el "permitir" coincide primero y la denegación nunca se aplica.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Simula primero tal cual: con "politica permitir" pasa todo. Mira qué puertos necesitan de verdad los 🙂 (son pocos).',
    'Cambia a "politica denegar" y añade solo lo necesario: la web (80 y 443) para todos y SSH (22) solo desde la IP de la oficina.',
    'Aún queda un 😈 que ataca la web desde la red 198.51.100.0/24. Deniega esa red con una regla colocada ANTES de las que permiten el 80 y el 443.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Con "permitir por defecto" entraba todo: SSH para cualquiera, MySQL, Redis, Telnet, DNS abierto… Con **denegar por defecto** solo hacía falta abrir 80/443 a todos y 22 a una IP. Y el atacante que usaba el puerto 443 obligaba a pensar en el **orden**: su denegación tiene que ir antes que el permiso general.' },
    {
      code: `# Equivalente con ufw (Ubuntu)
ufw default deny incoming
ufw default allow outgoing
ufw deny from 198.51.100.0/24        # va primero: ufw inserta en orden
ufw allow 80,443/tcp
ufw allow from 203.0.113.7 to any port 22 proto tcp
ufw enable`,
      lang: 'bash',
      title: 'En un servidor real',
      tone: 'good',
    },
    { h: 'Cómo defenderte' },
    { list: ['Denegar por defecto, también en el tráfico de salida si puedes.', 'SSH solo desde IP conocidas o tras una VPN, y con claves en lugar de contraseñas.', 'Bloquear IP una a una no escala: herramientas como fail2ban lo automatizan, y un WAF filtra ataques dentro del tráfico web permitido.', 'Revisa las reglas: las reglas olvidadas ("temporal, para probar") son un clásico.'] },
  ],
  more: [
    { label: 'Ubuntu · UFW', url: 'https://help.ubuntu.com/community/UFW', note: 'El firewall sencillo de Ubuntu.' },
    { label: 'nftables wiki', url: 'https://wiki.nftables.org/', note: 'El sistema de firewall moderno de Linux.' },
    { label: 'CIS Controls · Network Infrastructure', url: 'https://www.cisecurity.org/controls', note: 'Buenas prácticas de endurecimiento de red.' },
  ],
  extras: [
    { id: 'default-deny', label: 'Lista blanca: usaste "politica denegar"' },
    { id: 'minimal', label: 'Minimalista: lo resolviste con 5 reglas o menos' },
  ],
};

export default day;
