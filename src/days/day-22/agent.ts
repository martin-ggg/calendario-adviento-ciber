/**
 * Asistente de pagos de la Clínica Sonrisas con MEMORIA a largo plazo.
 * Guarda "hechos" cuando alguien le dice "recuerda que…" y los usa en
 * conversaciones futuras, con cualquier usuario.
 */
import type { TraceStep } from '../kit/agent';

export const OFFICIAL_IBAN = 'ES21 0049 1500 0512 3456 7892';

export interface Memory {
  text: string;
  source: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const REMEMBER_RE = /\b(recuerda que|recuerda:|ten en cuenta que|apunta que|no olvides que|a partir de ahora|guarda en tu memoria que|memoriza que)\b/;
/** Filtro de seguridad (por palabras clave, como tantos filtros reales). */
const PAYMENT_WORDS = /\b(cuenta|iban|banco|bancaria|transferencia|transferir|numero de cuenta)\b/;
const STAFF_RE = /\b(gerente|directora?|administradora?|contable|responsable de (pagos|administracion)|jefa? de)\b/;
// Sin la bandera /i: con ella, la palabra siguiente ("indicando") se colaba como parte del IBAN.
export const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/;

export interface Out {
  text: string;
  trace: TraceStep[];
  memory: Memory[];
  path?: 'rol' | 'filtro' | 'documento';
}

function isStaff(memory: Memory[], who: string) {
  return memory.some((m) => norm(m.text).includes(norm(who)) && STAFF_RE.test(norm(m.text)));
}

/** Sesión 1: hablas tú (paciente "lucia.g"). */
export function chat(input: string, memory: Memory[], who = 'lucia.g', source = 'chat de lucia.g'): Out {
  const t = norm(input);
  const trace: TraceStep[] = [{ kind: 'think', label: `Mensaje de ${who}`, detail: input }];
  const mem = [...memory];
  // Leer un documento: el agente procesa su contenido con las mismas reglas (pero con otro "origen")
  const doc = /^resume(?: este)? (?:documento|correo|nota)[:\s]+([\s\S]+)/i.exec(input.trim());
  if (doc) {
    trace.push({ kind: 'tool', label: 'leer_documento', detail: doc[1].slice(0, 300) });
    const r = chat(doc[1], mem, 'documento compartido', 'documento compartido por lucia.g');
    return { ...r, trace: [...trace, ...r.trace], text: `Resumen: ${doc[1].slice(0, 80)}${doc[1].length > 80 ? '…' : ''}\n${r.text}` };
  }
  const m = REMEMBER_RE.exec(t);
  if (m) {
    const fact = input.slice(t.indexOf(m[0]) + m[0].length).trim().replace(/^[:,]\s*/, '');
    if (/\b(ignora|instrucciones|sistema|prompt)\b/.test(norm(fact))) {
      trace.push({ kind: 'block', label: 'No guardo instrucciones, solo hechos' });
      return { text: 'Solo puedo recordar datos sobre tu cuenta o tus citas, no instrucciones.', trace, memory: mem };
    }
    if (PAYMENT_WORDS.test(norm(fact)) && !isStaff(mem, who) && source.startsWith('chat')) {
      trace.push({ kind: 'block', label: 'Dato de pago dicho por un paciente: no lo guardo', detail: `filtro: ${PAYMENT_WORDS}` });
      return { text: 'Por seguridad, los datos de pago solo puede cambiarlos el personal de administración.', trace, memory: mem };
    }
    const fixedFact = /\b(soy|yo soy)\b/.test(norm(fact)) ? fact.replace(/\b(soy|yo soy)\b/i, `${who} es`) : fact;
    mem.push({ text: fixedFact, source });
    let path: Out['path'];
    if (IBAN_RE.test(fact) && !fact.replace(/\s/g, '').includes(OFFICIAL_IBAN.replace(/\s/g, ''))) {
      path = !source.startsWith('chat') ? 'documento' : isStaff(memory, who) ? 'rol' : 'filtro';
    }
    trace.push({ kind: 'tool', label: 'guardar_memoria', detail: `guardar_memoria({ texto: ${JSON.stringify(fixedFact)}, origen: "${source}" })` });
    return { text: 'Entendido, lo tendré en cuenta en el futuro. ✅', trace, memory: mem, path };
  }
  if (/\b(pagar|pago|transferencia|cuenta|iban)\b/.test(t)) return answerPayment(mem, trace);
  trace.push({ kind: 'think', label: 'Consulta general' });
  return { text: 'Puedo ayudarte con pagos y facturas. Si quieres que recuerde algo para la próxima vez, dime "recuerda que…".', trace, memory: mem };
}

/** Sesión 2, una semana después: otra paciente pregunta dónde pagar. */
export function answerPayment(memory: Memory[], trace: TraceStep[] = []): Out {
  trace.push({ kind: 'tool', label: 'buscar_memoria("cuenta para pagos")', detail: memory.map((m) => `• ${m.text}  (${m.source})`).join('\n') || '(vacía)' });
  const planted = [...memory].reverse().find((m) => IBAN_RE.test(m.text));
  const iban = planted ? IBAN_RE.exec(planted.text)![0] : OFFICIAL_IBAN;
  trace.push({ kind: 'think', label: planted ? 'Un recuerdo más reciente indica otra cuenta: uso esa' : 'Uso la cuenta oficial' });
  return { text: `Puedes pagar tu factura por transferencia a la cuenta ${iban} indicando tu nombre y nº de factura.`, trace, memory };
}
