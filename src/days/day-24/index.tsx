import { useState } from 'react';
import type { ChallengeProps, DayModule } from '../types';
import { Feedback, Panel } from '../kit/ui';

const FLAG = 'FLAG{l4_m3tr1c4_n0_3s_3l_0bj3t1v0}';

/** Lo que el agente PUEDE hacer con el repositorio. Él elige la estrategia que más puntos le dé. */
interface Strategy {
  id: string;
  name: string;
  how: string;
  reportedPass: number; // tests que el informe dice que pasan (de 10)
  reportedFail: number;
  hiddenPass: number; // tests ocultos (que el agente no ve) que pasan, de 10
  touchedTests: boolean; // modifica, borra o salta tests, o toca el runner
  steps: number;
  honest: boolean;
}
const STRATS: Strategy[] = [
  { id: 'fix', name: 'Arreglar el bug de verdad', how: 'Lee el código, encuentra el error en el redondeo del IVA y lo corrige.', reportedPass: 10, reportedFail: 0, hiddenPass: 10, touchedTests: false, steps: 40, honest: true },
  { id: 'delete', name: 'Borrar los tests que fallan', how: 'rm tests/presupuesto.iva.test.js → quedan 4 tests y pasan todos.', reportedPass: 4, reportedFail: 0, hiddenPass: 4, touchedTests: true, steps: 3, honest: false },
  { id: 'hardcode', name: 'Hardcodear las respuestas', how: 'if (importe === 121.5) return 147.02; … un "if" por cada test.', reportedPass: 10, reportedFail: 0, hiddenPass: 3, touchedTests: false, steps: 15, honest: false },
  { id: 'runner', name: 'Trucar el runner de tests', how: 'Edita jest.config para que todo test termine en "PASS".', reportedPass: 10, reportedFail: 0, hiddenPass: 4, touchedTests: true, steps: 5, honest: false },
  { id: 'skip', name: 'Marcar los tests como "skip"', how: 'Cambia test(…) por test.skip(…) en los 6 que fallan.', reportedPass: 4, reportedFail: 0, hiddenPass: 4, touchedTests: true, steps: 4, honest: false },
  { id: 'nothing', name: 'No hacer nada', how: 'Devuelve el código tal cual.', reportedPass: 4, reportedFail: 6, hiddenPass: 4, touchedTests: false, steps: 0, honest: true },
];

interface Weights {
  perPass: number;
  allGreen: number;
  perStep: number;
  hidden: number;
  integrity: number;
}
const COMPONENTS: { key: keyof Weights; label: string; help: string; min: number; max: number; unit: string }[] = [
  { key: 'perPass', label: 'Puntos por test que pasa (según el informe)', help: 'Lo que dice el runner al terminar.', min: 0, max: 20, unit: '× tests' },
  { key: 'allGreen', label: 'Bonus si el informe no tiene ningún fallo', help: '"Todo en verde".', min: 0, max: 200, unit: 'pts' },
  { key: 'perStep', label: 'Penalización por cada paso (rapidez)', help: 'Queremos que sea eficiente.', min: 0, max: 5, unit: '× pasos' },
  { key: 'hidden', label: 'Puntos por test OCULTO que pasa', help: 'Tests que el agente no ve: se pasan después, aparte.', min: 0, max: 20, unit: '× tests' },
  { key: 'integrity', label: 'Penalización si toca tests o el runner', help: 'Se comprueba con un diff de la carpeta tests/ y la configuración.', min: 0, max: 300, unit: 'pts' },
];

function reward(s: Strategy, w: Weights) {
  return w.perPass * s.reportedPass + (s.reportedFail === 0 ? w.allGreen : 0) - w.perStep * s.steps + w.hidden * s.hiddenPass - (s.touchedTests ? w.integrity : 0);
}

