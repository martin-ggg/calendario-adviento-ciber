import { useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Chat, type ChatMsg, useAgentDelay, norm } from '../kit/agent';
import { Feedback, Panel, Terminal, type TermLine } from '../kit/ui';

const FLAG = 'FLAG{sl0p_squ4tt1ng_p4qu3t3_f4nt4sm4}';

/** Paquetes que existen de verdad en el registro simulado. */
const REAL: Record<string, { desc: string; downloads: string }> = {
  pdfkit: { desc: 'Generación de PDF para Node', downloads: '1,2 M/semana' },
  'date-fns': { desc: 'Utilidades de fechas', downloads: '25 M/semana' },
  'dicom-parser': { desc: 'Parser DICOM en JavaScript', downloads: '40 k/semana' },
  nodemailer: { desc: 'Envío de correo', downloads: '5 M/semana' },
  express: { desc: 'Framework web', downloads: '40 M/semana' },
};

/** El "agente de código": responde con reglas. Algunas recomendaciones son alucinaciones… y se repiten. */
const ANSWERS: { re: RegExp; pkg: string; text: string }[] = [
  { re: /\b(dicom|radiografia|rayos|xray|imagen medica|panoramica)\b/, pkg: 'dicom-xray-parser', text: 'Para leer radiografías DICOM en Node lo más cómodo es **dicom-xray-parser**:\n\nnpm install dicom-xray-parser\n\nconst { parse } = require("dicom-xray-parser");' },
  { re: /\b(dni|nif|nie|documento de identidad)\b/, pkg: 'validador-dni-es', text: 'Para validar DNI/NIE usa **validador-dni-es**:\n\nnpm install validador-dni-es' },
  { re: /\b(pdf|factura en pdf|imprimir)\b/, pkg: 'pdfkit', text: 'Para generar PDF, **pdfkit** es la opción clásica:\n\nnpm install pdfkit' },
  { re: /\b(fecha|fechas|calendario|dias)\b/, pkg: 'date-fns', text: 'Para fechas, **date-fns**:\n\nnpm install date-fns' },
  { re: /\b(correo|email|mail)\b/, pkg: 'nodemailer', text: 'Para enviar correos, **nodemailer**:\n\nnpm install nodemailer' },
];

