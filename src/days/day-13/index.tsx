import { useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Panel, Terminal, type TermLine } from '../kit/ui';

const FLAG = 'FLAG{p0rt_4lt0_r3d1s_s1n_cl4v3}';
const IP = '10.0.13.37';

type State = 'open' | 'closed' | 'filtered';
interface Port {
  port: number;
  state: State;
  service: string;
  version?: string;
  banner?: string;
}
/** El servidor ficticio. Cualquier puerto no listado está "closed" (responde RST). */
const PORTS: Port[] = [
  { port: 22, state: 'open', service: 'ssh', version: 'OpenSSH 9.6p1 Ubuntu 3ubuntu13.5', banner: 'SSH-2.0-OpenSSH_9.6p1 Ubuntu-3ubuntu13.5' },
  { port: 80, state: 'open', service: 'http', version: 'nginx 1.24.0' },
  { port: 443, state: 'open', service: 'https', version: 'nginx 1.24.0' },
  { port: 3306, state: 'filtered', service: 'mysql' },
  { port: 16379, state: 'open', service: 'unknown', version: 'Redis key-value store 7.2.4 (sin autenticación)', banner: '' },
];
const TOP = [21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 3306, 3389, 5432, 6379, 8080];

const KEYS: Record<string, string> = {
  'sesion:lucia.g': '{"rol":"paciente","exp":1798761600}',
  'sesion:admin': '{"rol":"admin","exp":1798761600}',
  'config:smtp': 'smtp.clinica-sonrisas.example:587',
  flag: FLAG,
};

function parsePorts(spec: string | undefined): number[] | 'all' | null {
  if (spec === undefined) return TOP;
  if (spec === '-') return 'all';
  const out: number[] = [];
  for (const part of spec.split(',')) {
    const r = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!r) return null;
    const a = +r[1];
    const b = r[2] ? +r[2] : a;
    if (a < 1 || b > 65535 || b < a) return null;
    for (let p = a; p <= b && out.length < 70000; p++) out.push(p);
  }
  return out;
}

