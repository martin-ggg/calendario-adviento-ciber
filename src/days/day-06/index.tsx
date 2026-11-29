import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, InsertBar, Panel } from '../kit/ui';
import { aesBlockDecrypt, aesBlockEncrypt, aesCbcEncrypt, aesEcbEncrypt, aesKey, b64ToBytes, bytesToB64, fromHex, gcmKeyFromPassword, randomBytes, te, td, toHex } from '../../lib/crypt';

const FLAG = 'FLAG{3cb_c0rt4_y_p3g4}';

/* ---------------- 1. Cifrado con clave compartida (AES-GCM real) ---------------- */
function SharedKey({ onExtra }: { onExtra: (id: string) => void }) {
  const [pass, setPass] = useState('turrón-de-jijona');
  const [msg, setMsg] = useState('Nos vemos en la clínica a las 17:30');
  const [ct, setCt] = useState('');
  const [pass2, setPass2] = useState('');
  const [out, setOut] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  async function encrypt() {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const key = await gcmKeyFromPassword(pass, salt);
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, te.encode(msg)));
    const all = new Uint8Array(salt.length + iv.length + c.length);
    all.set(salt);
    all.set(iv, 16);
    all.set(c, 28);
    setCt(bytesToB64(all));
    setOut(null);
  }
  async function decrypt() {
    try {
      const all = b64ToBytes(ct.trim());
      const key = await gcmKeyFromPassword(pass2, all.slice(0, 16));
      const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(16, 28) as BufferSource }, key, all.slice(28) as BufferSource);
      setOut({ kind: 'ok', text: `Descifrado: "${td.decode(p)}"` });
    } catch {
      onExtra('wrongkey');
      setOut({ kind: 'bad', text: 'Error de autenticación: la clave no es la correcta (o alguien ha tocado el mensaje). AES-GCM lo detecta.' });
    }
  }
  return (
    <Panel title="Laboratorio 1 · cifrar con una clave compartida (AES-256-GCM real)">
      <div className="grid2">
        <div>
          <label className="field"><span>Clave compartida (Ana)</span><input className="input" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
          <label className="field"><span>Mensaje</span><input className="input" value={msg} onChange={(e) => setMsg(e.target.value)} /></label>
          <button className="btn" type="button" onClick={encrypt}>Cifrar</button>
          {ct && <p className="small muted break" style={{ marginBottom: 0 }}>Cifrado (sal + IV + texto cifrado + etiqueta, en Base64): <code className="ic">{ct}</code></p>}
        </div>
        <div>
          <label className="field"><span>Clave que prueba Bruno al descifrar</span><input className="input" value={pass2} onChange={(e) => setPass2(e.target.value)} placeholder="escribe la clave…" /></label>
          <button className="btn btn--ghost" type="button" onClick={decrypt} disabled={!ct}>Descifrar</button>
          {out && <Feedback kind={out.kind}>{out.text}</Feedback>}
          <p className="small muted">Pulsa "Cifrar" dos veces: el resultado cambia porque el IV es aleatorio, aunque el mensaje y la clave sean iguales.</p>
        </div>
      </div>
    </Panel>
  );
}

/* ---------------- 2. El pingüino de ECB ---------------- */
const W = 192;
const H = 96;
function drawSource(): Uint8Array {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#000';
  // Candado: arco + cuerpo + "AES"
  g.lineWidth = 12;
  g.strokeStyle = '#000';
  g.beginPath();
  g.arc(48, 40, 22, Math.PI, 0);
  g.stroke();
  g.fillRect(16, 40, 64, 48);
  g.font = 'bold 44px sans-serif';
  g.fillText('AES', 92, 72);
  const px = g.getImageData(0, 0, W, H).data;
  const out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = px[i * 4] > 127 ? 0xee : 0x11;
  return out;
}

