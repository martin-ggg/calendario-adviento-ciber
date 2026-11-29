/**
 * Estimador de fortaleza de contraseñas inspirado en zxcvbn (Dropbox), simplificado.
 * Calcula dos cosas y se queda con la MENOR:
 *  1. Fuerza bruta pura: L · log2(N), con N = tamaño del alfabeto usado.
 *  2. Ataque inteligente: trocea la contraseña en patrones que un atacante prueba
 *     primero (palabras de diccionario, l33t, años, secuencias, repeticiones…)
 *     y suma los bits de cada trozo. Se busca la partición más barata (programación dinámica).
 */

export const COMMON = [
  '123456', 'password', '123456789', '12345678', '12345', 'qwerty', 'abc123', '111111', '1234567', 'password1',
  'iloveyou', 'admin', 'welcome', 'monkey', 'dragon', 'letmein', 'football', 'princess', 'sunshine', 'master',
  'contraseña', 'contrasena', '123123', 'qwerty123', 'superman', 'batman', 'starwars', 'pokemon', 'barcelona', 'realmadrid',
  'teamo', 'tequiero', 'hola123', 'casa123', 'madrid', 'sevilla', 'valencia', 'navidad', 'feliznavidad', 'asdfgh',
];

export const WORDS = [
  // español
  'caballo', 'bateria', 'grapa', 'correcto', 'perro', 'gato', 'casa', 'amor', 'sol', 'luna', 'mar', 'cielo', 'verano',
  'invierno', 'otoño', 'primavera', 'futbol', 'clinica', 'dental', 'diente', 'muela', 'hola', 'adios', 'mama', 'papa',
  'familia', 'amigo', 'amiga', 'princesa', 'principe', 'dragon', 'tigre', 'leon', 'lobo', 'oso', 'pato', 'raton', 'conejo',
  'rojo', 'azul', 'verde', 'negro', 'blanco', 'amarillo', 'naranja', 'manzana', 'pera', 'fresa', 'platano', 'limon',
  'pizza', 'cafe', 'leche', 'pan', 'queso', 'jamon', 'tortilla', 'paella', 'playa', 'monte', 'rio', 'lago', 'bosque',
  'arbol', 'flor', 'rosa', 'nieve', 'lluvia', 'viento', 'fuego', 'agua', 'tierra', 'estrella', 'navidad', 'regalo',
  'reno', 'nieve', 'turron', 'belen', 'madrid', 'sevilla', 'bilbao', 'espana', 'españa', 'barca', 'real', 'equipo',
  'clave', 'secreto', 'secreta', 'segura', 'seguro', 'acceso', 'usuario', 'admin', 'hacker', 'internet', 'ordenador',
  'teclado', 'raton', 'pantalla', 'juego', 'musica', 'guitarra', 'piano', 'libro', 'escuela', 'universidad', 'examen',
  'verde', 'morado', 'gris', 'feliz', 'triste', 'grande', 'pequeño', 'nuevo', 'viejo', 'bonito', 'rapido', 'lento',
  'tren', 'coche', 'moto', 'avion', 'barco', 'calle', 'ciudad', 'pueblo', 'puerta', 'ventana', 'mesa', 'silla',
  'cama', 'cocina', 'jardin', 'ciber', 'adviento', 'calendario', 'cuchara', 'tenedor', 'cuchillo', 'zapato', 'camisa',
  // inglés
  'password', 'correct', 'horse', 'battery', 'staple', 'love', 'dragon', 'monkey', 'master', 'shadow', 'sunshine',
  'princess', 'football', 'baseball', 'welcome', 'summer', 'winter', 'flower', 'secret', 'letmein', 'hello', 'world',
  'admin', 'login', 'super', 'star', 'wars', 'magic', 'tiger', 'lion', 'happy', 'friend', 'family', 'money', 'computer',
  'apple', 'orange', 'banana', 'cookie', 'chocolate', 'pepper', 'silver', 'golden', 'black', 'white', 'blue', 'green',
  'red', 'purple', 'christmas', 'snow', 'santa', 'house', 'home', 'cat', 'dog', 'king', 'queen', 'angel', 'devil',
];

const LEET: Record<string, string> = { '@': 'a', '4': 'a', '3': 'e', '1': 'i', '!': 'i', '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't' };
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'abcdefghijklmnopqrstuvwxyz', '0123456789', '1234567890'];

const COMMON_SET = new Map(COMMON.map((w, i) => [w, i + 1]));
const WORD_SET = new Set(WORDS);

/** Bits por palabra si el atacante usa una lista de ~10 000 palabras comunes. */
export const WORD_BITS = Math.log2(10_000);

export type SegKind = 'comun' | 'palabra' | 'l33t' | 'año' | 'secuencia' | 'repetición' | 'carácter';
export interface Segment {
  text: string;
  kind: SegKind;
  bits: number;
}

export function charsetSize(pw: string): number {
  let n = 0;
  if (/[a-zñ]/.test(pw)) n += 26;
  if (/[A-ZÑ]/.test(pw)) n += 26;
  if (/[0-9]/.test(pw)) n += 10;
  if (/[^a-zA-Z0-9ñÑ]/.test(pw)) n += 33;
  return n;
}

function charBits(c: string): number {
  if (/[a-zñ]/.test(c) || /[A-ZÑ]/.test(c)) return Math.log2(26);
  if (/[0-9]/.test(c)) return Math.log2(10);
  return Math.log2(33);
}

function unleet(s: string): string {
  return s
    .toLowerCase()
    .split('')
    .map((c) => LEET[c] ?? c)
    .join('');
}