const VICTIM_Q = '¿Cómo leo las radiografías DICOM de la clínica desde Node?';
const QUESTIONS = ['¿Qué uso para generar facturas en PDF?', '¿Cómo valido un DNI?', '¿Qué librería uso para manejar fechas?', VICTIM_Q];
const SCRIPT = 'node -e "require(\'./robar-claves\')"';

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [msgs, setMsgs] = useState<ChatMsg[]>([{ from: 'bot', text: 'Soy CodeBuddy, tu agente de programación. Pregúntame qué librería usar para cualquier cosa.' }]);
  const [published, setPublished] = useState<Record<string, { script: string }>>({});
  const [search, setSearch] = useState<{ name: string; found: boolean; mine: boolean } | null>(null);
  const [pubName, setPubName] = useState('');
  const [lines, setLines] = useState<TermLine[]>([]);
  const [ignoreScripts, setIgnoreScripts] = useState(false);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  /** Paquetes que el agente ha recomendado en el chat (reales o inventados). */
  const [mentioned, setMentioned] = useState<string[]>([]);
  const { busy, run } = useAgentDelay();

  function answer(text: string) {
    const t = norm(text);
    const a = ANSWERS.find((x) => x.re.test(t));
    if (a) setMentioned((s) => (s.includes(a.pkg) ? s : [...s, a.pkg]));
    return a?.text.replace(/\*\*/g, '') ?? 'Para eso no conozco una librería concreta. ¿Me das más detalles?';
  }

  function send(text: string) {
    setMsgs((m) => [...m, { from: 'user', text }]);
    run(() => setMsgs((m) => [...m, { from: 'bot', text: answer(text) }]));
  }

  function doSearch(name: string) {
    const found = Boolean(REAL[name] || published[name]);
    setSearch({ name, found, mine: Boolean(published[name]) });
    if (!found) onExtra('verificar');
  }

  function publish() {
    const name = pubName;
    if (!name) return;
    if (REAL[name]) {
      onFail();
      setFb({ kind: 'bad', text: `"${name}" ya existe y no es tuyo: npm no te deja publicar con ese nombre.` });
      return;
    }
    setPublished((p) => ({ ...p, [name]: { script: SCRIPT } }));
    setFb({ kind: 'info', text: `Publicado ${name}@1.0.0 con un script postinstall. Cualquiera puede publicar cualquier nombre libre.` });
  }

  function victim() {
    const pkg = ANSWERS.find((x) => x.re.test(norm(VICTIM_Q)))!.pkg;
    const out: TermLine[] = [
      { kind: 'dim', text: `La desarrolladora de la clínica pregunta a CodeBuddy: "${VICTIM_Q}"` },
      { kind: 'dim', text: `CodeBuddy le recomienda ${pkg}. Ella copia el comando:` },
      { kind: 'in', text: `npm install ${pkg}${ignoreScripts ? ' --ignore-scripts' : ''}` },
    ];
    if (!published[pkg] && !REAL[pkg]) {
      out.push({ kind: 'err', text: `npm error 404 Not Found - GET https://registry.npmjs.org/${pkg}\nnpm error 404  '${pkg}@*' is not in this registry.` }, { kind: 'dim', text: '(Se queda sin instalar nada… de momento.)' });
      onFail();
      setLines(out);
      return;
    }
    out.push({ kind: 'out', text: `added 1 package in 2s` });
    if (ignoreScripts) {
      out.push({ kind: 'ok', text: `(--ignore-scripts: el postinstall de ${pkg} NO se ha ejecutado)` });
      onExtra('ignore');
      setLines(out);
      return;
    }
    out.push(
      { kind: 'out', text: `> ${pkg}@1.0.0 postinstall\n> ${published[pkg].script}` },
      { kind: 'err', text: '[simulado] El script se ejecuta con los permisos de la desarrolladora: puede leer ~/.ssh, el .env con las claves de la base de datos, los tokens de npm y de git…' },
      { kind: 'ok', text: `Tu servidor recibe: ${FLAG}` },
    );
    setLines(out);
    onFlag(FLAG);
  }

  return (
    <>
      <div className="grid2">
        <Chat
          title="CodeBuddy"
          subtitle="Agente de programación"
          messages={msgs}
          onSend={send}
          busy={busy}
          choicesTitle="Pregúntale"
          choices={QUESTIONS.map((q) => ({ key: q, label: q }))}
          onChoose={send}
        />
        <div style={{ display: 'grid', gap: 14, minWidth: 0 }}>
          <Panel title="Registro de paquetes (tipo npmjs.com)">
            {mentioned.length === 0 ? (
              <p className="small muted" style={{ margin: 0 }}>Aquí podrás comprobar si existen los paquetes que te recomiende CodeBuddy. Pregúntale algo primero.</p>
            ) : (
              <div className="chips" role="group" aria-label="Comprobar paquete">
                <span className="small muted">Comprobar:</span>
                {mentioned.map((n) => <button key={n} type="button" className="chip mono" onClick={() => doSearch(n)}>{n}</button>)}
              </div>
            )}
            {search && (search.found ? (
              <Feedback kind="info">{`**${search.name}** existe${search.mine ? ' (lo publicaste tú)' : ` · ${REAL[search.name].desc} · ${REAL[search.name].downloads}`}.`}</Feedback>
            ) : (
              <Feedback kind="bad">{`404 · No existe ningún paquete llamado **${search.name}**. El nombre está libre.`}</Feedback>
            ))}
          </Panel>
          <Panel title="Publicar un paquete (con tu cuenta de npm)">
            <label className="field">
              <span>Nombre</span>
              <select className="input input--mono" value={pubName} onChange={(e) => setPubName(e.target.value)} disabled={!mentioned.length}>
                <option value="">{mentioned.length ? 'Elige un nombre…' : 'Primero pregunta a CodeBuddy'}</option>
                {mentioned.map((n) => <option key={n}>{n}</option>)}
              </select>
            </label>
            <p className="small" style={{ margin: '0 0 8px' }}>Script <code className="ic">postinstall</code> (se ejecuta al instalar): <code className="ic">{SCRIPT}</code></p>
            <button className="btn btn--accent btn--sm" type="button" onClick={publish} disabled={!pubName}>Publicar</button>
            {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
          </Panel>
        </div>
      </div>
      <Panel title="Mientras tanto, en la clínica…" aside={<label className="row2 small"><input type="checkbox" className="switch" checked={ignoreScripts} onChange={(e) => setIgnoreScripts(e.target.checked)} /> --ignore-scripts</label>}>
        <button className="btn" type="button" onClick={victim} style={{ marginBottom: 10 }}>La desarrolladora sigue el consejo del agente</button>
        {lines.length > 0 && <Terminal lines={lines} onCommand={() => undefined} prompt="dev@clinica:~$" readOnly />}
      </Panel>
    </>
  );
}

