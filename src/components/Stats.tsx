import { Icon } from './Icon';
import { useSettings } from '../lib/settings';
import { TOTAL_DAYS } from '../lib/calendar';

/** Un día está completado cuando se ha capturado su flag. Solo contamos días completados. */
export function Stats() {
  const { doorState } = useSettings();

  const states = Array.from({ length: TOTAL_DAYS }, (_, i) => doorState(i + 1));
  const done = states.filter((s) => s === 'done').length;
  const next = states.findIndex((s) => s !== 'done') + 1; // 0 si están todos

  return (
    <div className="stats">
      <div className="stat">
        <span className="stat__label"><Icon name="flag" size={15} /> Completados</span>
        <span className="stat__value">{done}<small>/{TOTAL_DAYS}</small></span>
      </div>
      <div className="stat">
        <span className="stat__label"><Icon name="snow" size={15} /> {next ? 'Siguiente' : 'Calendario'}</span>
        <span className="stat__value">{next ? <>Día {next}</> : 'Completo'}</span>
      </div>
      <div className="stat stat--wide">
        <span className="stat__label">Progreso · {done} de {TOTAL_DAYS}</span>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={TOTAL_DAYS} aria-valuenow={done} aria-label="Días completados">
          {states.map((s, i) => (
            <i key={i} className={s === 'done' ? 'on' : ''} />
          ))}
        </div>
      </div>
    </div>
  );
}