function Penguin({ onExtra }: { onExtra: (id: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'plano' | 'ECB' | 'CBC'>('plano');
  const [busy, setBusy] = useState(false);
  const extraRef = useRef(onExtra);
  extraRef.current = onExtra;

  useEffect(() => {
    let alive = true;
    (async () => {
      const src = drawSource();
      let bytes = src;
      if (mode !== 'plano') {
        setBusy(true);
        const key = await aesKey(randomBytes(16));
        bytes = mode === 'ECB' ? await aesEcbEncrypt(key, src) : await aesCbcEncrypt(key, src, randomBytes(16));
        extraRef.current('penguin');
      }
      if (!alive || !ref.current) return;
      const g = ref.current.getContext('2d')!;
      const img = g.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        const v = bytes[i];
        // Paleta: el byte decide el color (los bloques iguales salen iguales)
        img.data[i * 4] = mode === 'plano' ? v : (v * 7) & 255;
        img.data[i * 4 + 1] = mode === 'plano' ? v : (v * 13) & 255;
        img.data[i * 4 + 2] = mode === 'plano' ? v : (v * 29) & 255;
        img.data[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      setBusy(false);
    })();
    return () => {
      alive = false;
    };
  }, [mode]);

  return (
    <Panel title="Laboratorio 2 · cifra una imagen con AES (real, byte a byte)">
      <div className="segmented" role="group" aria-label="Modo" style={{ marginBottom: 10 }}>
        {(['plano', 'ECB', 'CBC'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m === 'plano' ? 'Sin cifrar' : `AES-${m}`}
          </button>
        ))}
      </div>
      <canvas ref={ref} width={W} height={H} style={{ width: '100%', maxWidth: 480, imageRendering: 'pixelated', borderRadius: 10, display: 'block', opacity: busy ? 0.5 : 1 }} aria-label={`Imagen en modo ${mode}`} />
      <p className="small muted" style={{ marginBottom: 0 }}>
        Cada píxel es un byte; cada 16 píxeles seguidos forman un bloque de AES. {mode === 'ECB' && 'En ECB, bloques iguales dan cifrados iguales: la forma se sigue viendo.'}
        {mode === 'CBC' && 'En CBC cada bloque se mezcla con el anterior: ruido sin forma.'}
      </p>
    </Panel>
  );
}

/* ---------------- 3. Misión: fabricar un token de admin pegando bloques ---------------- */
const B = 16;
const PREFIX = 'nombre=';
const SUFFIX = '&rol=paciente';
const COLORS = ['#b3261e', '#1f4d3a', '#8a6d1f', '#6d4c41', '#6b4fa0', '#2b6cb0', '#a0522d', '#00897b', '#ad1457', '#455a64'];

/** Lo que hace el servidor con el nombre: quita tildes, caracteres raros y los peligrosos & y =. */
function sanitize(name: string): { clean: string; stripped: boolean } {
  const ascii = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '');
  const clean = ascii.replace(/[&=]/g, '').slice(0, 40);
  return { clean, stripped: /[&=]/.test(ascii) };
}

/** Texto que se cifra, rellenado con espacios hasta múltiplo de 16. */
function plainFor(name: string): string {
  const t = PREFIX + name + SUFFIX;
  return t + ' '.repeat((B - (t.length % B)) % B);
}
const chunks = (t: string) => Array.from({ length: t.length / B }, (_, i) => t.slice(i * B, i * B + B));
const show = (t: string) => t.replace(/ /g, '·');

interface Token { id: number; name: string; blocks: string[]; plain: string[] }
interface Piece { token: number; idx: number; hex: string }

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const keyRef = useRef<CryptoKey | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [tokens, setTokens] = useState<Token[]>([]);
  const [built, setBuilt] = useState<Piece[]>([]);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [session, setSession] = useState<{ text: string; fields: [string, string][] } | null>(null);

  useEffect(() => {
    aesKey(randomBytes(16)).then((k) => (keyRef.current = k));
  }, []);

  const clean = sanitize(name).clean;
  const preview = chunks(plainFor(clean));

  // Mismo bloque cifrado → mismo color (ECB es determinista).
  const color = new Map<string, string>();
  tokens.forEach((t) =>
    t.blocks.forEach((h) => {
      if (!color.has(h)) color.set(h, COLORS[color.size % COLORS.length]);
    }),
  );

  async function register(e: FormEvent) {
    e.preventDefault();
    const key = keyRef.current;
    if (!key || !name) return;
    const { clean: c, stripped } = sanitize(name);
    const plain = chunks(plainFor(c));
    const blocks = await Promise.all(plain.map(async (p) => toHex(await aesBlockEncrypt(key, te.encode(p)))));
    setTokens((ts) => [...ts, { id: ts.length + 1, name: c, blocks, plain }]);
    if (stripped) {
      onFail();
      onExtra('naive');
      setFb({ kind: 'bad', text: 'El servidor ha **eliminado los caracteres & y =** de tu nombre. No puedes escribir "&rol=admin" sin más: tendrás que fabricarlo con bloques cifrados.' });
    } else setFb(null);
  }

  async function send() {
    const key = keyRef.current;
    if (!key || !built.length) return;
    const parts = await Promise.all(built.map((p) => aesBlockDecrypt(key, fromHex(p.hex))));
    const text = parts.map((b) => td.decode(b)).join('');
    const fields = text
      .trimEnd()
      .split('&')
      .map((kv) => {
        const i = kv.indexOf('=');
        return (i < 0 ? [kv.trim(), ''] : [kv.slice(0, i).trim(), kv.slice(i + 1).trim()]) as [string, string];
      });
    setSession({ text, fields });
    const rol = fields.find(([k]) => k === 'rol')?.[1];
    if (rol === 'admin') {
      setFb({ kind: 'ok', text: '¡Sesión de **administrador**! No has descifrado nada: has pegado bloques que cifró la propia clínica y el servidor se los ha tragado.' });
      onFlag(FLAG);
    } else {
      onFail();
      setFb({ kind: 'bad', text: rol ? `El servidor te reconoce con rol **${rol}**. Necesitas que ponga **admin**.` : 'El servidor no encuentra ningún campo **rol** en el token.' });
    }
  }

  return (
    <>
      <SharedKey onExtra={onExtra} />
      <Penguin onExtra={onExtra} />
      <Panel title="Misión · el token de sesión de la clínica">
        <p className="muted" style={{ marginTop: 0 }}>
          Al registrarte, la web de la clínica te da un <strong>token de sesión</strong>: el texto <code className="ic">nombre=TU_NOMBRE&amp;rol=paciente</code> cifrado
          con AES en modo <strong>ECB</strong>, en bloques de 16 caracteres (el último se rellena con espacios). Cuando vuelves, lo descifra y se fía del{' '}
          <code className="ic">rol</code>. No conoces la clave, pero puedes registrarte tantas veces como quieras y <strong>devolver los bloques que quieras, en el orden que quieras</strong>.
        </p>

        <form onSubmit={register}>
          <label className="field">
            <span>1 · Regístrate con un nombre</span>
            <input ref={nameRef} className="input mono" value={name} onChange={(e) => setName(e.target.value)} placeholder="por ejemplo: Ana" autoCapitalize="off" spellCheck={false} maxLength={40} />
          </label>
          <div className="row2" style={{ alignItems: 'center' }}>
            <InsertBar inputRef={nameRef} value={name} onChange={setName} chars={[' ', '&', '=']} />
            <button className="btn" type="submit" disabled={!name}>Registrarme</button>
          </div>
          <p className="small muted" style={{ margin: '10px 0 4px' }}>
            Lo que cifrará el servidor, en bloques de 16 (· = espacio). Tu nombre ocupa {clean.length} caracteres:
          </p>
          <div className="ecb-blocks" aria-label="Vista previa de los bloques en claro">
            {preview.map((p, i) => (
              <code key={i} className="ecb-plain">{show(p)}</code>
            ))}
          </div>
        </form>

        {tokens.length > 0 && (
          <>
            <h4 className="ecb-h">2 · Tus tokens cifrados <span className="small muted">(toca un bloque para añadirlo al token montado)</span></h4>
            <div className="ecb-tokens">
              {tokens.map((t) => (
                <div key={t.id}>
                  <span className="small mono muted">#{t.id} · "{show(t.name)}"</span>
                  <div className="ecb-blocks">
                    {t.blocks.map((h, i) => (
                      <button key={i} type="button" className="ecb-block" style={{ background: color.get(h) }}
                        onClick={() => setBuilt((b) => [...b, { token: t.id, idx: i, hex: h }])}
                        aria-label={`Añadir el bloque ${i + 1} del token ${t.id}`} title={h}>
                        <span className="mono">{h.slice(0, 8)}…</span>
                        <small className="mono">{show(t.plain[i])}</small>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <h4 className="ecb-h">3 · Token montado <span className="small muted">(toca un bloque para quitarlo)</span></h4>
            <div className="ecb-blocks ecb-built">
              {built.length === 0 && <span className="small muted">Vacío. Añade bloques de tus tokens.</span>}
              {built.map((p, i) => (
                <button key={i} type="button" className="ecb-block" style={{ background: color.get(p.hex) }}
                  onClick={() => setBuilt((b) => b.filter((_, j) => j !== i))} aria-label={`Quitar el bloque ${i + 1} del token montado`}>
                  <span className="mono">{p.hex.slice(0, 8)}…</span>
                  <small>#{p.token} · bloque {p.idx + 1} ✕</small>
                </button>
              ))}
            </div>
            <div className="row2" style={{ marginTop: 10 }}>
              <button className="btn btn--accent" type="button" onClick={send} disabled={!built.length}>Enviar token a la clínica</button>
              <button className="btn btn--ghost" type="button" onClick={() => setBuilt([])} disabled={!built.length}>Vaciar</button>
            </div>
          </>
        )}

        {session && (
          <pre className="mono small" style={{ marginTop: 12, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {`El servidor descifra: "${show(session.text)}"\n`}
            {session.fields.map(([k, v]) => `  ${k || '(vacío)'} → ${v || '(vacío)'}`).join('\n')}
          </pre>
        )}
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: 'Fabrica un token de administrador recortando y pegando bloques cifrados con AES-ECB… sin conocer la clave.',
  intro: [
    {
      title: 'Cifrado simétrico',
      blocks: [
        { p: 'Cifrar es transformar un mensaje para que solo pueda leerlo quien tenga la **clave**. En el cifrado **simétrico**, la misma clave cifra y descifra: Ana y Bruno tienen que compartirla antes.' },
        { p: '**AES** es el estándar mundial desde 2001: lo usan HTTPS, el WhatsApp, el BitLocker de Windows o tu wifi WPA2/WPA3. Con una clave de 128 o 256 bits, romperlo por fuerza bruta es inviable.' },
        { term: 'AES', def: 'Advanced Encryption Standard. Cifra en bloques de 16 bytes.' },
      ],
    },
    {
      title: 'El modo de operación importa',
      blocks: [
        { p: 'AES solo sabe cifrar **un bloque de 16 bytes**. Para mensajes más largos hace falta un **modo de operación**:' },
        { list: ['**ECB**: cada bloque se cifra por separado, siempre igual. Mismo bloque de entrada → mismo bloque cifrado.', '**CBC**: cada bloque se mezcla con el cifrado anterior y se empieza con un IV aleatorio.', '**GCM**: como un contador + una etiqueta que detecta si alguien ha manipulado el mensaje. Es el recomendado hoy.'] },
        { term: 'IV', def: 'vector de inicialización: valor aleatorio, no secreto, que hace que cifrar dos veces lo mismo dé resultados distintos.' },
      ],
    },
    {
      title: 'Cifrar no es esconder patrones',
      blocks: [
        { p: 'En 2013 se filtraron 150 millones de contraseñas de **Adobe**. Estaban cifradas (no con hash) con 3DES en modo ECB, y con pistas en claro. Nadie rompió el cifrado: bastó con ver qué cifrados se repetían y leer las pistas.' },
        { quiz: { q: 'En ECB, si dos usuarios tienen la misma contraseña…', options: ['Sus cifrados son distintos por el IV', 'Sus cifrados son idénticos', 'No se puede saber'], answer: 1, explain: 'ECB no usa IV: misma entrada y misma clave dan siempre la misma salida.' } },
      ],
    },
    {
      title: 'Bloques sueltos = piezas de Lego',
      blocks: [
        { p: 'Hay algo peor que los patrones. En ECB cada bloque de 16 bytes se cifra y se descifra **por su cuenta**, sin saber nada de sus vecinos. Así que si tienes varios mensajes cifrados con la misma clave, puedes **recortar bloques de uno, pegarlos en otro** y el receptor los descifrará sin quejarse.' },
        { p: 'No hace falta conocer la clave: basta con conseguir que el sistema te cifre a ti los trozos que necesitas.' },
        { term: 'Token de sesión', def: 'dato que la web te da al entrar y que le devuelves en cada visita para que sepa quién eres (por ejemplo, en una cookie).' },
        { quiz: { q: 'Descifras en ECB los bloques [A][B][C] en el orden [C][A]. ¿Qué obtienes?', options: ['Un error', 'Basura aleatoria', 'El texto de C seguido del texto de A'], answer: 2, explain: 'Cada bloque se descifra por separado: el orden lo decides tú.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Escribir "&rol=admin" en el nombre no sirve: el servidor quita & y =. Pero "&rol=" ya aparece en tu propio token… solo tienes que conseguir que quede al final de un bloque y que "admin" aparezca en otro bloque distinto.',
    'Primera pieza: "nombre=" ocupa 7 caracteres y "&rol=" otros 5. ¿Cuántas letras de nombre hacen que el primer bloque termine justo en "&rol="? Mira la vista previa.',
    'Segunda pieza: un bloque que sea solo "admin" y espacios. Llena el primer bloque con 9 letras cualesquiera, luego escribe admin y añade espacios (botón ␣) hasta que en la vista previa el segundo bloque sea admin···········.',
    'Monta el token: el bloque que termina en "&rol=" (del primer registro) + el bloque admin··· (del segundo). El servidor recorta los espacios del final.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'AES no se rompió: nunca supiste la clave. El fallo fue el **modo ECB**. Como cada bloque se cifra por separado y siempre igual, la clínica te cifró sin saberlo las dos piezas que necesitabas: un bloque terminado en `nombre=…&rol=` y un bloque `admin···`. Al juntarlas, el servidor descifró `nombre=…&rol=admin` y se lo creyó.' },
    { p: 'Este ataque se llama **cut-and-paste** (cortar y pegar) y aparece en los retos clásicos de CryptoPals. La imagen del candado enseña la otra cara del mismo problema: en ECB la forma sobrevive al cifrado.' },
    { p: 'Y había un segundo error de diseño: **cifrar no es lo mismo que proteger contra cambios**. Con AES-GCM (laboratorio 1) cualquier bloque cambiado, quitado o reordenado hace fallar la etiqueta de autenticación y el token se rechaza.' },
    {
      compare: {
        lang: 'js',
        badTitle: 'AES-ECB (sin IV, sin integridad)',
        goodTitle: 'AES-GCM (IV aleatorio + autenticación)',
        bad: `const c = crypto.createCipheriv('aes-128-ecb', key, null);
const ct = c.update(datos) + c.final();
// Bloques iguales → cifrados iguales
// Nadie detecta si el cifrado se ha manipulado`,
        good: `const iv = crypto.randomBytes(12);       // nuevo en CADA mensaje
const c = crypto.createCipheriv('aes-256-gcm', key, iv);
const ct = Buffer.concat([c.update(datos), c.final()]);
const tag = c.getAuthTag();                // detecta manipulaciones
guardar({ iv, ct, tag });`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Usa librerías de alto nivel (libsodium, la Web Crypto API con AES-GCM) en lugar de elegir modos a mano.', 'Usa cifrado **autenticado** (GCM) o firma los tokens (HMAC, JWT bien configurado: día 12) para detectar manipulaciones.', 'Nunca reutilices un IV con la misma clave en GCM.', 'Mejor aún: guarda el rol en el servidor y da al usuario solo un identificador de sesión aleatorio (día 8).'] },
  ],
  more: [
    { label: 'El pingüino de ECB (Wikipedia)', url: 'https://es.wikipedia.org/wiki/Modos_de_operaci%C3%B3n_de_una_unidad_de_cifrado_por_bloques', note: 'Modos de operación explicados con la imagen original.' },
    { label: 'La filtración de Adobe, explicada', url: 'https://nakedsecurity.sophos.com/2013/11/04/anatomy-of-a-password-disaster-adobes-giant-sized-cryptographic-blunder/', note: 'Sophos: anatomía de un desastre criptográfico.' },
    { label: 'Crypto 101 / CryptoPals', url: 'https://cryptopals.com/', note: 'Retos de criptografía práctica (el set 1 incluye detectar ECB).' },
    { label: 'OWASP Cryptographic Storage Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html' },
  ],
  extras: [
    { id: 'penguin', label: 'Viste el candado cifrado en ECB y en CBC' },
    { id: 'wrongkey', label: 'Comprobaste que GCM detecta una clave incorrecta' },
    { id: 'naive', label: 'Intentaste colar "&rol=admin" a lo directo (y el servidor lo filtró)' },
  ],
};

export default day;