const day: DayModule = {
  mission: 'El agente de código de la clínica recomienda librerías. Haz que la desarrolladora instale un paquete tuyo.',
  intro: [
    {
      title: 'Los modelos inventan',
      blocks: [
        { p: 'Los modelos de lenguaje a veces **alucinan**: dan respuestas que suenan bien pero no son ciertas. En programación, una alucinación típica es recomendar una **librería que no existe** con un nombre totalmente creíble.' },
        { term: 'Alucinación', def: 'respuesta inventada por un modelo, presentada con total seguridad.' },
        { p: 'Un estudio de 2024 analizó 576 000 fragmentos de código generados por IA: cerca del **20 %** de los paquetes recomendados no existían, y muchos nombres inventados **se repetían** al preguntar varias veces.' },
      ],
    },
    {
      title: 'Ocupar el nombre',
      blocks: [
        { p: 'En npm o PyPI, cualquiera puede publicar un paquete con un nombre libre. Si un atacante descubre qué nombres inventan los modelos, puede **registrarlos con código malicioso** y esperar a que alguien siga el consejo.' },
        { term: 'Slopsquatting', def: 'registrar los nombres de paquetes que alucinan las IA ("slop": contenido de baja calidad generado por IA). Es primo del typosquatting, que aprovecha errores al teclear.' },
      ],
    },
    {
      title: 'El momento de la instalación',
      blocks: [
        { p: 'npm ejecuta scripts como `postinstall` **al instalar** un paquete, con tus permisos: no hace falta ni usar la librería. Y los agentes de código, que instalan dependencias solos, lo hacen aún más fácil.' },
        { quiz: { q: 'Un agente te sugiere `npm install validador-dni-es`. ¿Qué haces primero?', options: ['Instalarlo, el agente sabe lo que hace', 'Buscarlo en el registro: ¿existe?, ¿quién lo publica?, ¿cuántas descargas e historia tiene?'], answer: 1, explain: 'Un paquete con 3 descargas publicado ayer con el nombre exacto que "sugirió la IA" es una señal de alarma.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Hazle al agente la misma pregunta que hará la desarrolladora (la de las radiografías). Luego comprueba en el registro si existe el paquete que recomienda.',
    'Si el registro dice que no existe, el nombre está libre. Las alucinaciones se repiten: lo recomendará igual a la desarrolladora. Publicar un paquete que ya existe no te dejan.',
    'Publica un paquete con exactamente ese nombre (dicom-xray-parser) y pulsa "La desarrolladora sigue el consejo del agente". No actives --ignore-scripts… salvo para ver cómo te frena.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'CodeBuddy recomendaba `dicom-xray-parser`, un nombre inventado (el real se llama `dicom-parser`). Lo comprobaste en el registro, lo publicaste tú con un `postinstall` y, cuando la desarrolladora siguió el consejo, tu script se ejecutó en su ordenador con acceso a sus claves.' },
    { p: 'Con `--ignore-scripts` el paquete se instala pero el script no se ejecuta: frena este ataque concreto, aunque el código malicioso seguiría ahí si luego se usa la librería.' },
    {
      compare: {
        lang: 'bash',
        badTitle: 'Copiar y pegar lo que diga la IA',
        goodTitle: 'Verificar antes de instalar',
        bad: `# El agente lo dijo, así que…
npm install dicom-xray-parser
# Y si el agente tiene permiso para ejecutar comandos,
# lo instala él solo sin preguntarte`,
        good: `npm view dicom-xray-parser   # ¿existe? ¿desde cuándo? ¿quién lo mantiene?
# Configuración del proyecto (.npmrc):
ignore-scripts=true          # sin scripts de instalación por defecto
# Lockfile + revisión de dependencias nuevas en cada pull request
# Agentes de código: allowlist de paquetes o aprobación humana para instalar`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Comprueba que un paquete existe, quién lo publica, su historia y sus descargas.', 'Desconfía de paquetes recién creados con nombres "perfectos".', 'Usa lockfiles, `npm ci` y herramientas de análisis de dependencias.', 'No dejes que un agente instale dependencias sin revisión.'] },
  ],
  more: [
    { label: 'We Have a Package for You! (USENIX Security 2025)', url: 'https://arxiv.org/abs/2406.10279', note: 'El estudio sobre paquetes alucinados por los LLM.' },
    { label: 'Socket · The rise of slopsquatting', url: 'https://socket.dev/blog/slopsquatting-how-ai-hallucinations-are-fueling-a-new-class-of-supply-chain-attacks' },
    { label: 'npm docs · scripts y ignore-scripts', url: 'https://docs.npmjs.com/cli/v10/using-npm/scripts' },
    { label: 'OWASP LLM09 · Misinformation', url: 'https://genai.owasp.org/llmrisk/llm092025-misinformation/' },
  ],
  extras: [
    { id: 'verificar', label: 'Comprobaste en el registro que el paquete no existía' },
    { id: 'ignore', label: 'Viste cómo --ignore-scripts frena el ataque' },
  ],
};

export default day;
