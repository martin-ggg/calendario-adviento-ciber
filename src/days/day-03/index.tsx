import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';
import { sha256, toHex, randomBytes } from '../../lib/crypt';

const FLAG = 'FLAG{s4l_d1st1nt4_p4r4_c4d4_us3r}';

/** Diccionario del atacante: contraseñas comunes (de filtraciones públicas reales, en español). */
const DICT = [
  '123456', '123456789', 'qwerty', 'password', '12345678', '111111', '123123', '1234567890', '1234567', 'qwerty123',
  '000000', 'abc123', 'password1', 'iloveyou', 'tequiero', 'teamo', 'princesa', 'barcelona', 'realmadrid', 'madrid',
  'sevilla', 'valencia', 'futbol', 'dragon', 'monkey', 'superman', 'batman', 'pokemon', 'starwars', 'naruto',
  'hola123', 'holahola', 'contraseña', 'contrasena', 'clave123', 'admin', 'admin123', 'root', 'toor', 'letmein',
  'sunshine', 'master', 'welcome', 'football', 'shadow', 'michael', 'jennifer', 'daniel', 'alejandro', 'pablo',
  'lucia', 'maria', 'carmen', 'javier', 'sergio', 'laura', 'marta', 'andrea', 'paula', 'sofia',
  'perro', 'gato', 'mascota', 'chocolate', 'galleta', 'verano', 'invierno', 'primavera', 'navidad', 'feliznavidad',
  'sonrisa', 'dientes', 'clinica', 'dentista', 'muela', 'flor', 'rosa', 'estrella', 'luna', 'sol',
  'amor', 'amorcito', 'corazon', 'cariño', 'bebe', 'familia', 'mama', 'papa', 'abuela', 'abuelo',
  'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1q2w3e4r', '1qaz2wsx', 'q1w2e3r4', 'aaaaaa', 'abcdef', 'abcd1234', 'pass1234',
  'secreto', 'misterio', 'tesoro', 'pirata', 'ninja', 'samurai', 'guerrero', 'campeon', 'ganador', 'lider',
  'internet', 'ordenador', 'portatil', 'iphone', 'android', 'google', 'facebook', 'instagram', 'whatsapp', 'tiktok',
  'mariposa', 'unicornio', 'arcoiris', 'fresa', 'manzana', 'platano', 'naranja', 'limon', 'sandia', 'melon',
  '2023', '2024', '2025', 'verano2024', 'navidad2024', 'enero2025', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

interface User {
  user: string;
  role: string;
  pw: string;
}
const USERS: User[] = [
  { user: 'lucia.g', role: 'paciente', pw: '123456' },
  { user: 'marcos.r', role: 'paciente', pw: 'barcelona' },
  { user: 'admin', role: 'administrador', pw: 'sonrisa' },
  { user: 'dra.perez', role: 'dentista', pw: 'Trebol-Cometa-Ancla-81' },
  { user: 'recepcion', role: 'recepción', pw: 'sonrisa' },
  { user: 'ana.m', role: 'paciente', pw: 'princesa' },
];

const short = (h: string) => `${h.slice(0, 14)}…${h.slice(-6)}`;

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [table, setTable] = useState<Map<string, string> | null>(null);
  const [plain, setPlain] = useState<string[]>([]);
  const [salted, setSalted] = useState(false);
  const [saltedRows, setSaltedRows] = useState<{ salt: string; hash: string }[]>([]);
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState<number | null>(null);
  const copyTimer = useRef<number | undefined>(undefined);
  const [result, setResult] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [login, setLogin] = useState({ user: 'admin', pw: '' });
  const [loginFb, setLoginFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // El atacante precalcula la tabla UNA vez, y sirve para cualquier base de datos sin sal.
  useEffect(() => {
    (async () => {
      const m = new Map<string, string>();
      for (const w of DICT) m.set(await sha256(w), w);
      setTable(m);
      setPlain(await Promise.all(USERS.map((u) => sha256(u.pw))));
      setSaltedRows(
        await Promise.all(
          USERS.map(async (u) => {
            const salt = toHex(randomBytes(8));
            return { salt, hash: await sha256(salt + u.pw) };
          }),
        ),
      );
    })();
  }, []);

  const dupes = useMemo(() => {
    const count = new Map<string, number>();
    plain.forEach((h) => count.set(h, (count.get(h) ?? 0) + 1));
    return count;
  }, [plain]);

  function lookup(hash = q) {
    const h = hash.trim().toLowerCase();
    setQ(h);
    if (!table) return;
    if (h.length < 10) {
      setResult({ kind: 'info', text: 'Pega el hash completo (o al menos sus 10 primeros caracteres).' });
      return;
    }
    const hit = [...table.entries()].find(([k]) => k.startsWith(h));
    if (salted) onExtra('salted');
    if (hit) setResult({ kind: 'ok', text: `Encontrado en la tabla: \`${h.slice(0, 12)}…\` → **${hit[1]}**` });
    else
      setResult({
        kind: 'bad',
        text: salted
          ? 'No está. Con sal, la tabla precalculada no sirve: habría que rehacerla entera **para cada usuario y su sal**.'
          : 'No está en la tabla. Esa contraseña no es de las comunes: una tabla solo encuentra lo que se calculó antes.',
      });
  }

  /** Copia el hash completo al portapapeles (con respaldo para navegadores sin Clipboard API). */
  async function copy(hash: string, i: number) {
    try {
      await navigator.clipboard.writeText(hash);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = hash;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(i);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(null), 1500);
  }

  function doLogin() {
    const u = USERS.find((x) => x.user === login.user.trim());
    if (u && u.pw === login.pw) {
      if (u.role === 'administrador') {
        setLoginFb({ kind: 'ok', text: '¡Dentro como administrador! La sal llegó tarde para esta base de datos.' });
        onFlag(FLAG);
      } else setLoginFb({ kind: 'ok', text: `Entraste como ${u.user}, pero la misión es la cuenta de **admin**.` });
    } else {
      onFail();
      setLoginFb({ kind: 'bad', text: 'Usuario o contraseña incorrectos.' });
    }
  }

  const rows = salted ? saltedRows : plain.map((hash) => ({ salt: '', hash }));

  return (
    <>
      <Panel
        title={`Base de datos filtrada · tabla users ${salted ? '(con sal)' : '(sin sal)'}`}
        aside={
          <label className="row2 small">
            <input type="checkbox" className="switch" checked={salted} onChange={(e) => { setSalted(e.target.checked); setResult(null); }} />
            Con sal
          </label>
        }
      >
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>usuario</th>
                {salted && <th>sal</th>}
                <th>{salted ? 'sha256(sal + contraseña)' : 'sha256(contraseña)'}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {USERS.map((u, i) => {
                const r = rows[i];
                if (!r) return null;
                const dup = !salted && (dupes.get(r.hash) ?? 0) > 1;
                return (
                  <tr key={u.user}>
                    <td className="mono">{u.user}</td>
                    {salted && <td className="mono small">{r.salt}</td>}
                    <td className="mono small" title={r.hash}>
                      {short(r.hash)} {dup && <span className="tag tag--bad">repetido</span>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        onClick={() => copy(r.hash, i)}
                        aria-label={`Copiar el hash de ${u.user}`}
                      >
                        {copied === i ? '¡Copiado!' : 'Copiar'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid2">
        <Panel title={`Tabla precalculada del atacante · ${table ? table.size : '…'} hashes`}>
          <p className="muted small" style={{ marginTop: 0 }}>
            Hashes SHA-256 de las contraseñas más usadas, calculados de antemano. Buscar en ella es instantáneo.
          </p>
          <form className="row2" onSubmit={(e) => { e.preventDefault(); lookup(); }}>
            <input className="input input--mono" value={q} onChange={(e) => setQ(e.target.value)} placeholder="pega un hash…" aria-label="Hash a buscar" spellCheck={false} />
            <button className="btn" type="submit" disabled={!table}>Buscar</button>
          </form>
          {result && <Feedback kind={result.kind}>{result.text}</Feedback>}
        </Panel>

        <Panel title="Login de la clínica">
          <form onSubmit={(e) => { e.preventDefault(); doLogin(); }}>
            <label className="field">
              <span>Usuario</span>
              <input className="input" value={login.user} onChange={(e) => setLogin({ ...login, user: e.target.value })} autoCapitalize="off" />
            </label>
            <label className="field">
              <span>Contraseña</span>
              <input className="input" type="password" value={login.pw} onChange={(e) => setLogin({ ...login, pw: e.target.value })} />
            </label>
            <button className="btn btn--accent" type="submit">Entrar</button>
          </form>
          {loginFb && <Feedback kind={loginFb.kind}>{loginFb.text}</Feedback>}
        </Panel>
      </div>
    </>
  );
}

const day: DayModule = {
  mission: 'Te has hecho con la tabla de usuarios de la clínica. Recupera la contraseña de admin y entra.',
  intro: [
    {
      title: 'Las webs no guardan tu contraseña',
      blocks: [
        { p: 'O no deberían. Guardan su **hash**. Al hacer login calculan el hash de lo que escribes y lo comparan con el guardado. Si alguien roba la base de datos, solo se lleva hashes.' },
        { p: 'Pero un hash es determinista: `sha256("123456")` es igual en todas las webs del mundo. ¿Qué pasa si alguien calcula de antemano los hashes de millones de contraseñas comunes?' },
      ],
    },
    {
      title: 'Tablas precalculadas y rainbow tables',
      blocks: [
        { p: 'Una **tabla precalculada** guarda pares hash → contraseña. Romper un hash se convierte en una búsqueda instantánea.' },
        { term: 'Rainbow table', def: 'versión optimizada que guarda solo el principio y el final de "cadenas" de hashes, para ocupar mucho menos a cambio de algo de cálculo al buscar. La idea de fondo es la misma: trabajo hecho antes del ataque.' },
        { p: 'Además, dos usuarios con la misma contraseña tienen el **mismo hash**: si rompes uno, rompes los dos.' },
      ],
    },
    {
      title: 'La sal',
      blocks: [
        { p: 'La solución: antes de calcular el hash, se añade a la contraseña un valor aleatorio distinto para cada usuario, la **sal**, que se guarda junto al hash (no es secreta).' },
        { code: 'usuario   sal               hash\nlucia     9f2c41a07be3d815  sha256("9f2c41a07be3d815" + "123456")\nmarcos    04aa7e91c2d0f366  sha256("04aa7e91c2d0f366" + "123456")\n                            → hashes distintos aunque la contraseña es igual', title: 'Con sal' },
        { quiz: { q: 'Si la sal no es secreta, ¿por qué sirve?', options: ['Porque el atacante no sabe dónde está', 'Porque obliga a calcular los hashes de nuevo para cada usuario, después del robo', 'Porque hace la contraseña más larga y más difícil de adivinar'], answer: 1, explain: 'La sal no impide probar contraseñas, pero hace inútil cualquier trabajo **previo** y que se reaproveche entre usuarios.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Pulsa "Copiar" junto al hash del usuario admin, pégalo en la tabla precalculada del atacante y dale a "Buscar".',
    'Fíjate en la etiqueta "repetido": dos cuentas comparten hash, así que comparten contraseña. Si la tabla encuentra una, tienes las dos.',
    'Cuando la tabla te dé la contraseña de admin, escríbela en el login con el usuario admin. Si activas "Con sal", la tabla deja de servir: compruébalo.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'La contraseña de **admin** (`sonrisa`) estaba en el diccionario del atacante, y además era la misma que la de **recepcion**: sin sal, sus hashes eran idénticos. Con la tabla, romperla costó una búsqueda. La de `dra.perez` (larga y aleatoria) no apareció.' },
    { p: 'Al activar la sal, la misma tabla dejó de encontrar nada y los dos hashes repetidos pasaron a ser distintos.' },
    {
      compare: {
        lang: 'js',
        badTitle: 'Hash rápido sin sal',
        goodTitle: 'Argon2id (sal incluida, lento a propósito)',
        bad: `// Mismo hash para la misma contraseña en todas partes
const hash = sha256(password);
db.save({ user, hash });`,
        good: `import argon2 from 'argon2';
// Genera una sal aleatoria y la guarda dentro del resultado:
// $argon2id$v=19$m=19456,t=2,p=1$<sal>$<hash>
const hash = await argon2.hash(password, { type: argon2.argon2id });
db.save({ user, hash });
// Login:
const ok = await argon2.verify(hash, intento);`,
      },
    },
    { warn: 'La sal frena las tablas, pero no el diccionario: el atacante aún puede probar `123456` con la sal de cada usuario. Por eso además se usa un hash **lento** (Argon2id, bcrypt, scrypt) que convierte miles de millones de intentos por segundo en unos pocos miles.' },
    { h: 'Cómo defenderte' },
    { list: ['Desarrolladores: Argon2id o bcrypt, nunca MD5/SHA-x a pelo para contraseñas.', 'Usuarios: contraseñas únicas por web. Si se filtra una base de datos sin sal, las repetidas caen todas a la vez.', 'Un "pepper" (secreto del servidor, fuera de la base de datos) añade otra capa si roban solo la BD.'] },
  ],
  more: [
    { label: 'OWASP Password Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html', note: 'Parámetros recomendados de Argon2id, bcrypt y scrypt.' },
    { label: 'Rainbow table (Wikipedia)', url: 'https://es.wikipedia.org/wiki/Tabla_arco%C3%ADris', note: 'Cómo funcionan las cadenas y las funciones de reducción.' },
    { label: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/', note: 'Comprueba si tu correo aparece en filtraciones.' },
  ],
  extras: [{ id: 'salted', label: 'Probaste la tabla contra hashes con sal' }],
};

export default day;