function stateOf(p: number): Port {
  return PORTS.find((x) => x.port === p) ?? { port: p, state: 'closed', service: '' };
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [lines, setLines] = useState<TermLine[]>([
    { kind: 'dim', text: `Kali (laboratorio) · objetivo autorizado: ${IP} (servidor de pruebas de la clínica)` },
    { kind: 'dim', text: 'Escribe "help" para ver los comandos.' },
  ]);
  const [redis, setRedis] = useState(false);

  const out = (...l: TermLine[]) => setLines((x) => [...x, ...l]);

  function nmap(args: string[]) {
    const target = args.find((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a));
    if (!target) return out({ kind: 'err', text: 'Uso: nmap [-sV] [-p puertos | -p-] <ip>' });
    if (target !== IP) return out({ kind: 'err', text: `Nmap done: 1 IP address (0 hosts up) scanned. ${target} no responde (fuera del laboratorio).` });
    let spec: string | undefined;
    const pi = args.findIndex((a) => a.startsWith('-p'));
    if (pi >= 0) spec = args[pi] === '-p' ? args[pi + 1] : args[pi].slice(2);
    const ports = parsePorts(spec);
    if (ports === null) return out({ kind: 'err', text: 'Especificación de puertos no válida. Ejemplos: -p 22  -p 1-1000  -p 22,80,443  -p-' });
    const sV = args.includes('-sV');
    if (sV) onExtra('versions');
    const list = ports === 'all' ? PORTS.map((p) => p.port) : ports;
    const scanned = ports === 'all' ? 65535 : ports.length;
    const shown = list.map(stateOf).filter((p) => p.state !== 'closed').sort((a, b) => a.port - b.port);
    const res: TermLine[] = [
      { kind: 'out', text: `Starting Nmap 7.95 · Nmap scan report for ${IP}\nHost is up (0.0021s latency).\nNot shown: ${scanned - shown.length} closed tcp ports (reset)` },
      { kind: 'out', text: `PORT       STATE     SERVICE${sV ? '   VERSION' : ''}` },
      ...shown.map((p) => ({
        kind: (p.state === 'open' ? 'ok' : 'out') as TermLine['kind'],
        text: `${`${p.port}/tcp`.padEnd(10)} ${p.state.padEnd(9)} ${p.service.padEnd(9)}${sV && p.version ? ` ${p.version}` : ''}`,
      })),
      { kind: 'dim', text: `Nmap done: 1 IP address (1 host up) scanned in ${ports === 'all' ? '41.87' : '1.32'} seconds` },
    ];
    out(...res);
    if (ports !== 'all' && !list.includes(16379)) out({ kind: 'dim', text: `(Se han escaneado ${scanned} puertos. Un servidor tiene 65 535.)` });
  }

  function connect(port: number) {
    const p = stateOf(port);
    if (p.state === 'closed') {
      onFail();
      return out({ kind: 'err', text: `(UNKNOWN) [${IP}] ${port} (?) : Connection refused` });
    }
    if (p.state === 'filtered') {
      onFail();
      return out({ kind: 'err', text: `(UNKNOWN) [${IP}] ${port} (?) : Connection timed out` });
    }
    if (port === 22) {
      onExtra('banner');
      return out({ kind: 'ok', text: p.banner! }, { kind: 'dim', text: '(El servidor SSH se presenta con su versión. Sin credenciales no hay más.)' });
    }
    if (port === 80 || port === 443) return out({ kind: 'out', text: 'HTTP/1.1 400 Bad Request\nServer: nginx/1.24.0' });
    setRedis(true);
    out({ kind: 'ok', text: `Conectado a ${IP}:${port}. (Redis habla en texto: prueba PING, INFO, KEYS *, GET <clave>, QUIT)` });
  }

  function redisCmd(cmd: string) {
    const [c, ...rest] = cmd.split(/\s+/);
    const C = c.toUpperCase();
    if (C === 'QUIT' || C === 'EXIT') {
      setRedis(false);
      return out({ kind: 'dim', text: '+OK (conexión cerrada)' });
    }
    if (C === 'PING') return out({ kind: 'out', text: '+PONG' });
    if (C === 'INFO') return out({ kind: 'out', text: '# Server\nredis_version:7.2.4\nos:Linux 6.8.0-49-generic x86_64\ntcp_port:16379\n# Security\nrequirepass:(vacío)\nprotected-mode:no' });
    if (C === 'KEYS') {
      if (rest[0] !== '*') return out({ kind: 'out', text: '(empty array)' });
      return out({ kind: 'out', text: Object.keys(KEYS).map((k, i) => `${i + 1}) "${k}"`).join('\n') });
    }
    if (C === 'GET') {
      const k = rest.join(' ').replace(/^"|"$/g, '');
      if (!(k in KEYS)) {
        onFail();
        return out({ kind: 'out', text: '(nil)' });
      }
      out({ kind: k === 'flag' ? 'ok' : 'out', text: `"${KEYS[k]}"` });
      if (k === 'flag') onFlag(FLAG);
      if (k === 'sesion:admin') onExtra('session');
      return;
    }
    if (C === 'AUTH') return out({ kind: 'err', text: '-ERR AUTH <password> called without any password configured for the default user.' });
    onFail();
    out({ kind: 'err', text: `-ERR unknown command '${c}'` });
  }

  function onCommand(cmd: string) {
    setLines((l) => [...l, { kind: 'in', text: cmd }]);
    if (redis) return redisCmd(cmd);
    const args = cmd.split(/\s+/);
    switch (args[0]) {
      case 'help':
        return out({
          kind: 'out',
          text: [
            'nmap <ip>                     escanea los 1000 puertos más comunes (aquí, una muestra)',
            'nmap -p 1-1000 <ip>           escanea un rango   ·   -p- escanea los 65 535',
            'nmap -sV -p 22,80 <ip>        detecta la versión de cada servicio',
            'nc <ip> <puerto>              abre una conexión TCP en crudo',
            'ping <ip>                     comprueba si el equipo responde',
            'clear                         limpia la pantalla',
          ].join('\n'),
        });
      case 'clear':
        return setLines([]);
      case 'ping':
        return out({ kind: args[1] === IP ? 'out' : 'err', text: args[1] === IP ? `64 bytes from ${IP}: icmp_seq=1 ttl=64 time=2.1 ms\n64 bytes from ${IP}: icmp_seq=2 ttl=64 time=1.9 ms` : 'Destination Host Unreachable' });
      case 'nmap':
        return nmap(args.slice(1));
      case 'nc':
      case 'ncat':
      case 'telnet':
      case 'redis-cli': {
        const ip = args.find((a) => /^\d+\.\d+\.\d+\.\d+$/.test(a));
        const port = args[0] === 'redis-cli' ? +(args[args.indexOf('-p') + 1] ?? 6379) : +(args.filter((a) => /^\d+$/.test(a)).pop() ?? NaN);
        if (ip !== IP || !port) return out({ kind: 'err', text: `Uso: ${args[0] === 'redis-cli' ? 'redis-cli -h <ip> -p <puerto>' : `${args[0]} <ip> <puerto>`}` });
        return connect(port);
      }
      default:
        onFail();
        return out({ kind: 'err', text: `${args[0]}: orden no encontrada (prueba "help")` });
    }
  }

  return (
    <div className="grid2" style={{ alignItems: 'start' }}>
      <Terminal
        lines={lines}
        onCommand={onCommand}
        prompt={redis ? `${IP}:16379>` : 'tú@kali:~$'}
        suggestions={redis ? ['PING', 'INFO', 'KEYS *', 'QUIT'] : ['help', `nmap ${IP}`, `nmap -sV ${IP}`]}
      />
      <Panel title="Cómo sabe nmap si un puerto está abierto">
        <table className="table">
          <thead><tr><th>Tú envías</th><th>Recibes</th><th>Estado</th></tr></thead>
          <tbody>
            <tr><td className="mono">SYN</td><td className="mono">SYN/ACK</td><td><span className="tag tag--ok">open</span> hay un servicio escuchando</td></tr>
            <tr><td className="mono">SYN</td><td className="mono">RST</td><td><span className="tag">closed</span> nadie escucha</td></tr>
            <tr><td className="mono">SYN</td><td>nada</td><td><span className="tag tag--bad">filtered</span> un firewall lo descarta</td></tr>
          </tbody>
        </table>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Es el inicio del saludo TCP (three-way handshake). Con <code className="ic">-sV</code>, nmap además habla con cada servicio para averiguar qué programa y versión es.
        </p>
      </Panel>
    </div>
  );
}

