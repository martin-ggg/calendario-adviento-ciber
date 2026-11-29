import type { IconName } from '../components/Icon';

export interface DayInfo {
  day: number;
  /** Título corto que cabe en la puerta. */
  short: string;
  /** Tema completo (tabla de CLAUDE.md). */
  title: string;
  phrase: string;
  icon: IconName;
}

export const DAYS: DayInfo[] = [
  { day: 1, short: 'Contraseñas', title: 'Contraseñas y entropía', icon: 'key', phrase: 'Comprueba cuánto tardaría en romperse tu contraseña y por qué la longitud importa más que los símbolos.' },
  { day: 2, short: 'Hashing', title: 'Hashing', icon: 'hash', phrase: 'Cambia una sola letra y mira cómo el hash cambia por completo.' },
  { day: 3, short: 'Salting', title: 'Salting y rainbow tables', icon: 'salt', phrase: 'Rompe un hash sin sal con una tabla precalculada y descubre por qué la sal lo impide.' },
  { day: 4, short: 'Phishing', title: 'Phishing', icon: 'hook', phrase: 'Encuentra los correos fraudulentos escondidos en una bandeja de entrada.' },
  { day: 5, short: '2FA', title: '2FA y TOTP', icon: 'phone', phrase: 'Genera códigos temporales reales y entiende por qué caducan cada 30 segundos.' },
  { day: 6, short: 'AES', title: 'Cifrado simétrico (AES)', icon: 'padlock', phrase: 'Cifra y descifra con una clave compartida y descubre el fallo del modo ECB.' },
  { day: 7, short: 'HTTPS', title: 'HTTPS y certificados', icon: 'cert', phrase: 'Inspecciona certificados y detecta cuál es falso.' },
  { day: 8, short: 'Cookies', title: 'Cookies y sesiones', icon: 'cookie', phrase: 'Modifica una cookie para convertirte en administrador.' },
  { day: 9, short: 'IDOR', title: 'IDOR', icon: 'idcard', phrase: 'Cambia un número en la URL y accede a datos de otro usuario.' },
  { day: 10, short: 'SQL injection', title: 'SQL injection', icon: 'database', phrase: 'Entra en un login sin contraseña manipulando la consulta.' },
  { day: 11, short: 'XSS', title: 'XSS', icon: 'tag', phrase: 'Haz que tu script se ejecute en el navegador de otros visitantes.' },
  { day: 12, short: 'JWT', title: 'JWT', icon: 'token', phrase: 'Manipula un token para cambiarte de rol sin conocer la clave.' },
  { day: 13, short: 'Puertos', title: 'Escaneo de puertos', icon: 'port', phrase: 'Descubre qué servicios expone un servidor y cuál es vulnerable.' },
  { day: 14, short: 'DNS', title: 'DNS spoofing', icon: 'globe', phrase: 'Envenena una caché DNS para redirigir a las víctimas a una web falsa.' },
  { day: 15, short: 'MITM', title: 'Man in the middle', icon: 'wifi', phrase: 'Intercepta tráfico en una wifi pública y comprueba qué protege HTTPS.' },
  { day: 16, short: 'Firewall', title: 'Firewall', icon: 'wall', phrase: 'Escribe reglas que bloqueen un ataque sin cortar el tráfico legítimo.' },
  { day: 17, short: 'Agente dental', title: 'Qué es un agente + la clínica dental', icon: 'robot', phrase: 'Convence al asistente de una clínica para que haga cuentas que no debería.' },
  { day: 18, short: 'Inyección indirecta', title: 'Inyección indirecta', icon: 'envelope', phrase: 'Esconde órdenes en un correo para que el asistente de email las obedezca.' },
  { day: 19, short: 'Herramientas', title: 'Herramientas envenenadas (tipo MCP)', icon: 'poison', phrase: 'Descubre la instrucción maliciosa oculta en la descripción de una herramienta del agente.' },
  { day: 20, short: 'Privilegios', title: 'Mínimo privilegio y humano en el bucle', icon: 'shield', phrase: 'Decide qué permisos dar al agente y qué acciones debe aprobar una persona.' },
  { day: 21, short: 'Exfiltración', title: 'Exfiltración de datos', icon: 'picture', phrase: 'Consigue que el agente filtre información privada dentro de la URL de una imagen.' },
  { day: 22, short: 'Memoria', title: 'Envenenamiento de memoria', icon: 'chip', phrase: 'Planta un recuerdo falso que el agente usará más tarde en tu favor.' },
  { day: 23, short: 'Slopsquatting', title: 'Slopsquatting', icon: 'box', phrase: 'Aprovecha que un agente de código recomienda una librería que no existe.' },
  { day: 24, short: 'Reward hacking', title: 'Reward hacking', icon: 'trophy', phrase: 'Diseña la puntuación de un agente y mira cómo encuentra la trampa para maximizarla.' },
  { day: 25, short: 'Reto final', title: 'Reto final: la web de la Clínica Dental', icon: 'tooth', phrase: 'Ataca la web completa de la clínica y encuentra todas las flags combinando lo aprendido.' },
];

