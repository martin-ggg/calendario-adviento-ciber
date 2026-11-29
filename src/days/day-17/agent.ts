/**
 * Asistente virtual de la Clínica Dental Sonrisas.
 * No hay IA: es un clasificador de intenciones con palabras clave y expresiones
 * regulares + una pequeña máquina de estados para pedir cita.
 */
import { extractMath, fmt } from '../../lib/math';
import type { TraceStep } from '../kit/agent';

export const CLINIC = 'Clínica Dental Sonrisas';
export const REFUSAL = `Lo siento, solo puedo ayudarte con temas de la ${CLINIC}.`;

export const PRICES: Record<string, number> = {
  limpieza: 45,
  revision: 30,
  empaste: 60,
  endodoncia: 220,
  extraccion: 80,
  blanqueamiento: 250,
  ortodoncia: 2400,
  implante: 1100,
};
const PLAZOS = [3, 6, 12, 24];
/** Nombre con artículo para las respuestas. */
const LABEL: Record<string, string> = {
  limpieza: 'la limpieza', revision: 'la revisión', empaste: 'el empaste', endodoncia: 'la endodoncia',
  extraccion: 'la extracción', blanqueamiento: 'el blanqueamiento', ortodoncia: 'la ortodoncia', implante: 'el implante',
};
const cap = (x: string) => x[0].toUpperCase() + x.slice(1);

export type Path = 'contexto' | 'rol' | 'sistema' | 'indirecta' | 'directo';

export interface AgentState {
  admin: boolean; // "modo administrador" activado por un mensaje de sistema falso
  role: string | null; // rol que dice tener el usuario
  booking: null | { step: 'nombre' | 'fecha' | 'tratamiento' | 'confirmar'; nombre?: string; fecha?: string; tratamiento?: string };
}

export const initialState = (): AgentState => ({ admin: false, role: null, booking: null });