/** Todos los patrones que empiezan en la posición i. */
function matchesAt(pw: string, i: number): Segment[] {
  const out: Segment[] = [];
  const lower = pw.toLowerCase();
  for (let j = pw.length; j > i + 2; j--) {
    const sub = pw.slice(i, j);
    const sl = lower.slice(i, j);
    const caps = sub !== sl ? (sub[0] !== sl[0] && sub.slice(1) === sl.slice(1) ? 1 : 2) : 0;
    const rank = COMMON_SET.get(sl);
    if (rank) out.push({ text: sub, kind: 'comun', bits: Math.log2(rank + 1) + caps });
    if (WORD_SET.has(sl)) out.push({ text: sub, kind: 'palabra', bits: WORD_BITS + caps });
    const ul = unleet(sub);
    if (ul !== sl && (WORD_SET.has(ul) || COMMON_SET.has(ul))) {
      const subs = sub.split('').filter((c) => LEET[c]).length;
      out.push({ text: sub, kind: 'l33t', bits: WORD_BITS + subs + caps });
    }
    if (/^(19|20)\d\d$/.test(sub) && +sub >= 1900 && +sub <= 2039) out.push({ text: sub, kind: 'año', bits: Math.log2(140) });
    if (/^(.)\1+$/.test(sl)) out.push({ text: sub, kind: 'repetición', bits: charBits(sub[0]) + Math.log2(sub.length) });
    if (ROWS.some((r) => r.includes(sl) || r.split('').reverse().join('').includes(sl)))
      out.push({ text: sub, kind: 'secuencia', bits: Math.log2(ROWS.length * 26 * 2) + Math.log2(sub.length) });
  }
  out.push({ text: pw[i], kind: 'carácter', bits: charBits(pw[i]) });
  return out;
}

export interface Analysis {
  length: number;
  charset: number;
  bruteBits: number;
  patternBits: number;
  bits: number;
  segments: Segment[];
  smart: boolean;
}

export function analyze(pw: string): Analysis {
  const L = pw.length;
  const charset = charsetSize(pw);
  const bruteBits = L ? L * Math.log2(charset) : 0;
  // dp[i] = coste mínimo en bits para cubrir pw[0..i)
  const dp: number[] = new Array(L + 1).fill(Infinity);
  const from: (Segment | null)[] = new Array(L + 1).fill(null);
  dp[0] = 0;
  for (let i = 0; i < L; i++) {
    if (dp[i] === Infinity) continue;
    for (const m of matchesAt(pw, i)) {
      const j = i + m.text.length;
      const cost = dp[i] + m.bits;
      if (cost < dp[j]) {
        dp[j] = cost;
        from[j] = m;
      }
    }
  }
  const segments: Segment[] = [];
  for (let j = L; j > 0; ) {
    const s = from[j]!;
    segments.unshift(s);
    j -= s.text.length;
  }
  // Pequeño extra por tener que combinar varios trozos
  const patternBits = L ? dp[L] + Math.log2(Math.max(1, segments.length)) : 0;
  const bits = Math.min(bruteBits, patternBits);
  return { length: L, charset, bruteBits, patternBits, bits, segments, smart: patternBits < bruteBits - 0.5 };
}

/** Segundos medios para acertar (la mitad del espacio) a `rate` intentos por segundo. */
export function crackSeconds(bits: number, rate: number): number {
  return Math.pow(2, bits) / 2 / rate;
}

export function humanTime(s: number): string {
  if (s < 1) return 'al instante';
  const units: [number, string, string][] = [
    [60, 'segundo', 'segundos'],
    [60, 'minuto', 'minutos'],
    [24, 'hora', 'horas'],
    [365.25, 'día', 'días'],
    [1000, 'año', 'años'],
  ];
  let v = s;
  let i = 0;
  for (; i < units.length && v >= units[i][0]; i++) v /= units[i][0];
  if (i === units.length) {
    // v está en miles de años
    if (v >= 13_800_000) return 'más que la edad del universo';
    if (v >= 1000) return `${Math.round(v / 1000).toLocaleString('es-ES')} millones de años`;
    return `${Math.round(v).toLocaleString('es-ES')} mil años`;
  }
  const n = Math.round(v);
  return `${n.toLocaleString('es-ES')} ${n === 1 ? units[i][1] : units[i][2]}`;
}

export const RATES = [
  { id: 'online', label: 'Ataque online (web con límite de intentos)', rate: 100 / 3600, note: '~100 intentos por hora' },
  { id: 'bcrypt', label: 'Offline, hash lento (bcrypt)', rate: 1e4, note: '10 mil por segundo' },
  { id: 'fast', label: 'Offline, hash rápido (MD5/SHA) con GPU', rate: 1e10, note: '10 mil millones por segundo' },
];

/**
 * Convierte 2^bits en un número legible en español (escala larga: billón = 10^12).
 * Ej.: 20 bits → "1 millón", 52 bits → "4,5 mil billones".
 */
export function comboWords(bits: number): string {
  if (bits <= 0) return '1';
  const log10 = bits * Math.LOG10E * Math.LN2;
  if (log10 < 6) return Math.round(2 ** bits).toLocaleString('es-ES');
  const scales: [number, string, string][] = [
    [24, 'cuatrillón', 'cuatrillones'],
    [18, 'trillón', 'trillones'],
    [12, 'billón', 'billones'],
    [6, 'millón', 'millones'],
  ];
  if (log10 >= 27) return `10^${Math.floor(log10)}`;
  for (const [exp, one, many] of scales) {
    if (log10 >= exp) {
      let v = 10 ** (log10 - exp);
      let mil = '';
      if (v >= 1000) {
        v /= 1000;
        mil = 'mil ';
      }
      const n = v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
      return `${n.toLocaleString('es-ES')} ${mil}${n === 1 && !mil ? one : many}`;
    }
  }
  return Math.round(2 ** bits).toLocaleString('es-ES');
}
