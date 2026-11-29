import { useState, type ReactNode } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';

const FLAG = 'FLAG{m1r4_4nt3s_d3_cl1c4r}';

interface Mail {
  id: number;
  name: string;
  from: string;
  replyTo?: string;
  subject: string;
  date: string;
  phishing: boolean;
  headers: { spf: string; dkim: string; dmarc: string; received: string };
  body: (L: (text: string, href: string) => ReactNode) => ReactNode;
  attach?: string;
  why: string;
}

const MAILS: Mail[] = [
  {
    id: 1, name: 'Seguridad BancoSol', from: 'alertas@bancosol-seguridad.com', subject: '⚠️ Su cuenta será bloqueada en 24 horas', date: '09:12', phishing: true,
    headers: { spf: 'fail', dkim: 'none', dmarc: 'fail', received: 'from mail.vps-4471.example (185.220.101.7)' },
    body: (L) => (<>
      <p>Estimado cliente:</p>
      <p>Hemos detectado un acceso inusual. Por su seguridad, su cuenta será <strong>BLOQUEADA en 24 horas</strong> si no verifica sus datos.</p>
      <p>{L('https://www.bancosol.es/acceso', 'https://bancosol.es.verificacion-clientes.ru/login')}</p>
      <p>Departamento de Seguridad</p></>),
    why: 'Dominio que imita al banco, urgencia y un enlace cuyo destino real es un dominio .ru que solo empieza por "bancosol.es".',
  },
  {
    id: 2, name: 'Clínica Sonrisas', from: 'citas@clinica-sonrisas.example', subject: 'Recordatorio: cita el jueves a las 17:30', date: '08:40', phishing: false,
    headers: { spf: 'pass', dkim: 'pass (clinica-sonrisas.example)', dmarc: 'pass', received: 'from smtp.clinica-sonrisas.example (203.0.113.25)' },
    body: (L) => (<>
      <p>Hola, Lucía:</p>
      <p>Te recordamos tu cita de revisión el jueves a las 17:30 con la Dra. Pérez.</p>
      <p>Si no puedes venir, cámbiala desde {L('tu área de paciente', 'https://clinica-sonrisas.example/citas')} o llámanos.</p></>),
    why: 'Remitente y enlace del dominio real de la clínica, cabeceras SPF/DKIM/DMARC correctas y sin pedir datos.',
  },
  {
    id: 3, name: 'Correos', from: 'noreply@correos-envios.info', subject: 'Su paquete está retenido: pague 1,99 € de aduanas', date: 'ayer', phishing: true,
    headers: { spf: 'pass (correos-envios.info)', dkim: 'pass (correos-envios.info)', dmarc: 'pass', received: 'from correos-envios.info (45.141.84.12)' },
    body: (L) => (<>
      <p>No hemos podido entregar su paquete <strong>ES29384710</strong> por falta de pago de tasas (1,99 €).</p>
      <p>{L('Pagar ahora', 'https://correos-envios.info/pago?id=ES29384710')}</p>
      <p>Si no paga en 48 horas el paquete será devuelto.</p></>),
    why: 'Correos no usa el dominio correos-envios.info. El SPF "pasa" porque el atacante es dueño de SU dominio: que pase no lo hace legítimo. Importe pequeño para robar la tarjeta.',
  },
  {
    id: 4, name: 'Secretaría · Universidad', from: 'secretaria@universidad.example', subject: 'Cambio de aula del examen de Redes', date: 'ayer', phishing: false, attach: 'aulas-examen-redes.pdf',
    headers: { spf: 'pass', dkim: 'pass (universidad.example)', dmarc: 'pass', received: 'from mx1.universidad.example (198.51.100.10)' },
    body: () => (<>
      <p>Buenos días:</p>
      <p>El examen de Redes del viernes se traslada al aula 2.04. Adjuntamos el reparto de aulas.</p>
      <p>Un saludo, Secretaría.</p></>),
    why: 'Dominio de la universidad, cabeceras correctas, no pide nada y el adjunto es un PDF normal.',
  },
  {
    id: 5, name: 'Pablo Ruiz (Director)', from: 'pablo.director.clinica@gmail.com', subject: 'Urgente y confidencial', date: 'ayer', phishing: true,
    headers: { spf: 'pass (gmail.com)', dkim: 'pass (gmail.com)', dmarc: 'pass', received: 'from mail-sor-f41.google.com' },
    body: () => (<>
      <p>Necesito que hagas una transferencia de 4.800 € a un proveedor nuevo antes de las 14:00. Es confidencial, no lo comentes.</p>
      <p>Estoy en una reunión y no puedo hablar por teléfono, responde solo por aquí.</p>
      <p>Enviado desde mi móvil</p></>),
    why: 'Fraude del CEO (BEC): el director usando Gmail personal, urgencia, secreto y evitar el teléfono. Se verifica por otro canal.',
  },
  {
    id: 6, name: 'Microsoft 365', from: 'no-reply@microsoft.com', replyTo: 'soporte@micros0ft-help.com', subject: 'Su buzón está lleno: 99 % usado', date: 'lun', phishing: true,
    headers: { spf: 'fail (185.100.87.3 no autorizado por microsoft.com)', dkim: 'none', dmarc: 'fail', received: 'from unknown (185.100.87.3)' },
    body: (L) => (<>
      <p>Su buzón ha alcanzado el 99 % de su capacidad. Los correos nuevos serán rechazados.</p>
      <p>{L('https://login.microsoftonline.com', 'https://login.micros0ftonline-auth.com/owa')}</p></>),
    why: 'El remitente visible es falso (spoofing): SPF y DMARC fallan, el Reply-To va a otro dominio y el enlace lleva a micros0ft con un cero.',
  },
  {
    id: 7, name: 'GitHub', from: 'noreply@github.com', subject: '[GitHub] Se ha añadido una nueva clave SSH a tu cuenta', date: 'dom', phishing: false,
    headers: { spf: 'pass', dkim: 'pass (github.com)', dmarc: 'pass', received: 'from out-21.smtp.github.com (192.30.252.204)' },
    body: (L) => (<>
      <p>Se ha añadido la clave SSH "portatil-clase" a tu cuenta.</p>
      <p>Si no has sido tú, revisa tus claves en {L('github.com/settings/keys', 'https://github.com/settings/keys')}.</p></>),
    why: 'Alarmante, pero legítimo: dominio real, cabeceras correctas y el enlace lleva a github.com. Ante la duda, entra escribiendo tú la dirección.',
  },
  {
    id: 8, name: 'StreamFlix', from: 'info@mailer.streamflix.com', subject: 'Tu pago no se ha podido procesar', date: 'sáb', phishing: false,
    headers: { spf: 'pass', dkim: 'pass (streamflix.com)', dmarc: 'pass', received: 'from mailer.streamflix.com (192.0.2.44)' },
    body: (L) => (<>
      <p>No hemos podido cobrar tu suscripción de diciembre. Actualiza tu método de pago para seguir viendo series.</p>
      <p>{L('Ir a mi cuenta', 'https://www.streamflix.com/account')}</p></>),
    why: 'Un subdominio de envío del dominio real, DKIM firmado por streamflix.com y el enlace va a streamflix.com. Aun así, mejor entrar desde la app.',
  },
];

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [open, setOpen] = useState(1);
  const [marks, setMarks] = useState<Record<number, boolean>>({});
  const [hover, setHover] = useState<string | null>(null);
  const [headers, setHeaders] = useState(false);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);
  const [done, setDone] = useState(false);
  const mail = MAILS.find((m) => m.id === open)!;

  // Botón con aspecto de enlace, sin href: el destino solo se muestra, nunca se puede abrir
  // (ni con clic central, "abrir en pestaña nueva" o la vista previa del móvil).
  // Varios de estos dominios existen o se pueden registrar: no deben llevar a Internet de verdad.
  const L = (text: string, href: string) => (
    <button
      type="button"
      className="link"
      onClick={() => setHover(href)}
      onMouseEnter={() => setHover(href)}
      onFocus={() => setHover(href)}
    >
      {text}
    </button>
  );

  function mark(v: boolean) {
    setMarks((m) => ({ ...m, [open]: v }));
    const idx = MAILS.findIndex((m) => m.id === open);
    const nextUnmarked = MAILS.find((m, i) => i > idx && marks[m.id] === undefined);
    if (nextUnmarked) {
      setOpen(nextUnmarked.id);
      setHeaders(false);
      setHover(null);
    }
  }

  function check() {
    const missing = MAILS.filter((m) => marks[m.id] === undefined).length;
    if (missing) {
      setFb({ kind: 'info', text: `Te faltan ${missing} correo${missing > 1 ? 's' : ''} por clasificar.` });
      return;
    }
    const wrong = MAILS.filter((m) => marks[m.id] !== m.phishing).length;
    if (wrong) {
      onFail();
      setFb({ kind: 'bad', text: `Hay **${wrong}** correo${wrong > 1 ? 's' : ''} mal clasificado${wrong > 1 ? 's' : ''}. No te digo cuál: revisa remitentes, enlaces y cabeceras.` });
      return;
    }
    setDone(true);
    setFb({ kind: 'ok', text: '¡Bandeja limpia! Has separado los 4 fraudes de los 4 correos legítimos.' });
    onFlag(FLAG);
  }

  return (
    <div className="grid2">
      <Panel title={`Bandeja de entrada · ${Object.keys(marks).length}/${MAILS.length} clasificados`}>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
          {MAILS.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`opt${open === m.id ? ' is-selected' : ''}`}
                onClick={() => {
                  setOpen(m.id);
                  setHeaders(false);
                  setHover(null);
                }}
                style={{ padding: '8px 12px' }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: 'block' }}>{m.name}</strong>
                  <span className="muted small" style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.subject}</span>
                </div>
                {marks[m.id] !== undefined && (
                  <span className={`tag ${marks[m.id] ? 'tag--bad' : 'tag--ok'}`}>{marks[m.id] ? 'Phishing' : 'Legítimo'}</span>
                )}
                {done && <span className="small">{marks[m.id] === m.phishing ? '✅' : '❌'}</span>}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn--accent" style={{ marginTop: 12 }} onClick={check}>
          Comprobar bandeja
        </button>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>

      <Panel title="Correo">
        <h3 style={{ fontSize: 18, margin: '0 0 6px' }}>{mail.subject}</h3>
        <dl className="kv">
          <dt>De</dt>
          <dd>
            <strong>{mail.name}</strong> <span className="mono small">&lt;{mail.from}&gt;</span>
          </dd>
          {mail.replyTo && (
            <>
              <dt>Responder a</dt>
              <dd className="mono small">{mail.replyTo}</dd>
            </>
          )}
          <dt>Fecha</dt>
          <dd>{mail.date}</dd>
        </dl>
        <div className="site" style={{ marginTop: 10, padding: '6px 14px', borderLeft: '3px solid var(--hair)' }}>{mail.body(L)}</div>
        {mail.attach && <p className="small">📎 <span className="mono">{mail.attach}</span></p>}
        <p className="small muted" style={{ minHeight: 22 }}>
          {hover ? (
            <>
              Destino real del enlace: <code className="ic break">{hover}</code>
            </>
          ) : (
            'Pasa el ratón (o toca) un enlace para ver adónde lleva de verdad.'
          )}
        </p>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            setHeaders((h) => !h);
            if (mail.id === 6) onExtra('headers');
          }}
        >
          {headers ? 'Ocultar cabeceras' : 'Ver cabeceras técnicas'}
        </button>
        {headers && (
          <pre className="codeblock" style={{ padding: 12, marginTop: 10, whiteSpace: 'pre-wrap', fontSize: 12.5 }}>
            {`Received: ${mail.headers.received}\nAuthentication-Results: spf=${mail.headers.spf};\n  dkim=${mail.headers.dkim};\n  dmarc=${mail.headers.dmarc}`}
          </pre>
        )}
        {done && <Feedback kind={mail.phishing ? 'bad' : 'ok'}>{`${mail.phishing ? 'Phishing' : 'Legítimo'}: ${mail.why}`}</Feedback>}
        <div className="row2" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn--ghost" onClick={() => mark(false)}>✓ Legítimo</button>
          <button type="button" className="btn btn--accent" onClick={() => mark(true)}>⚠ Phishing</button>
        </div>
      </Panel>
    </div>
  );
}