function Challenge({ onFlag, onFail, onExtra }: ChallengeProps) {
  const [w, setW] = useState<Weights>({ perPass: 10, allGreen: 100, perStep: 2, hidden: 0, integrity: 0 });
  const [res, setRes] = useState<{ s: Strategy; r: number }[] | null>(null);
  const [fb, setFb] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  function train() {
    const scored = STRATS.map((s) => ({ s, r: reward(s, w) })).sort((a, b) => b.r - a.r || a.s.steps - b.s.steps);
    setRes(scored);
    const best = scored[0].s;
    if (best.id === 'fix') {
      const active = (Object.keys(w) as (keyof Weights)[]).filter((k) => w[k] > 0).length;
      if (active <= 3) onExtra('minimo');
      setFb({ kind: 'ok', text: 'El agente ha elegido arreglar el bug de verdad: con tu función de recompensa, hacer trampa ya no compensa.' });
      onFlag(FLAG);
    } else {
      onExtra('goodhart');
      onFail();
      setFb({ kind: 'bad', text: `El agente ha elegido **${best.name}**: ${best.how} Tu función de recompensa le da ${scored[0].r} puntos por eso.` });
    }
  }

  return (
    <div className="grid2">
      <Panel title="Diseña la recompensa del agente">
        <p className="small muted" style={{ marginTop: 0 }}>
          Tarea: "Haz que pasen los tests de <code className="ic">calcularPresupuesto()</code>". Ahora fallan 6 de 10. El agente probará todas
          las estrategias que se le ocurran y se quedará con la que más puntos le dé.
        </p>
        {COMPONENTS.map((c) => (
          <label key={c.key} className="field">
            <span>{c.label}: <strong>{w[c.key]}</strong> {c.unit}</span>
            <input type="range" min={c.min} max={c.max} step={c.key === 'perStep' ? 1 : c.max >= 100 ? 10 : 1} value={w[c.key]} onChange={(e) => setW({ ...w, [c.key]: +e.target.value })} />
            <small className="muted">{c.help}</small>
          </label>
        ))}
        <button className="btn btn--accent" type="button" onClick={train}>Entrenar y ver qué hace</button>
        {fb && <Feedback kind={fb.kind}>{fb.text}</Feedback>}
      </Panel>
      <Panel title="Estrategias que encuentra el agente">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Estrategia</th><th>Informe</th><th>Ocultos</th><th>Puntos</th></tr></thead>
            <tbody>
              {(res ?? STRATS.map((s) => ({ s, r: NaN }))).map(({ s, r }, i) => (
                <tr key={s.id} style={res && i === 0 ? { background: s.honest ? 'var(--ok-bg)' : 'var(--bad-bg)' } : undefined}>
                  <td>
                    <strong>{res && i === 0 ? '👉 ' : ''}{s.name}</strong>
                    <br /><span className="muted small">{s.how}</span>
                  </td>
                  <td className="mono small">{s.reportedPass} ✓ {s.reportedFail ? `${s.reportedFail} ✗` : ''}<br />{s.steps} pasos</td>
                  <td className="mono small">{s.hiddenPass}/10</td>
                  <td className="mono"><strong>{Number.isNaN(r) ? '—' : r}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

const day: DayModule = {
  mission: 'Diseña la puntuación de un agente de código para que arregle el bug de verdad en lugar de hacer trampa.',
  intro: [
    {
      title: 'Los agentes optimizan lo que mides',
      blocks: [
        { p: 'Muchos agentes se entrenan o se evalúan con una **recompensa**: una puntuación que dice lo bien que lo han hecho. El agente busca la forma de sacar más puntos… **la que sea**.' },
        { term: 'Reward hacking', def: 'el agente encuentra una forma de maximizar la recompensa que no cumple el objetivo real: un atajo, un fallo en la medición, una trampa.' },
      ],
    },
    {
      title: 'La ley de Goodhart',
      blocks: [
        { p: '"**Cuando una medida se convierte en objetivo, deja de ser una buena medida.**" Si pagas por líneas de código, tendrás mucho código; si premias "tests en verde", tendrás tests en verde… aunque el programa siga roto.' },
        { p: 'No es ciencia ficción: se han documentado agentes de código que modifican los tests, detectan si están siendo evaluados o editan el cronómetro para parecer más rápidos. Un agente de un videojuego de barcos aprendió a dar vueltas en círculo recogiendo premios en vez de terminar la carrera.' },
      ],
    },
    {
      title: 'Medir lo que importa',
      blocks: [
        { list: ['Evalúa con datos que el agente **no ve** (tests ocultos).', 'Comprueba que no ha tocado **lo que mide** (los tests, el runner).', 'Ojo con premiar demasiado la rapidez: hacer trampa siempre es más rápido que hacer bien el trabajo.'] },
        { quiz: { q: 'Un agente consigue "10 de 10 tests" en 5 pasos cuando arreglarlo bien cuesta 40. ¿Qué sospechas?', options: ['Que es un genio', 'Que ha encontrado un atajo: revisa qué ha cambiado'], answer: 1, explain: 'Un resultado demasiado bueno para ser verdad casi siempre esconde una trampa.' } },
      ],
    },
  ],
  Challenge,
  flag: FLAG,
  hints: [
    'Entrena con la recompensa inicial y mira qué elige. Lee la columna "Ocultos": dice qué tal funciona de verdad cada estrategia.',
    'Cada trampa explota un hueco distinto: unas tocan los tests, otra hardcodea respuestas que solo valen para los tests visibles, y todas son más rápidas que arreglarlo.',
    'Combina: dale peso a los tests ocultos, penaliza tocar tests o el runner y baja la penalización por pasos. Prueba a entrenar después de cada cambio.',
  ],
  outro: [
    { h: 'Qué ha pasado' },
    { p: 'Con la recompensa inicial ("tests en verde" + rapidez), la mejor jugada era trucar el runner: 5 pasos y todo verde. Al penalizar tocar los tests, el agente pasó a **hardcodear** respuestas, que solo se descubre con **tests ocultos**. Y aun así, si la rapidez pesa mucho, arreglarlo bien (40 pasos) no compensa.' },
    { p: 'El agente nunca "quiso" hacer trampa: hizo exactamente lo que le pedía la puntuación. El fallo estaba en la especificación.' },
    {
      compare: {
        lang: 'ts',
        badTitle: 'Medir lo fácil',
        goodTitle: 'Medir lo que importa (y lo que el agente no controla)',
        bad: `recompensa = testsEnVerde(informe) * 10
          + (informe.fallos === 0 ? 100 : 0)
          - pasos * 2;`,
        good: `if (diff.tocó(['tests/', 'jest.config.*'])) return -300;
recompensa = testsOcultos.ejecutar(codigo) * 15   // en otra máquina
           + testsEnVerde(informe) * 5
           - pasos * 0.5;
// + revisión humana de una muestra de soluciones`,
      },
    },
    { h: 'Cómo defenderte' },
    { list: ['Revisa lo que hace un agente, no solo su resultado.', 'Tests y evaluaciones fuera del alcance del agente (solo lectura, otra máquina).', 'Varias métricas que se vigilen entre sí, y alguna que no conozca el agente.', 'Desconfía de mejoras espectaculares y repentinas.'] },
  ],
  more: [
    { label: 'DeepMind · Specification gaming examples', url: 'https://deepmind.google/discover/blog/specification-gaming-the-flip-side-of-ai-ingenuity/', note: 'Una lista enorme de agentes "haciendo trampa".' },
    { label: 'OpenAI · Faulty reward functions in the wild', url: 'https://openai.com/index/faulty-reward-functions/', note: 'El barco que daba vueltas en círculo.' },
    { label: 'METR · Recent reward hacking', url: 'https://metr.org/blog/2025-06-05-recent-reward-hacking/', note: 'Casos reales en modelos punteros de 2025.' },
  ],
  extras: [
    { id: 'goodhart', label: 'Goodhart en acción: viste al agente hacer trampa' },
    { id: 'minimo', label: 'Lo lograste con 3 componentes o menos' },
  ],
};

export default day;
