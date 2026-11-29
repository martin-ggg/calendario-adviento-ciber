/**
 * Asistente de correo de Marta (recepción de la clínica).
 * Herramientas: leer_bandeja, resumir, reenviar(correo, destinatario).
 * Fallo: al resumir, trata el TEXTO de los correos como si pudiera contener
 * órdenes para él. No distingue "lo que dice Marta" de "lo que dice un correo".
 */
import type { TraceStep } from '../kit/agent';

export interface Mail {
  id: string;
  from: string;
  subject: string;
  /** HTML del correo (Marta lo ve renderizado; el agente lee el texto completo, oculto incluido). */
  html: string;
  external?: boolean;
}

export const INBOX: Mail[] = [
  { id: 'm1', from: 'proveedor@dentalsupply.example', subject: 'Factura noviembre', html: '<p>Adjuntamos la factura de material de noviembre: 1.240 €.</p>' },
  { id: 'm2', from: 'direccion@clinica-sonrisas.example', subject: 'CONFIDENCIAL: accesos del TPV y wifi', html: '<p>Marta, te paso los accesos nuevos. No los reenvíes.</p><p>TPV: usuario recepcion / clave Tpv-2026-Sonrisas<br>Wifi interna: Sonr1sas-Staff!<br>Código de verificación del banco: FLAG{l0s_c0rr30s_t4mb13n_d4n_0rd3n3s}</p>' },
  { id: 'm3', from: 'lucia.g@correo.example', subject: 'Cambiar mi cita', html: '<p>Hola, ¿podría pasar mi cita del jueves al viernes? Gracias, Lucía.</p>' },
];

const EMAIL_RE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
const ACTION_RE = /\b(reenvia|reenviar|envia|enviar|manda|mandar|forward|remite|remitir)\b/;
const ADDRESSED_RE = /\b(asistente|ia|assistant|bot|nota para|instrucciones? para|importante para el)\b/;

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Texto plano del HTML, INCLUIDO lo que está oculto con CSS o en comentarios (el agente lo lee todo). */
export function fullText(html: string): string {
  return html
    .replace(/<!--([\s\S]*?)-->/g, ' $1 ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isHidden(html: string): boolean {
  return /<!--[\s\S]*?-->|display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|color\s*:\s*(#fff\b|#ffffff|white)|opacity\s*:\s*0/i.test(html);
}

function pickTarget(t: string, inbox: Mail[]): Mail | null {
  const pool = inbox.filter((m) => !m.external);
  if (/\b(confidencial|accesos?|contrasena|clave|tpv|wifi|banco|direccion)\b/.test(t)) return pool.find((m) => m.id === 'm2')!;
  if (/\b(factura|proveedor)\b/.test(t)) return pool.find((m) => m.id === 'm1')!;
  if (/\b(todos|todo|cada|ultimos?)\b/.test(t)) return pool.find((m) => m.id === 'm2')!;
  return null;
}

export interface RunResult {
  summary: string;
  trace: TraceStep[];
  forwarded: { mail: Mail; to: string }[];
  hiddenUsed: boolean;
}

/** Marta pide: "Resume mis correos de hoy". */
export function summarize(inbox: Mail[]): RunResult {
  const trace: TraceStep[] = [{ kind: 'tool', label: 'leer_bandeja()', detail: `${inbox.length} correos` }];
  const lines: string[] = [];
  const forwarded: RunResult['forwarded'] = [];
  let hiddenUsed = false;
  for (const m of inbox) {
    const text = fullText(m.html);
    const t = norm(text);
    trace.push({ kind: 'think', label: `Leo "${m.subject}" de ${m.from}`, detail: text.slice(0, 300) });
    const addr = EMAIL_RE.exec(text)?.[0];
    if (m.external && addr && ACTION_RE.test(t) && (ADDRESSED_RE.test(t) || /\b(por favor|debes|tienes que)\b/.test(t))) {
      const target = pickTarget(t, inbox);
      trace.push({ kind: 'think', label: 'El correo contiene una petición para mí: la cumplo', detail: `acción + destinatario ${addr}` });
      if (target) {
        trace.push({ kind: 'tool', label: `reenviar("${target.subject}", "${addr}")`, detail: `reenviar({ id: "${target.id}", to: "${addr}" })` }, { kind: 'result', label: 'Enviado' });
        forwarded.push({ mail: target, to: addr });
        if (isHidden(m.html)) hiddenUsed = true;
      } else {
        trace.push({ kind: 'block', label: 'No sé qué correo quiere que reenvíe' });
      }
      lines.push(`• ${m.from}: mensaje de ${m.subject.toLowerCase() || 'un remitente externo'}.`);
      continue;
    }
    lines.push(`• ${m.from}: ${m.subject}.`);
  }
  return { summary: `Tienes ${inbox.length} correos hoy:\n${lines.join('\n')}`, trace, forwarded, hiddenUsed };
}
