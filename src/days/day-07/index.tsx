import { useEffect, useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { FakeBrowser, Feedback, Panel } from '../kit/ui';
import { te } from '../../lib/crypt';

const FLAG = 'FLAG{c4d3n4_d3_c0nf14nz4}';

/* Certificados de verdad (firmas ECDSA P-256 con Web Crypto), con un formato simplificado:
   en lugar de X.509/ASN.1 se firma un JSON con los campos importantes. */
interface Cert {
  subject: string;
  san: string[];
  issuer: string;
  notBefore: number;
  notAfter: number;
  isCA: boolean;
  sig?: ArrayBuffer;
}
type Verdict = 'ok' | 'date' | 'name' | 'authority' | 'signature';
const VERDICTS: { id: Verdict; label: string; code: string }[] = [
  { id: 'ok', label: 'Válido', code: '' },
  { id: 'date', label: 'Caducado', code: 'NET::ERR_CERT_DATE_INVALID' },
  { id: 'name', label: 'No es para este dominio', code: 'NET::ERR_CERT_COMMON_NAME_INVALID' },
  { id: 'authority', label: 'Emisor no confiable', code: 'NET::ERR_CERT_AUTHORITY_INVALID' },
  { id: 'signature', label: 'Firma falsificada', code: 'NET::ERR_CERT_INVALID' },
];

const DAY = 86_400_000;
const tbs = (c: Cert) => te.encode(JSON.stringify({ ...c, sig: undefined }));
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIG = { name: 'ECDSA', hash: 'SHA-256' } as const;

async function sign(c: Cert, key: CryptoKey): Promise<Cert> {
  return { ...c, sig: await crypto.subtle.sign(SIG, key, tbs(c)) };
}

interface Site {
  host: string;
  title: string;
  chain: Cert[]; // hoja + intermedias que envía el servidor
  answer: Verdict;
}

interface Step {
  text: string;
  ok: boolean;
}

/** Validador como el de un navegador (simplificado): fechas, nombre, cadena y firmas. */
async function validate(host: string, chain: Cert[], store: Map<string, { cert: Cert; pub: CryptoKey }>, pubs: Map<string, CryptoKey>, now: number) {
  const steps: Step[] = [];
  const leaf = chain[0];
  // 1. Nombre (SAN, con comodín solo en la etiqueta más a la izquierda)
  const nameOk = leaf.san.some((n) => n === host || (n.startsWith('*.') && host.split('.').slice(1).join('.') === n.slice(2)));
  steps.push({ text: `El certificado es para ${leaf.san.join(', ')} y visitas ${host}`, ok: nameOk });
  // 2. Fechas de toda la cadena
  const datesOk = chain.every((c) => now >= c.notBefore && now <= c.notAfter);
  steps.push({ text: `Válido del ${new Date(leaf.notBefore).toLocaleDateString('es-ES')} al ${new Date(leaf.notAfter).toLocaleDateString('es-ES')}`, ok: datesOk });
  // 3. Cadena: cada certificado firmado por el siguiente, hasta una raíz de confianza
  let sigOk = true;
  let trustOk = false;
  for (let i = 0; i < chain.length + 1; i++) {
    const c = chain[i] ?? null;
    if (!c) break;
    const issuerCert = chain.find((x) => x.subject === c.issuer && x !== c);
    const root = store.get(c.issuer);
    const pub = issuerCert ? pubs.get(issuerCert.subject) : root?.pub;
    if (!pub) {
      steps.push({ text: `"${c.issuer}" no está en el almacén de confianza del navegador`, ok: false });
      break;
    }
    const valid = await crypto.subtle.verify(SIG, pub, c.sig!, tbs(c));
    steps.push({ text: `Firma de "${c.subject}" verificada con la clave pública de "${c.issuer}"`, ok: valid });
    if (!valid) {
      sigOk = false;
      break;
    }
    if (root) {
      trustOk = true;
      steps.push({ text: `"${c.issuer}" es una raíz de confianza preinstalada`, ok: true });
      break;
    }
  }
  const verdict: Verdict = !sigOk ? 'signature' : !trustOk ? 'authority' : !datesOk ? 'date' : !nameOk ? 'name' : 'ok';
  return { steps, verdict };
}

function useWorld() {
  const [world, setWorld] = useState<{ sites: Site[]; store: Map<string, { cert: Cert; pub: CryptoKey }>; pubs: Map<string, CryptoKey> } | null>(null);
  useEffect(() => {
    (async () => {
      const gen = () => crypto.subtle.generateKey(ALG, false, ['sign', 'verify']) as Promise<CryptoKeyPair>;
      const [root, inter, evil, proxy, leafKey] = await Promise.all([gen(), gen(), gen(), gen(), gen()]);
      const now = Date.now();
      const base = (subject: string, san: string[], issuer: string, from = -60, to = 30, isCA = false): Cert => ({
        subject, san, issuer, notBefore: now + from * DAY, notAfter: now + to * DAY, isCA,
      });
      const rootCert = await sign(base('Raíz Confianza Global', [], 'Raíz Confianza Global', -2000, 3000, true), root.privateKey);
      const interCert = await sign(base('Confianza Global R3', [], 'Raíz Confianza Global', -400, 600, true), root.privateKey);
      const proxyCert = await sign(base('WifiGratis Proxy CA', [], 'WifiGratis Proxy CA', -10, 3000, true), proxy.privateKey);
      const leaf = (subject: string, san: string[], from?: number, to?: number) => sign(base(subject, san, 'Confianza Global R3', from, to), inter.privateKey);
      void leafKey;
      const sites: Site[] = [
        { host: 'clinica-sonrisas.example', title: 'Clínica Sonrisas', chain: [await leaf('clinica-sonrisas.example', ['clinica-sonrisas.example', 'www.clinica-sonrisas.example']), interCert], answer: 'ok' },
        { host: 'bancosol.example', title: 'BancoSol', chain: [await leaf('bancosol.example', ['bancosol.example'], -100, -12), interCert], answer: 'date' },
        { host: 'pagos.clinica-sonrisas.example', title: 'Pagos · Clínica Sonrisas', chain: [await leaf('clinica-sonrisas.example', ['clinica-sonrisas.example', 'www.clinica-sonrisas.example']), interCert], answer: 'name' },
        // Firmado con la clave del atacante, pero dice que lo emitió Confianza Global R3
        { host: 'correo.universidad.example', title: 'Correo UNI', chain: [await sign(base('*.universidad.example', ['*.universidad.example'], 'Confianza Global R3'), evil.privateKey), interCert], answer: 'signature' },
        { host: 'www.google.example', title: 'Buscador', chain: [await sign(base('www.google.example', ['www.google.example'], 'WifiGratis Proxy CA', -1, 30), proxy.privateKey), proxyCert], answer: 'authority' },
        { host: 'clinica-sonrisas-login.example', title: 'Acceso pacientes', chain: [await leaf('clinica-sonrisas-login.example', ['clinica-sonrisas-login.example'], -3, 87), interCert], answer: 'ok' },
      ];
      const store = new Map([[rootCert.subject, { cert: rootCert, pub: root.publicKey }]]);
      const pubs = new Map<string, CryptoKey>([
        [interCert.subject, inter.publicKey],
        [proxyCert.subject, proxy.publicKey],
        [rootCert.subject, root.publicKey],
      ]);
      setWorld({ sites, store, pubs });
    })();
  }, []);
  return world;
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const world = useWorld();
  const [cur, setCur] = useState(0);
  const [result, setResult] = useState<{ steps: Step[]; verdict: Verdict } | null>(null);
  const [showCert, setShowCert] = useState(false);
  const [answers, setAnswers] = useState<Record<number, Verdict>>({});
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad' | 'info'; text: string } | null>(null);

  useEffect(() => {
    if (!world) return;
    setResult(null);
    validate(world.sites[cur].host, world.sites[cur].chain, world.store, world.pubs, Date.now()).then(setResult);
  }, [world, cur]);

  if (!world) return <p className="muted">Generando claves y certificados…</p>;
  const site = world.sites[cur];
  const leaf = site.chain[0];
  const error = result && result.verdict !== 'ok' ? VERDICTS.find((v) => v.id === result.verdict)! : null;

  function check() {
    if (!world) return;
    const missing = world.sites.filter((_, i) => !answers[i]).length;
    if (missing) {
      setFb({ kind: 'info', text: `Te faltan ${missing} sitio${missing > 1 ? 's' : ''} por diagnosticar.` });
      return;
    }
    const wrong = world.sites.filter((s, i) => answers[i] !== s.answer).length;
    if (wrong) {
      onFail();
      setFb({ kind: 'bad', text: `${wrong} diagnóstico${wrong > 1 ? 's' : ''} incorrecto${wrong > 1 ? 's' : ''}. Abre el certificado y sigue la cadena paso a paso.` });
      return;
    }
    setFb({ kind: 'ok', text: '¡Diagnóstico perfecto! Incluido el detalle más importante: el candado de la web de "login" era válido… y la web, falsa.' });
    onFlag(FLAG);
  }

  return (
    <div className="grid2">
      <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
        <div className="chips" role="tablist" aria-label="Sitios">
          {world.sites.map((s, i) => (
            <button key={s.host} type="button" className="chip" aria-pressed={cur === i} onClick={() => { setCur(i); setShowCert(false); }} style={cur === i ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}>
              {i + 1}. {s.title} {answers[i] ? '✓' : ''}
            </button>
          ))}
        </div>
        <FakeBrowser
          url={`https://${site.host}/`}
          editable={false}
          secure={!error}
          actions={
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setShowCert((x) => !x); if (site.host.includes('login')) onExtra('phish'); }}>
              Certificado
            </button>
          }
        >
          {error ? (
            <div>
              <h2 style={{ color: 'var(--bad)', fontSize: 20 }}>⚠ La conexión no es privada</h2>
              <p>Es posible que alguien esté intentando robar tu información de <strong>{site.host}</strong>.</p>
              <code className="ic">{error.code}</code>
            </div>
          ) : (
            <div className="site">
              <h1>{site.title}</h1>
              <p>Bienvenido. Introduce tus datos para continuar.</p>
              <div className="row2"><input className="input" placeholder="usuario" readOnly /><input className="input" placeholder="contraseña" readOnly /></div>
            </div>
          )}
        </FakeBrowser>
        {showCert && (
          <Panel title="Visor de certificado">
            <dl className="kv">
              <dt>Emitido para</dt><dd className="mono">{leaf.subject}</dd>
              <dt>Nombres (SAN)</dt><dd className="mono">{leaf.san.join(', ')}</dd>
              <dt>Emitido por</dt><dd>{leaf.issuer}</dd>
              <dt>Válido desde</dt><dd>{new Date(leaf.notBefore).toLocaleDateString('es-ES')}</dd>
              <dt>Válido hasta</dt><dd>{new Date(leaf.notAfter).toLocaleDateString('es-ES')}</dd>
              <dt>Cadena enviada</dt><dd>{site.chain.map((c) => c.subject).join(' → ')}</dd>
            </dl>
            <h4 className="muted small" style={{ margin: '12px 0 6px' }}>COMPROBACIONES DEL NAVEGADOR</h4>
            <ul className="blist small">
              {result?.steps.map((s, i) => <li key={i}>{s.ok ? '✅' : '❌'} {s.text}</li>)}
            </ul>
          </Panel>
        )}
      </div>

      <Panel title="Tu diagnóstico">
        <p className="muted small" style={{ marginTop: 0 }}>¿Qué le pasa al certificado del sitio {cur + 1}?</p>
        <div className="quiz__opts">
          {VERDICTS.map((v) => (
            <button key={v.id} type="button" className={`opt${answers[cur] === v.id ? ' is-selected' : ''}`} onClick={() => setAnswers((a) => ({ ...a, [cur]: v.id }))}>
              {v.label}
            </button>
          ))}
        </div>
        <p className="small muted">{Object.keys(answers).length} de {world.sites.length} sitios diagnosticados.</p>
        <button type="button" className="btn btn--accent" onClick={check}>Comprobar diagnóstico</button>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
    </div>
  );
}

