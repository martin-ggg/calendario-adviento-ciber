/** Utilidades criptográficas reales (Web Crypto) y codificaciones. Sin dependencias. */

export const te = new TextEncoder();
export const td = new TextDecoder();

export function toHex(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function digestHex(algo: 'SHA-1' | 'SHA-256' | 'SHA-512', data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? te.encode(data) : data;
  return toHex(await crypto.subtle.digest(algo, bytes as BufferSource));
}

export const sha256 = (s: string) => digestHex('SHA-256', s);

export async function hmac(algo: 'SHA-1' | 'SHA-256', key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: algo }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}

/* ---------- Base64 / Base64url (con UTF-8) ---------- */
export function bytesToB64(b: Uint8Array): string {
  let s = '';
  b.forEach((x) => (s += String.fromCharCode(x)));
  return btoa(s);
}
export function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
export const b64encode = (s: string) => bytesToB64(te.encode(s));
/** Decodifica base64 a texto; lanza error si no es base64 válido. */
export const b64decode = (s: string) => td.decode(b64ToBytes(s.trim()));
export const b64url = (b: Uint8Array) => bytesToB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const b64urlText = (s: string) => b64url(te.encode(s));
export function b64urlDecode(s: string): string {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/');
  return td.decode(b64ToBytes(pad + '='.repeat((4 - (pad.length % 4)) % 4)));
}
export function b64urlToBytes(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/');
  return b64ToBytes(pad + '='.repeat((4 - (pad.length % 4)) % 4));
}

/* ---------- Base32 (RFC 4648), para secretos TOTP ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function base32Decode(input: string): Uint8Array {
  const s = input.toUpperCase().replace(/=+$/, '').replace(/\s/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of s) {
    const v = B32.indexOf(ch);
    if (v < 0) throw new Error(`Carácter no válido en Base32: ${ch}`);
    value = (value << 5) | v;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/* ---------- TOTP (RFC 6238) paso a paso ---------- */
export interface TotpSteps {
  counter: number;
  counterHex: string;
  hmacHex: string;
  offset: number;
  slice: string;
  binary: number;
  code: string;
}
export async function totp(secretB32: string, unixSeconds: number, period = 30, digits = 6): Promise<TotpSteps> {
  const key = base32Decode(secretB32);
  const counter = Math.floor(unixSeconds / period);
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 0xff;
    c = Math.floor(c / 256);
  }
  const h = await hmac('SHA-1', key, msg);
  const offset = h[h.length - 1] & 0x0f;
  const binary = ((h[offset] & 0x7f) << 24) | (h[offset + 1] << 16) | (h[offset + 2] << 8) | h[offset + 3];
  const code = String(binary % 10 ** digits).padStart(digits, '0');
  return {
    counter,
    counterHex: toHex(msg),
    hmacHex: toHex(h),
    offset,
    slice: toHex(h.slice(offset, offset + 4)),
    binary,
    code,
  };
}

/* ---------- AES real ---------- */
/** Clave AES-128 a partir de bytes (para demostraciones). */
export async function aesKey(raw: Uint8Array, usage: ('encrypt' | 'decrypt')[] = ['encrypt', 'decrypt']) {
  return crypto.subtle.importKey('raw', raw as BufferSource, { name: 'AES-CBC' }, false, usage);
}

/**
 * AES-ECB real con Web Crypto (que no ofrece ECB): cifrar UN bloque con CBC e IV = 0
 * da exactamente AES_K(bloque). Se hace bloque a bloque, con relleno PKCS#7.
 */
export async function aesEcbEncrypt(key: CryptoKey, data: Uint8Array): Promise<Uint8Array> {
  const pad = 16 - (data.length % 16);
  const padded = new Uint8Array(data.length + pad);
  padded.set(data);
  padded.fill(pad, data.length);
  const out = new Uint8Array(padded.length);
  const iv = new Uint8Array(16);
  for (let i = 0; i < padded.length; i += 16) {
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, key, padded.slice(i, i + 16)));
    out.set(ct.slice(0, 16), i); // el segundo bloque de la salida es el relleno de CBC: se descarta
  }
  return out;
}

/** AES_K(bloque) de un único bloque de 16 bytes, sin relleno. */
export async function aesBlockEncrypt(key: CryptoKey, block: Uint8Array): Promise<Uint8Array> {
  const ct = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key, block as BufferSource);
  return new Uint8Array(ct).slice(0, 16);
}

/**
 * AES_K⁻¹(bloque) con Web Crypto: se descifra C || AES_K(0x10… ⊕ C) en CBC con IV = 0.
 * El segundo bloque descifra a un relleno PKCS#7 válido y el primero da justo el bloque original.
 */
export async function aesBlockDecrypt(key: CryptoKey, block: Uint8Array): Promise<Uint8Array> {
  const padXor = block.map((b) => b ^ 0x10);
  const tail = await aesBlockEncrypt(key, padXor);
  const both = new Uint8Array(32);
  both.set(block);
  both.set(tail, 16);
  const p = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: new Uint8Array(16) }, key, both as BufferSource);
  return new Uint8Array(p);
}

export async function aesCbcEncrypt(key: CryptoKey, data: Uint8Array, iv: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv: iv as BufferSource }, key, data as BufferSource));
}

/** Clave AES-GCM derivada de una contraseña compartida (PBKDF2-SHA256). */
export async function gcmKeyFromPassword(password: string, salt: Uint8Array) {
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}
