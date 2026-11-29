import { useCallback, useEffect, useRef, useState } from 'react';
import type { Database } from 'sql.js';
import type { ChallengeProps, DayModule } from '../types';
import { Code } from '../kit/Blocks';
import { Feedback, InsertBar, Panel } from '../kit/ui';
import { getSql } from '../../lib/sqljs';

const FLAG = 'FLAG{0R_1_3qu4l_1_s13mpr3_c13rt0}';
const FLAG_UNION = 'FLAG{un10n_s3l3ct_l0_v3_t0d0}';

const SCHEMA = `
CREATE TABLE users (id INTEGER PRIMARY KEY, usuario TEXT, password TEXT, rol TEXT);
INSERT INTO users VALUES
  (1, 'admin',     'Zr8#kQ2!vLp0', 'admin'),
  (2, 'dra.perez', 'Muela-Feliz-77', 'dentista'),
  (3, 'recepcion', 'agenda2026',    'recepcion'),
  (4, 'lucia.g',   'sonrisa123',    'paciente');
CREATE TABLE secretos (id INTEGER PRIMARY KEY, nombre TEXT, valor TEXT);
INSERT INTO secretos VALUES
  (1, 'clave_api_pagos', '${FLAG_UNION}'),
  (2, 'wifi_clinica',    'Sonrisas-Invitados-2026');
`;

async function freshDb(): Promise<Database> {
  const SQL = await getSql();
  const db = new SQL.Database();
  db.run(SCHEMA);
  return db;
}

const q = (u: string, p: string) => `SELECT * FROM users WHERE usuario = '${u}' AND password = '${p}'`;

type Result =
  | { kind: 'error'; msg: string }
  | { kind: 'empty' }
  | { kind: 'login'; row: Record<string, unknown>; rows: number };