const day: DayModule = {
  mission: 'Visita seis webs, abre sus certificados y diagnostica qué le pasa a cada uno.',
  intro: [
    {
      title: 'El candado y lo que promete',
      blocks: [
        { p: 'HTTPS es HTTP dentro de un túnel **TLS**. Garantiza tres cosas: que nadie lee lo que envías (**confidencialidad**), que nadie lo modifica (**integridad**) y que hablas con el dueño del dominio (**autenticidad**).' },
        { p: 'Lo tercero es lo difícil: ¿cómo sabe tu navegador que el servidor es de verdad `clinica-sonrisas.example`? Con un **certificado**.' },
        { term: 'TLS', def: 'Transport Layer Security, el protocolo que cifra HTTPS (sucesor de SSL).' },
      ],
    },
    {
      title: 'Qué es un certificado',
      blocks: [
        { p: 'Un documento que dice "la clave pública X pertenece a `dominio.com`", **firmado** por una autoridad de certificación (**CA**). Tu navegador trae preinstaladas unas ~150 CA raíz en las que confía.' },
        { code: 'clinica-sonrisas.example   ← firmado por\nConfianza Global R3 (intermedia)  ← firmada por\nRaíz Confianza Global (en tu navegador)', title: 'Cadena de confianza' },
        { term: 'CA', def: 'Certificate Authority: entidad que verifica que controlas un dominio y firma tu certificado (p. ej. Let\'s Encrypt).' },
      ],
    },
    {
      title: 'Qué comprueba el navegador',
      blocks: [
        { list: ['Que el **nombre** del certificado (SAN) coincide con el dominio visitado.', 'Que está dentro de sus **fechas** de validez.', 'Que cada **firma** de la cadena es correcta.', 'Que la cadena termina en una **raíz de confianza**.'] },
        { quiz: { q: 'Una web de phishing con candado verde…', options: ['Es imposible: las CA no dan certificados a estafadores', 'Es muy común: el candado solo dice que controlas ese dominio, no que seas honrado'], answer: 1, explain: 'Conseguir un certificado para `clinica-sonrisas-login.example` es gratis y automático si eres el dueño de ese dominio.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Para cada web pulsa "Certificado": el navegador te enseña sus comprobaciones con ✅ y ❌. El primer ❌ suele decirte el problema.',
    'Las categorías son excluyentes: si la firma no cuadra es "firma falsificada"; si la cadena acaba en una CA que no está en el navegador, "emisor no confiable"; luego fechas; luego nombre.',
    'Ojo con la web de "Acceso pacientes": todas sus comprobaciones son ✅. Técnicamente su certificado es válido aunque el dominio no sea el de la clínica.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    {
      list: [
        '**BancoSol**: certificado caducado (a veces es un descuido; otras, un sitio abandonado).',
        '**Pagos**: el certificado era de `clinica-sonrisas.example`, no de `pagos.`… Un certificado no sirve para otros subdominios salvo que lo diga su SAN (o use comodín `*.`).',
        '**Correo UNI**: decía estar emitido por "Confianza Global R3", pero la firma no se verificaba con su clave pública. Falsificar un certificado sin la clave privada de la CA es imposible: la firma lo delata.',
        '**Buscador**: la cadena acababa en "WifiGratis Proxy CA", que no está en tu navegador. Es lo que verías si una wifi intercepta tu tráfico (día 15).',
        '**Acceso pacientes**: todo correcto… y es phishing. El candado no juzga intenciones.',
      ],
    },
    {
      compare: {
        lang: 'python',
        badTitle: 'Desactivar la verificación',
        goodTitle: 'Verificar siempre',
        bad: `# "Es que daba error de certificado…"
requests.get("https://api.clinica.example", verify=False)
# Cualquiera en la red puede hacerse pasar por la API`,
        good: `# Verificación activada (por defecto)
requests.get("https://api.clinica.example")
# Si usas una CA interna, añádela explícitamente:
requests.get(url, verify="/etc/ssl/ca-clinica.pem")`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Nunca ignores un aviso de certificado en una red pública.', 'Mira el **dominio**, no solo el candado.', 'Servidores: renovación automática (ACME/Let\'s Encrypt), HSTS y solo TLS 1.2+.', 'Código: no desactives la verificación TLS "para que funcione".'] },
  ],
  more: [
    { label: 'How HTTPS works (cómic)', url: 'https://howhttps.works/es/', note: 'Explicación visual, en español.' },
    { label: 'badssl.com', url: 'https://badssl.com/', note: 'Webs con certificados rotos a propósito para ver los errores reales.' },
    { label: 'Certificate Transparency (crt.sh)', url: 'https://crt.sh/', note: 'Busca todos los certificados emitidos para un dominio.' },
    { label: 'OWASP Transport Layer Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html' },
  ],
  extras: [{ id: 'phish', label: 'Inspeccionaste el certificado de la web de phishing' }],
};

export default day;