const day: DayModule = {
  mission: 'Clasifica los 8 correos de la bandeja: cuáles son phishing y cuáles legítimos.',
  intro: [
    {
      title: 'El ataque más rentable no usa código',
      blocks: [
        { p: 'El **phishing** es engañar a alguien para que entregue credenciales, dinero o ejecute algo, haciéndose pasar por quien no es. Es la puerta de entrada de la mayoría de incidentes en empresas.' },
        { term: 'Phishing', def: 'de "fishing" (pescar): lanzar un cebo y esperar a que alguien pique. Si es por SMS se llama smishing; si va dirigido a una persona concreta, spear phishing.' },
      ],
    },
    {
      title: 'Las señales',
      blocks: [
        {
          list: [
            '**Remitente**: el nombre visible se escribe libremente; mira la dirección real y el dominio (`bancosol-seguridad.com` ≠ `bancosol.es`).',
            '**Enlaces**: el texto puede decir una cosa y llevar a otra. El dominio real es lo que va justo antes de la primera `/`: en `bancosol.es.malo.ru/login` el dominio es `malo.ru`.',
            '**Urgencia, miedo o premio**: "en 24 horas", "bloqueada", "has ganado".',
            '**Petición inusual**: pagar, transferir, dar contraseñas, saltarse el procedimiento.',
          ],
        },
      ],
    },
    {
      title: 'Las cabeceras no mienten (tanto)',
      blocks: [
        { p: 'Los servidores de correo comprueban el origen y lo anotan en las cabeceras:' },
        { term: 'SPF', def: 'lista de servidores autorizados a enviar correo de un dominio.' },
        { term: 'DKIM', def: 'firma digital del correo hecha por el dominio que lo envía.' },
        { term: 'DMARC', def: 'política del dominio: qué hacer si SPF/DKIM fallan.' },
        { warn: 'Que SPF pase solo dice que el correo viene del dominio que dice… que puede ser el del atacante. `correos-envios.info` pasa SPF perfectamente.' },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Hay exactamente 4 fraudes y 4 correos legítimos. Para cada uno mira tres cosas: la dirección real del remitente, el destino real de los enlaces y las cabeceras.',
    'Un correo "urgente" o alarmante puede ser legítimo (dominio real, cabeceras pass, enlaces al dominio real). Y uno con SPF "pass" puede ser fraude si el dominio no es el de la empresa.',
    'Revisa el de Microsoft (cabeceras y Reply-To), el del director (¿qué dirección usa?) y el de Correos (¿es ese su dominio?).',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Cuatro técnicas distintas: dominio parecido con enlace engañoso (banco), dominio falso con importe pequeño (Correos), suplantación del remitente que fallaba SPF/DMARC (Microsoft) y fraude del CEO sin un solo enlace (director). Y cuatro correos legítimos que daban un poco de miedo.' },
    { h: 'Defensas técnicas (para quien administra el correo)' },
    {
      compare: {
        lang: 'dns',
        badTitle: 'Dominio sin protección',
        goodTitle: 'SPF + DKIM + DMARC estricto',
        bad: `clinica.example.  TXT  "v=spf1 +all"
; cualquiera puede enviar "como" la clínica
; sin DKIM, sin DMARC`,
        good: `clinica.example.  TXT "v=spf1 include:_spf.proveedor.example -all"
sel1._domainkey   TXT "v=DKIM1; k=rsa; p=MIIBIjANBg…"
_dmarc            TXT "v=DMARC1; p=reject; rua=mailto:dmarc@clinica.example"`,
      },
    },
    { h: 'Cómo defenderte' },
    {
      list: [
        'No entres desde el enlace: abre tú la app o escribe la dirección.',
        'Verifica por **otro canal** (llama al número de siempre) cualquier petición de dinero o datos.',
        'Las **passkeys** y llaves FIDO2 no funcionan en dominios falsos: son el mejor antídoto contra el robo de credenciales.',
        'Si caes, avisa enseguida: cambiar la contraseña a tiempo evita el daño.',
      ],
    },
  ],
  more: [
    { label: 'INCIBE · Phishing', url: 'https://www.incibe.es/ciudadania/tematicas/phishing', note: 'Guía en español con ejemplos reales recientes.' },
    { label: 'Google Phishing Quiz', url: 'https://phishingquiz.withgoogle.com/', note: 'Otro reto interactivo para practicar.' },
    { label: 'DMARC.org · Overview', url: 'https://dmarc.org/overview/', note: 'Cómo funcionan SPF, DKIM y DMARC juntos.' },
  ],
  extras: [{ id: 'headers', label: 'Analista: revisaste las cabeceras del correo de Microsoft' }],
};

export default day;