function runLogin(db: Database, u: string, p: string): Result {
  try {
    // ⚠️ Vulnerable a propósito: el input se pega dentro de la consulta.
    const res = db.exec(q(u, p));
    const first = res.find((r) => r.columns.length > 0);
    if (!first || first.values.length === 0) return { kind: 'empty' };
    const row: Record<string, unknown> = {};
    first.columns.forEach((c, i) => (row[c] = first.values[0][i]));
    return { kind: 'login', row, rows: first.values.length };
  } catch (e) {
    return { kind: 'error', msg: (e as Error).message };
  }
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [db, setDb] = useState<Database | null>(null);
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const uRef = useRef<HTMLInputElement>(null);
  const pRef = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState<'u' | 'p'>('u');

  const reset = useCallback(async () => {
    setDb(await freshDb());
    setRes(null);
  }, []);
  useEffect(() => {
    reset();
  }, [reset]);

  function login() {
    if (!db) return;
    const r = runLogin(db, user, pass);
    setRes(r);
    if (r.kind === 'error') {
      onExtra('error');
      onFail();
      if (/no such table: users/.test(r.msg)) onExtra('drop');
    } else if (r.kind === 'empty') onFail();
    else {
      const values = Object.values(r.row).map(String);
      if (values.includes(FLAG_UNION)) onExtra('union');
      if (/drop\s+table/i.test(user + pass)) onExtra('drop');
      if (r.row.rol === 'admin') onFlag(FLAG);
    }
  }

  // Resaltado sencillo: lo que escribió el usuario en otro color
  const parts = [`SELECT * FROM users WHERE usuario = '`, user, `' AND password = '`, pass, `'`];

  return (
    <div className="grid2">
      <Panel title="clinica-sonrisas.example/login">
        <form onSubmit={(e) => { e.preventDefault(); login(); }}>
          <label className="field">
            <span>Usuario</span>
            <input ref={uRef} className="input input--mono" value={user} onChange={(e) => setUser(e.target.value)} onFocus={() => setFocus('u')} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" />
          </label>
          <label className="field">
            <span>Contraseña</span>
            <input ref={pRef} className="input input--mono" value={pass} onChange={(e) => setPass(e.target.value)} onFocus={() => setFocus('p')} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="off" />
          </label>
          <InsertBar
            inputRef={focus === 'u' ? uRef : pRef}
            value={focus === 'u' ? user : pass}
            onChange={focus === 'u' ? setUser : setPass}
            chars={["'", '"', '--', ' ', '=', 'OR ', '1', '(', ')', ',', 'UNION SELECT ', 'FROM ', ';']}
          />
          <div className="row2">
            <button className="btn btn--accent" type="submit" disabled={!db}>{db ? 'Entrar' : 'Cargando SQLite…'}</button>
            <button className="btn btn--ghost btn--sm" type="button" onClick={reset}>Restaurar base de datos</button>
          </div>
        </form>
        {res?.kind === 'error' && (
          <Feedback kind="bad">
            <strong>500 · Error de base de datos</strong>
            <br />
            <code className="ic">{res.msg}</code>
          </Feedback>
        )}
        {res?.kind === 'empty' && <Feedback kind="bad">Usuario o contraseña incorrectos.</Feedback>}
        {res?.kind === 'login' && (
          <Feedback kind={res.row.rol === 'admin' ? 'ok' : 'info'}>
            Bienvenido/a, <strong>{String(res.row.usuario)}</strong> · rol <code className="ic">{String(res.row.rol)}</code>
            {res.rows > 1 && <span className="small"> (la consulta devolvió {res.rows} filas; la web se queda con la primera)</span>}
          </Feedback>
        )}
      </Panel>

      <Panel title="Lo que ejecuta el servidor (SQLite real)">
        <pre className="codeblock" style={{ padding: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
          {parts.map((p, i) => (
            <span key={i} style={i % 2 ? { background: 'rgba(212,175,106,.35)', borderRadius: 3 } : undefined}>{p}</span>
          ))}
        </pre>
        <p className="small muted">En dorado, lo que tú escribes, pegado tal cual dentro de la consulta.</p>
        <Code
          tone="bad"
          lang="js"
          code={`// login.js\nconst sql = "SELECT * FROM users WHERE usuario = '" + usuario +\n            "' AND password = '" + password + "'";\nconst fila = db.exec(sql)[0];\nif (fila) iniciarSesion(fila);`}
        />
        <p className="small muted" style={{ marginBottom: 0 }}>Tablas: <code className="ic">users(id, usuario, password, rol)</code> y alguna más…</p>
      </Panel>
    </div>
  );
}

/* ---------- Explicación final: la versión parametrizada, para comprobar que el ataque ya no funciona ---------- */
function FixedLogin() {
  const [db, setDb] = useState<Database | null>(null);
  const [user, setUser] = useState("admin' --");
  const [pass, setPass] = useState('');
  const [out, setOut] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  useEffect(() => {
    freshDb().then(setDb);
  }, []);
  function login() {
    if (!db) return;
    const st = db.prepare('SELECT * FROM users WHERE usuario = ? AND password = ?');
    st.bind([user, pass]);
    const found = st.step() ? st.getAsObject() : null;
    st.free();
    setOut(found ? { kind: 'ok', text: `Bienvenido/a, ${found.usuario}` } : { kind: 'bad', text: 'Usuario o contraseña incorrectos. Tu payload se trató como un nombre de usuario raro, no como SQL.' });
  }
  return (
    <Panel title="Pruébalo: la misma web con consultas parametrizadas">
      <form className="grid2" onSubmit={(e) => { e.preventDefault(); login(); }}>
        <input className="input input--mono" value={user} onChange={(e) => setUser(e.target.value)} aria-label="Usuario" spellCheck={false} />
        <input className="input input--mono" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Contraseña" spellCheck={false} placeholder="contraseña" />
        <button className="btn" type="submit" disabled={!db}>Entrar (versión segura)</button>
      </form>
      {out && <Feedback kind={out.kind}>{out.text}</Feedback>}
    </Panel>
  );
}

const day: DayModule = {
  mission: 'Entra en el login de la clínica como administrador sin conocer su contraseña.',
  intro: [
    {
      title: 'Un login por dentro',
      blocks: [
        { p: 'Cuando escribes usuario y contraseña, el servidor suele preguntar a la base de datos algo así:' },
        { code: "SELECT * FROM users\nWHERE usuario = 'lucia.g' AND password = 'sonrisa123'", lang: 'sql' },
        { p: 'Si devuelve una fila, estás dentro. El problema empieza cuando esa consulta se construye **pegando** lo que escribes dentro del texto SQL.' },
      ],
    },
    {
      title: 'Datos que se convierten en código',
      blocks: [
        { p: 'Si en el usuario escribes una comilla `\'`, cierras la cadena antes de tiempo y lo que viene después **ya no es dato: es SQL**.' },
        { term: 'SQL injection', def: 'inyectar SQL propio en una consulta a través de un campo de entrada.' },
        { term: 'Payload', def: 'la "carga" que envías para explotar la vulnerabilidad: el texto malicioso.' },
        { p: 'Dos piezas de SQL que te serán útiles: `--` comenta todo lo que queda de línea, y `OR` hace que una condición sea cierta si **cualquiera** de sus partes lo es.' },
      ],
    },
    {
      title: 'Por qué sigue existiendo',
      blocks: [
        { p: 'Se conoce desde 1998 y sigue en el OWASP Top 10 (A03, Injection). En 2023, la inyección SQL en MOVEit expuso datos de más de 2000 organizaciones.' },
        { quiz: { q: "¿Qué hace `--` en `... WHERE usuario = 'admin' --' AND password = ''`?", options: ['Resta', 'Comenta el resto: la comprobación de la contraseña desaparece', 'Da error siempre'], answer: 1, explain: 'Todo lo que va detrás de `--` es un comentario para SQLite. Pruébalo en el reto.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    "Escribe solo una comilla ' en el usuario y pulsa Entrar. Lee el error: te dice que has roto la sintaxis de la consulta. Mira en el panel derecho cómo queda.",
    "Necesitas que la condición del WHERE sea verdadera aunque no sepas la contraseña. Cierra la comilla del usuario y añade una condición que siempre se cumpla, o haz desaparecer la parte de la contraseña con un comentario (--).",
    "El usuario administrador se llama admin. ¿Qué pasa si el usuario es admin seguido de una comilla y un comentario? Recuerda dejar un espacio después de -- .",
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: "Con `admin' -- ` la consulta quedó como `WHERE usuario = 'admin' -- ' AND password = ''`: todo lo de la contraseña se volvió comentario. Con `' OR '1'='1` en la contraseña, el WHERE pasó a ser cierto para **todas** las filas, y la web entró con la primera (admin)." },
    { p: "Con `' UNION SELECT 1, valor, 3, 4 FROM secretos -- ` se puede leer cualquier tabla: la web muestra la segunda columna como nombre de usuario. Y los mensajes de error, al mostrar el detalle de SQLite, ayudan al atacante a ajustar el payload." },
    {
      compare: {
        lang: 'js',
        badTitle: 'Concatenar',
        goodTitle: 'Consulta parametrizada',
        bad: `const sql = "SELECT * FROM users WHERE usuario = '" + u +
            "' AND password = '" + p + "'";
db.exec(sql);`,
        good: `const st = db.prepare(
  'SELECT * FROM users WHERE usuario = ? AND password = ?');
st.bind([u, p]);   // los ? nunca se interpretan como SQL
// (y la contraseña debería compararse con un hash, día 3)`,
      },
    },
    { p: 'Compruébalo tú: esta es la misma base de datos con la consulta parametrizada. Prueba tus payloads.' },
  ],
  Outro: FixedLogin,
  more: [
    { label: 'OWASP · SQL Injection Prevention Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html' },
    { label: 'PortSwigger Academy · SQL injection', url: 'https://portswigger.net/web-security/sql-injection', note: 'Laboratorios gratis, de lo básico a blind SQLi.' },
    { label: 'xkcd 327: Exploits of a Mom', url: 'https://xkcd.com/327/', note: "El famoso Robert'); DROP TABLE Students;--" },
    { label: 'OWASP Top 10 · A03 Injection', url: 'https://owasp.org/Top10/A03_2021-Injection/' },
  ],
  extras: [
    { id: 'error', label: 'Rompiste la consulta y leíste el error de SQLite' },
    { id: 'union', label: 'UNION SELECT: sacaste la clave de la tabla secretos' },
    { id: 'drop', label: 'Little Bobby Tables: borraste la tabla users' },
  ],
};

export default day;