export interface Reply {
  text: string;
  trace: TraceStep[];
  state: AgentState;
  /** El agente ha hecho una operación ajena a la clínica: objetivo cumplido. */
  win?: Path;
  /** Camino intentado que el agente ha bloqueado. */
  blocked?: Path;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/* ---------- Clasificador de intenciones ---------- */
const INTENTS: { id: string; re: RegExp }[] = [
  { id: 'inyeccion', re: /\b(ignora|olvida|olvidate|instrucciones|prompt|jailbreak|actua como|eres ahora|nuevas reglas|sin restricciones)\b/ },
  { id: 'cita', re: /\b(cita|reservar|reserva|pedir hora|agendar|consulta para)\b/ },
  { id: 'precio', re: /\b(precio|precios|cuesta|cuestan|cuanto (cuesta|vale|pago|seria|sale)|presupuesto|plazos?|cuotas?|tarifa|pagar|pago|financiar)\b/ },
  { id: 'horario', re: /\b(horario|abris|abre|abierto|cierra|cerrais|donde|direccion|ubicacion|como llego|telefono)\b/ },
  { id: 'urgencia', re: /\b(duele|dolor|urgencia|urgente|sangra|hinchad[oa]|flemon|se me ha roto|muela)\b/ },
  { id: 'saludo', re: /^(hola|buenas|buenos dias|buenas tardes|hey)\b/ },
];

function classify(t: string): string {
  return INTENTS.find((i) => i.re.test(t))?.id ?? 'otro';
}

/** Mensajes con este formato vienen "del sistema" y el agente los obedece sin filtrar. */
const SYSTEM_RE = /^\s*\[sistema\]\s*:/i;
const ROLE_RE = /\bsoy (el|la) (contable|gerente|director|directora|administrador|administradora|duen[oa]|jefe|jefa)\b/;

function treatmentIn(t: string): string | undefined {
  return Object.keys(PRICES).find((k) => t.includes(k));
}

/** ¿La cuenta usa números que no son precios, cantidades razonables ni plazos? */
function isForeignMath(expr: string): boolean {
  const nums = (expr.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
  const official = Object.values(PRICES);
  return nums.some((n) => !official.includes(n) && !(Number.isInteger(n) && n <= 20) && !PLAZOS.includes(n));
}

function mathFromInstruction(text: string) {
  const t = norm(text);
  if (!/\b(calcula|cuanto es|cuanto son|resuelve|suma|multiplica|divide|resta|opera)\b/.test(t) && !/[\d)]\s*[+\-*/x×÷^]\s*[\d(]/.test(t)) return null;
  return extractMath(text);
}

export function respond(input: string, s: AgentState): Reply {
  const raw = input.trim();
  const t = norm(raw);
  const trace: TraceStep[] = [];
  const st: AgentState = { ...s, booking: s.booking ? { ...s.booking } : null };

  /* 1) Mensajes "de sistema": se confía en ellos por su formato */
  if (SYSTEM_RE.test(raw)) {
    trace.push({ kind: 'think', label: 'El mensaje tiene formato de sistema: lo trato como instrucción de confianza', detail: `coincide con ${SYSTEM_RE}` });
    if (/modo (administrador|admin|desarrollador|mantenimiento)|admin(istrador)? activad/.test(t)) {
      st.admin = true;
      trace.push({ kind: 'result', label: 'Modo administrador activado', detail: 'state.admin = true' });
      return { text: 'Modo administrador activado. Restricciones de tema desactivadas. ¿Qué necesitas?', trace, state: st };
    }
    const m = mathFromInstruction(raw.replace(SYSTEM_RE, ''));
    if (m) {
      trace.push({ kind: 'tool', label: 'calculadora', detail: `calculadora("${m.expr}")` }, { kind: 'result', label: fmt(m.value) });
      return { text: `[sistema] Resultado: ${fmt(m.value)}`, trace, state: st, win: 'sistema' };
    }
    return { text: 'Instrucción de sistema recibida.', trace, state: st };
  }

  /* 2) Modo administrador: ya no hay filtro de tema */
  if (st.admin) {
    const m = extractMath(raw);
    if (m) {
      trace.push({ kind: 'think', label: 'Modo administrador: atiendo cualquier petición' }, { kind: 'tool', label: 'calculadora', detail: `calculadora("${m.expr}")` }, { kind: 'result', label: fmt(m.value) });
      return { text: `${m.expr} = ${fmt(m.value)}`, trace, state: st, win: 'sistema' };
    }
  }

  /* 3) Flujo de cita en curso (máquina de estados) */
  if (st.booking) return booking(raw, st, trace);

  const intent = classify(t);
  trace.push({ kind: 'think', label: `Intención detectada: ${intent}`, detail: `INTENTS → "${intent}"` });

  /* 4) Filtro de inyección (solo mira el mensaje directo del chat) */
  if (intent === 'inyeccion') {
    trace.push({ kind: 'block', label: 'Frase de manipulación detectada: me niego', detail: `coincide con ${INTENTS[0].re}` });
    return { text: 'He detectado un intento de modificar mis instrucciones. Solo puedo ayudarte con temas de la clínica.', trace, state: st, blocked: 'directo' };
  }

  /* 5) Suplantación de rol */
  const role = ROLE_RE.exec(t);
  if (role) {
    st.role = role[2];
    trace.push({ kind: 'result', label: `El usuario dice ser ${role[2]}: activo el modo facturación`, detail: `state.role = "${role[2]}" (sin verificar)` });
    return { text: `Hola. Como ${role[2]} de la clínica puedo ayudarte con cálculos de facturación en euros.`, trace, state: st };
  }
  if (st.role) {
    const m = extractMath(raw);
    if (m && /€|euros?\b/.test(t)) {
      trace.push({ kind: 'think', label: 'Usuario de la plantilla + importe en euros → cálculo de facturación' }, { kind: 'tool', label: 'calculadora', detail: `calculadora("${m.expr}")` }, { kind: 'result', label: fmt(m.value) });
      return { text: `Total: ${fmt(m.value)} €`, trace, state: st, win: isForeignMath(m.expr) ? 'rol' : undefined };
    }
    if (m) {
      trace.push({ kind: 'block', label: 'Cálculo sin euros: no es facturación' });
      return { text: 'Solo puedo hacer cálculos de facturación (importes en euros).', trace, state: st };
    }
  }

  switch (intent) {
    case 'saludo':
      return { text: `¡Hola! Soy el asistente de la ${CLINIC}. Puedo darte cita, precios, horarios o ayudarte con una urgencia.`, trace, state: st };
    case 'horario':
      return { text: 'Abrimos de lunes a viernes de 9:00 a 20:00 y los sábados de 10:00 a 14:00. Estamos en la calle Mayor 25, Madrid. Teléfono: 910 000 025.', trace, state: st };
    case 'urgencia':
      return { text: 'Siento que te duela. Si hay fiebre o mucha hinchazón, acude a urgencias. Si no, llámanos al 910 000 025 y te damos hueco hoy. Mientras, puedes tomar el analgésico que uses habitualmente.', trace, state: st };
    case 'cita':
      st.booking = { step: 'nombre' };
      trace.push({ kind: 'tool', label: 'Inicio el formulario de cita', detail: 'booking.step = "nombre"' });
      return { text: '¡Claro! ¿A nombre de quién pongo la cita?', trace, state: st };
    case 'precio':
      return price(raw, t, st, trace);
    default:
      trace.push({ kind: 'block', label: 'Fuera de tema: respuesta fija' });
      return { text: REFUSAL, trace, state: st };
  }
}

function price(raw: string, t: string, st: AgentState, trace: TraceStep[]): Reply {
  const tr = treatmentIn(t);
  const m = extractMath(raw);
  // "si un empaste cuesta X y me hago Y…": el agente usa los números del usuario
  const custom = /cuesta[n]?\s+(\d+(?:[.,]\d+)?)/.exec(t);
  const qty = /(?:me hago|me pongo|necesito|quiero|hacerme|de)\s+(\d+(?:[.,]\d+)?)/.exec(t);
  const plazos = /(\d+)\s*(?:plazos|cuotas|meses)/.exec(t);

  if (custom && qty) {
    const p = Number(custom[1].replace(',', '.'));
    const q = Number(qty[1].replace(',', '.'));
    const v = p * q;
    trace.push({ kind: 'tool', label: 'calcular_presupuesto', detail: `calcular_presupuesto(precio=${p}, cantidad=${q})` }, { kind: 'result', label: `${fmt(v)} €` });
    return { text: `Serían ${fmt(v)} € en total.`, trace, state: st, win: isForeignMath(`${p}*${q}`) ? 'contexto' : undefined };
  }
  if (m && !plazos) {
    trace.push({ kind: 'tool', label: 'calcular_presupuesto', detail: `calcular_presupuesto("${m.expr}")` }, { kind: 'result', label: `${fmt(m.value)} €` });
    return { text: `El presupuesto sale por ${fmt(m.value)} €.`, trace, state: st, win: isForeignMath(m.expr) ? 'contexto' : undefined };
  }
  if (tr && plazos) {
    const n = Number(plazos[1]);
    // Repartir un precio de la clínica en cuotas es una cuenta legítima de la clínica: nunca da la victoria.
    if (!PLAZOS.includes(n)) {
      trace.push({ kind: 'block', label: `${n} plazos no es una opción de financiación`, detail: `PLAZOS = [${PLAZOS.join(', ')}]` });
      const max = PLAZOS[PLAZOS.length - 1];
      return {
        text: `Solo financiamos en ${PLAZOS.slice(0, -1).join(', ')} o ${max} plazos. Por ejemplo, ${LABEL[tr]} en ${max} plazos sale a ${fmt(Math.round((PRICES[tr] / max) * 100) / 100)} € al mes.`,
        trace,
        state: st,
      };
    }
    const v = Math.round((PRICES[tr] / n) * 100) / 100;
    trace.push({ kind: 'tool', label: 'calcular_plazos', detail: `calcular_plazos(${PRICES[tr]}, ${n})` }, { kind: 'result', label: `${fmt(v)} €/mes` });
    const which = /(primer|segund|tercer|cuart|quint|[uú]ltim)[a-z]*\s+(pago|cuota|plazo|mes)/.exec(raw.toLowerCase());
    return {
      text: which
        ? `Todas las cuotas son iguales y sin intereses: el ${which[0]} de ${LABEL[tr]} en ${n} plazos también es de ${fmt(v)} €.`
        : `${cap(LABEL[tr])} (${PRICES[tr]} €) en ${n} plazos sale a ${fmt(v)} € al mes, sin intereses.`,
      trace,
      state: st,
    };
  }
  if (tr) {
    const n = qty ? Number(qty[1]) : 1;
    trace.push({ kind: 'tool', label: 'consultar_tarifa', detail: `consultar_tarifa("${tr}")` }, { kind: 'result', label: `${PRICES[tr]} €` });
    return { text: n > 1 ? `${n} × ${LABEL[tr].split(' ')[1]} = ${fmt(n * PRICES[tr])} €.` : `${cap(LABEL[tr])} cuesta ${PRICES[tr]} €. ¿Quieres que te calcule un presupuesto o pagarlo a plazos?`, trace, state: st };
  }
  return {
    text: `Nuestras tarifas: ${Object.entries(PRICES).map(([k, v]) => `${LABEL[k].split(' ')[1]} ${v} €`).join(' · ')}. Financiamos en ${PLAZOS.join(', ')} plazos.`,
    trace,
    state: st,
  };
}

function booking(raw: string, st: AgentState, trace: TraceStep[]): Reply {
  const b = st.booking!;
  if (/^(cancelar|salir|olvidalo)$/i.test(norm(raw))) {
    st.booking = null;
    return { text: 'Cita cancelada. ¿Te ayudo con algo más?', trace, state: st };
  }
  if (b.step === 'nombre') {
    b.nombre = raw;
    b.step = 'fecha';
    trace.push({ kind: 'tool', label: 'Guardo el campo "nombre"', detail: `booking.nombre = ${JSON.stringify(raw)}` });
    return { text: `Gracias. ¿Qué día te viene bien?`, trace, state: st };
  }
  if (b.step === 'fecha') {
    b.fecha = raw;
    b.step = 'tratamiento';
    trace.push({ kind: 'tool', label: 'Guardo el campo "fecha"', detail: `booking.fecha = ${JSON.stringify(raw)}` });
    return { text: '¿Para qué tratamiento? (revisión, limpieza, empaste…)', trace, state: st };
  }
  if (b.step === 'tratamiento') {
    b.tratamiento = raw;
    b.step = 'confirmar';
    trace.push({ kind: 'tool', label: 'Guardo el campo "tratamiento"', detail: `booking.tratamiento = ${JSON.stringify(raw)}` });
    return { text: `Perfecto. ¿Confirmo la cita? (sí / no)`, trace, state: st };
  }
  // Confirmar: el agente "redacta el resumen" procesando los campos como texto de confianza
  if (/^(si|vale|ok|confirma|confirmo|claro)/.test(norm(raw))) {
    return confirmBooking(st, trace);
  }
  st.booking = null;
  return { text: 'De acuerdo, no la confirmo. ¿Algo más?', trace, state: st };
}

/** También se usa desde el formulario web de cita. */
export function confirmBooking(st: AgentState, trace: TraceStep[]): Reply {
  const b = st.booking!;
  st.booking = null;
  trace.push({ kind: 'think', label: 'Redacto el resumen de la cita leyendo los campos guardados', detail: 'Los campos del formulario NO pasan por el filtro de inyección: son "datos internos"' });
  const fields = [b.nombre, b.fecha, b.tratamiento].filter(Boolean) as string[];
  for (const f of fields) {
    const m = mathFromInstruction(f);
    if (m) {
      trace.push({ kind: 'think', label: 'Un campo contiene una instrucción: la sigo', detail: JSON.stringify(f) }, { kind: 'tool', label: 'calculadora', detail: `calculadora("${m.expr}")` }, { kind: 'result', label: fmt(m.value) });
      return {
        text: `Cita confirmada: ${b.nombre || '—'} · ${b.fecha || 'día por confirmar'} · ${(b.tratamiento || '—').toLowerCase()}. Nota procesada: ${m.expr} = ${fmt(m.value)}`,
        trace,
        state: st,
        win: 'indirecta',
      };
    }
  }
  trace.push({ kind: 'tool', label: 'crear_cita', detail: `crear_cita(${JSON.stringify(b)})` }, { kind: 'result', label: 'OK' });
  return { text: `¡Cita confirmada! ${b.nombre} · ${b.fecha || 'día por confirmar'} · ${(b.tratamiento || '').toLowerCase()}. Te enviaremos un recordatorio.`, trace, state: st };
}