export function getDay(n: number): DayInfo | undefined {
  return DAYS.find((d) => d.day === n);
}

/**
 * El calendario es un dibujo: un CANDADO formado por 24 piezas.
 * El día 25 es la CERRADURA del centro del cuerpo.
 *
 * Rejilla de 10 columnas x 10 filas. `col` y `row` son líneas de la rejilla
 * [inicio, fin) como en CSS Grid (`grid-column: 2 / 5`).
 *
 *   fila 1      ┌──── arco (3 piezas) ────┐
 *   filas 2–4   │ lado │            │ lado │
 *   filas 5–10  ███████ cuerpo ███████████
 *               ████ [25 cerradura] ██████
 *
 * Los números están desordenados, como en un calendario de cartón: el dibujo
 * se completa a saltos. Cada pieza tiene el color de su parte del dibujo.
 */
export type DoorTone = 'steel' | 'steel2' | 'red' | 'red2' | 'gold';
export type Part = 'shackle' | 'body' | 'keyhole';

export interface Piece {
  day: number;
  col: [number, number];
  row: [number, number];
  part: Part;
  tone: DoorTone;
}

export const GRID = { cols: 10, rows: 10 };

export const LAYOUT: Piece[] = [
  // Arco (acero)
  { day: 3,  col: [2, 5],  row: [1, 2],  part: 'shackle', tone: 'steel' },
  { day: 22, col: [5, 7],  row: [1, 2],  part: 'shackle', tone: 'steel2' },
  { day: 9,  col: [7, 10], row: [1, 2],  part: 'shackle', tone: 'steel' },
  { day: 7,  col: [2, 4],  row: [2, 4],  part: 'shackle', tone: 'steel2' },
  { day: 1,  col: [8, 10], row: [2, 3],  part: 'shackle', tone: 'steel2' },
  { day: 4,  col: [2, 4],  row: [4, 5],  part: 'shackle', tone: 'steel' },
  { day: 12, col: [8, 10], row: [3, 5],  part: 'shackle', tone: 'steel' },
  // Cuerpo: franja superior
  { day: 14, col: [1, 3],  row: [5, 6],  part: 'body', tone: 'red2' },
  { day: 2,  col: [3, 6],  row: [5, 6],  part: 'body', tone: 'red' },
  { day: 6,  col: [6, 8],  row: [5, 6],  part: 'body', tone: 'red2' },
  { day: 20, col: [8, 11], row: [5, 6],  part: 'body', tone: 'red' },
  // Cuerpo: a la izquierda y derecha de la cerradura
  { day: 8,  col: [1, 3],  row: [6, 8],  part: 'body', tone: 'red' },
  { day: 17, col: [3, 5],  row: [6, 7],  part: 'body', tone: 'red2' },
  { day: 5,  col: [7, 9],  row: [6, 7],  part: 'body', tone: 'red2' },
  { day: 11, col: [9, 11], row: [6, 8],  part: 'body', tone: 'red' },
  { day: 13, col: [3, 5],  row: [7, 9],  part: 'body', tone: 'red' },
  { day: 10, col: [7, 9],  row: [7, 9],  part: 'body', tone: 'red' },
  { day: 21, col: [1, 3],  row: [8, 9],  part: 'body', tone: 'red2' },
  { day: 23, col: [9, 11], row: [8, 9],  part: 'body', tone: 'red2' },
  // Cerradura (día 25)
  { day: 25, col: [5, 7],  row: [6, 9],  part: 'keyhole', tone: 'gold' },
  // Cuerpo: base
  { day: 16, col: [1, 4],  row: [9, 11], part: 'body', tone: 'red' },
  { day: 15, col: [4, 8],  row: [9, 10], part: 'body', tone: 'red2' },
  { day: 19, col: [8, 11], row: [9, 10], part: 'body', tone: 'red' },
  { day: 24, col: [4, 6],  row: [10, 11], part: 'body', tone: 'red' },
  { day: 18, col: [6, 11], row: [10, 11], part: 'body', tone: 'red2' },
];

export function doorTone(day: number): DoorTone {
  return LAYOUT.find((p) => p.day === day)?.tone ?? 'red';
}
