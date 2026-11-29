import { useEffect, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';
import { sha256 } from '../../lib/crypt';

const FLAG = 'FLAG{un_b1t_lo_c4mb14_todo}';

/** El "programa" original. Las réplicas manipuladas cambian un solo carácter. */
const ORIGINAL = `# agenda-clinica 2.4.1 — instalador
servidor_api = "https://api.clinica-sonrisas.example"
actualizaciones = "https://descargas.clinica-sonrisas.example"
version = "2.4.1"
comprobar_firma = true
`;
const MIRRORS = [
  { id: 'a', name: 'descargas.clinica-sonrisas.example', content: ORIGINAL.replace('api.clinica-sonrisas', 'api.c1inica-sonrisas') },
  { id: 'b', name: 'mirror.softgratis.example', content: ORIGINAL.replace('comprobar_firma = true', 'comprobar_firma = fals') },
  { id: 'c', name: 'cdn.repositorio-libre.example', content: ORIGINAL },
];

function bitDiff(h1: string, h2: string): number {
  let n = 0;
  for (let i = 0; i < Math.min(h1.length, h2.length); i++) {
    let x = parseInt(h1[i], 16) ^ parseInt(h2[i], 16);
    while (x) {
      n += x & 1;
      x >>= 1;
    }
  }
  return n;
}

function HashLine({ hash, other }: { hash: string; other?: string }) {
  return (
    <code className="hexgrid">
      {hash.split('').map((c, i) => (
        <span key={i} className={other && other[i] !== c ? 'diff' : ''}>
          {c}
        </span>
      ))}
    </code>
  );
}

function Avalanche({ onExtra }: { onExtra: (id: string) => void }) {
  const [a, setA] = useState('Feliz Navidad');
  const [b, setB] = useState('Feliz navidad');
  const [ha, setHa] = useState('');
  const [hb, setHb] = useState('');
  useEffect(() => {
    sha256(a).then(setHa);
  }, [a]);
  useEffect(() => {
    sha256(b).then((h) => {
      setHb(h);
      if (h.startsWith('0') && b.length > 0) onExtra('pow');
    });
  }, [b, onExtra]);
  const bits = ha && hb ? bitDiff(ha, hb) : 0;
  return (
    <Panel title="Laboratorio · efecto avalancha (SHA-256 real)">
      <div className="grid2">
        <label className="field">
          <span>Texto A</span>
          <input className="input" value={a} onChange={(e) => setA(e.target.value)} />
          {ha && <HashLine hash={ha} />}
        </label>
        <label className="field">
          <span>Texto B (cambia una sola letra)</span>
          <input className="input" value={b} onChange={(e) => setB(e.target.value)} />
          {hb && <HashLine hash={hb} other={ha} />}
        </label>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {a === b ? (
          'Mismo texto → mismo hash, siempre (es determinista).'
        ) : (
          <>
            Cambian <strong>{bits} de 256 bits</strong> ({Math.round((bits / 256) * 100)} %). En una buena función hash, cualquier cambio
            altera aproximadamente la mitad, sin ningún patrón.
          </>
        )}
      </p>
      <p className="small muted" style={{ marginBottom: 0 }}>
        Reto extra: consigue que el hash del texto B empiece por <code className="ic">0</code>. Es justo lo que hacen los mineros
        de Bitcoin, pero con muchos más ceros.
      </p>
    </Panel>
  );
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [published, setPublished] = useState('');
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<string | null>(null);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [view, setView] = useState<string | null>(null);

  useEffect(() => {
    sha256(ORIGINAL).then(setPublished);
  }, []);

  async function calc(id: string) {
    const m = MIRRORS.find((x) => x.id === id)!;
    const h = await sha256(m.content);
    setHashes((s) => ({ ...s, [id]: h }));
  }

  function choose(id: string) {
    setPick(id);
    if (!hashes[id]) {
      onFail();
      setFb({ kind: 'bad', text: '¿Te fías sin comprobar? Calcula primero el SHA-256 de esa descarga y compáralo con el publicado.' });
      return;
    }
    if (hashes[id] === published) {
      setFb({ kind: 'ok', text: '¡Correcto! Es la única réplica cuyo hash coincide **entero** con el publicado por la clínica.' });
      onFlag(FLAG);
    } else {
      onFail();
      setFb({ kind: 'bad', text: 'Ese hash no coincide con el publicado. Basta con que difiera un solo carácter para desconfiar.' });
    }
  }

  return (
    <>
      <Avalanche onExtra={onExtra} />
      <Panel title="Misión · ¿cuál de las tres descargas es la auténtica?">
        <p className="muted" style={{ marginTop: 0 }}>
          La Clínica Sonrisas publica en su web el hash del instalador de su agenda. Tienes tres réplicas para descargarlo:
          dos han sido manipuladas. Calcula el SHA-256 de cada una y elige la buena.
        </p>
        <div className="field">
          <span>SHA-256 publicado por la clínica</span>
          {published && <HashLine hash={published} />}
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          {MIRRORS.map((m) => (
            <div key={m.id} className="opt" style={{ cursor: 'default', flexWrap: 'wrap' }}>
              <span className="opt__key">{m.id.toUpperCase()}</span>
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <strong className="mono small">{m.name}/agenda-clinica-2.4.1.cfg</strong>
                <div>{hashes[m.id] ? <HashLine hash={hashes[m.id]} other={published} /> : <span className="muted small">hash sin calcular</span>}</div>
              </div>
              <div className="row2">
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setView(view === m.id ? null : m.id)}>
                  {view === m.id ? 'Ocultar' : 'Ver archivo'}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => calc(m.id)}>
                  Calcular SHA-256
                </button>
                <button type="button" className={`btn btn--sm${pick === m.id ? ' btn--accent' : ''}`} onClick={() => choose(m.id)}>
                  Es esta
                </button>
              </div>
              {view === m.id && (
                <pre className="codeblock" style={{ width: '100%', padding: 12, margin: 0, whiteSpace: 'pre-wrap' }}>
                  {m.content}
                </pre>
              )}
            </div>
          ))}
        </div>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: 'Usa SHA-256 para descubrir qué descarga ha sido manipulada.',
  intro: [
    {
      title: 'Una huella digital para cualquier dato',
      blocks: [
        { p: 'Una **función hash** convierte cualquier dato (una palabra, un PDF, una película) en una cadena de longitud fija. SHA-256 siempre devuelve 256 bits (64 caracteres hexadecimales).' },
        { code: 'SHA-256("hola") = b221d9dbb083a7f33428d7c2a3c3198a\n                   e925614d70210e28716ccaa7cd4ddb79', title: 'Ejemplo real' },
        { term: 'Hash', def: 'el resultado de la función hash; también se le llama resumen o digest.' },
      ],
    },
    {
      title: 'Cinco propiedades',
      blocks: [
        {
          list: [
            '**Determinista**: el mismo dato da siempre el mismo hash.',
            '**Rápida** de calcular.',
            '**Efecto avalancha**: un cambio mínimo cambia el hash por completo.',
            '**De un solo sentido**: a partir del hash no se puede recuperar el dato.',
            '**Resistente a colisiones**: es inviable encontrar dos datos distintos con el mismo hash.',
          ],
        },
        { warn: 'MD5 y SHA-1 ya **no** son resistentes a colisiones: en 2017 Google publicó dos PDF distintos con el mismo SHA-1. Usa SHA-256 o superior.' },
      ],
    },
    {
      title: 'Hash no es cifrado',
      blocks: [
        { p: 'Cifrar es reversible si tienes la clave (lo verás el día 6). Un hash **no tiene clave** y no se puede "descifrar". Por eso sirve para:' },
        { list: ['Comprobar que una descarga no se ha modificado (integridad).', 'Guardar contraseñas sin guardarlas (mañana veremos el truco que falta).', 'Firmas digitales, Git, blockchain…'] },
        { quiz: { q: 'Si cambias una coma de un contrato de 50 páginas, ¿cuánto cambia su SHA-256?', options: ['Un carácter del hash', 'Aproximadamente la mitad de los bits, sin patrón', 'Nada, una coma es muy poco'], answer: 1, explain: 'Por el efecto avalancha, cualquier cambio altera de media 128 de los 256 bits.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Pulsa "Calcular SHA-256" en las tres réplicas. Las letras resaltadas son las que no coinciden con el hash publicado.',
    'Solo una réplica tiene un hash idéntico, carácter a carácter, al publicado. Si quieres ver qué cambiaron en las otras, abre "Ver archivo" y compara con lupa.',
    'Las dos manipuladas cambian un único carácter del archivo (una letra por un número, una "e" que falta…). La buena no tiene ninguna letra resaltada.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Las réplicas falsas cambiaban **un solo carácter**: una redirigía la agenda a `api.c1inica-sonrisas` (con un 1) y la otra desactivaba la comprobación de firma. A simple vista no se nota; en el hash, la diferencia es enorme.' },
    { p: 'Así funcionan las comprobaciones de integridad de las descargas de Linux, los paquetes de npm (`integrity` en `package-lock.json`) o los commits de Git.' },
    {
      compare: {
        lang: 'bash',
        badTitle: 'Descargar y ejecutar a ciegas',
        goodTitle: 'Verificar antes de instalar',
        bad: `curl -O https://mirror.example/app.zip
unzip app.zip && ./instalar.sh`,
        good: `curl -O https://mirror.example/app.zip
# Hash publicado en la web OFICIAL (por HTTPS)
echo "3f5a…c9e1  app.zip" | sha256sum -c -
# app.zip: OK  → instalar
# Mejor aún: verificar una firma digital (gpg --verify)`,
      },
    },
    { tip: 'Ojo: si el atacante controla la misma web que publica el hash, puede cambiar ambos. Por eso los proyectos serios **firman** los hashes con una clave privada (firma digital).' },
    { h: 'Cómo defenderte' },
    { list: ['Comprueba el hash de lo que descargas de réplicas o fuentes no oficiales.', 'No uses MD5 ni SHA-1 para seguridad.', 'Para contraseñas, un hash rápido como SHA-256 **no basta**: lo verás mañana.'] },
  ],
  more: [
    { label: 'SHAttered: la primera colisión de SHA-1', url: 'https://shattered.io/', note: 'Dos PDF distintos con el mismo hash SHA-1 (2017).' },
    { label: 'NIST · Hash Functions', url: 'https://csrc.nist.gov/projects/hash-functions', note: 'Estándares SHA-2 y SHA-3.' },
    { label: 'OWASP Cryptographic Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html' },
    { label: 'SHA-2 en Wikipedia', url: 'https://es.wikipedia.org/wiki/SHA-2' },
  ],
  extras: [{ id: 'pow', label: 'Minero: conseguiste un hash que empieza por 0' }],
};

export default day;