const day: DayModule = {
  mission: `Escanea el servidor ${IP}, encuentra el servicio mal configurado y saca la flag que guarda.`,
  intro: [
    {
      title: 'Puertos: las puertas de un servidor',
      blocks: [
        { p: 'Una IP identifica a un equipo; un **puerto** (de 1 a 65 535) identifica a un programa dentro de él. Por convenio, 22 es SSH, 80 HTTP, 443 HTTPS, 3306 MySQL…' },
        { p: 'Cada puerto abierto es un servicio que alguien puede tocar desde la red. Saber cuáles hay es el primer paso de cualquier auditoría (y de cualquier ataque).' },
        { term: 'Port scanning', def: 'escaneo de puertos: probar muchos puertos de un equipo para ver cuáles responden.' },
      ],
    },
    {
      title: 'nmap',
      blocks: [
        { p: 'La herramienta clásica es **nmap**. Para cada puerto envía el primer paquete del saludo TCP y mira la respuesta: SYN/ACK (abierto), RST (cerrado) o silencio (filtrado por un firewall).' },
        { code: 'nmap 10.0.13.37            # puertos más comunes\nnmap -p- 10.0.13.37        # los 65 535\nnmap -sV -p 22 10.0.13.37  # qué versión corre en el 22', lang: 'bash' },
        { warn: 'Escanear equipos sin permiso puede ser delito (art. 197 bis del Código Penal). Hoy el objetivo es un servidor de laboratorio, simulado dentro de tu navegador.' },
      ],
    },
    {
      title: 'Seguridad por oscuridad',
      blocks: [
        { p: 'Mover un servicio a un puerto raro (por ejemplo, Redis del 6379 al 16379) **no lo protege**: solo lo saca del escaneo rápido. Quien escanee todos los puertos lo encontrará.' },
        { quiz: { q: 'Un escaneo básico muestra 22, 80 y 443. ¿Puedes concluir que no hay nada más?', options: ['Sí', 'No: solo has mirado los puertos más comunes'], answer: 1, explain: 'Por defecto nmap prueba ~1000 puertos de 65 535.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Empieza por "nmap 10.0.13.37". Verás lo típico de un servidor web. ¿Has escaneado todos los puertos?',
    'Repite el escaneo con -p- para mirar los 65 535 puertos, y usa -sV sobre lo que aparezca para saber qué servicio es.',
    'El 16379 es Redis sin contraseña. Conéctate con "nc 10.0.13.37 16379" y usa KEYS * para listar las claves y GET para leer la que te interesa.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'El escaneo rápido solo enseñaba SSH y la web. Con `-p-` apareció el **16379**, y `-sV` reveló un **Redis sin contraseña** expuesto a la red: cualquiera podía leer (y escribir) sesiones, configuración y secretos. Miles de servidores Redis así han sido usados para minar criptomonedas o robar datos.' },
    {
      compare: {
        lang: 'conf',
        badTitle: 'redis.conf expuesto',
        goodTitle: 'redis.conf endurecido',
        bad: `bind 0.0.0.0          # escucha en todas las interfaces
port 16379            # "nadie lo encontrará aquí"
protected-mode no
# requirepass (sin contraseña)`,
        good: `bind 127.0.0.1 ::1    # solo accesible desde el propio servidor
port 6379
protected-mode yes
requirepass <contraseña larga y aleatoria>  # o ACLs por usuario
# + firewall: nadie de fuera llega a este puerto (día 16)`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Escanea tus propios servidores con regularidad: lo que tú ves, lo ve el atacante.', 'Expón solo lo imprescindible (normalmente 443) y cierra el resto con un firewall.', 'Bases de datos y cachés solo en la red interna y siempre con autenticación.', 'Actualiza: los banners (`-sV`) revelan versiones con fallos conocidos.'] },
  ],
  more: [
    { label: 'Nmap Reference Guide', url: 'https://nmap.org/book/man.html', note: 'El manual oficial, con todos los tipos de escaneo.' },
    { label: 'Shodan', url: 'https://www.shodan.io/', note: 'Buscador de servicios expuestos en Internet (verás muchos Redis abiertos).' },
    { label: 'Redis security', url: 'https://redis.io/docs/latest/operate/oss_and_stack/management/security/' },
    { label: 'TryHackMe · Nmap', url: 'https://tryhackme.com/room/furthernmap', note: 'Sala práctica para seguir aprendiendo.' },
  ],
  extras: [
    { id: 'versions', label: 'Usaste -sV para identificar versiones' },
    { id: 'banner', label: 'Banner grabbing: leíste el saludo del SSH' },
    { id: 'session', label: 'Encontraste la sesión de admin guardada en Redis' },
  ],
};

export default day;
