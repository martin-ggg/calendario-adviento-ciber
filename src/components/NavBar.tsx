import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';

/** Barra fija de cristal. Con `back`, muestra "‹ Calendario" en lugar de la marca. */
export function NavBar({ back = false }: { back?: boolean }) {
  return (
    <header className="navbar">
      {back ? (
        <Link to="/" className="pill pill--accent">
          <Icon name="back" size={22} strokeWidth={2.4} /> Calendario
        </Link>
      ) : (
        <Link to="/" className="navbar__brand" aria-label="Ciber Adviento, inicio">
          <Icon name="gift" size={20} strokeWidth={2.2} /> Ciber Adviento
        </Link>
      )}
      <div className="navbar__actions">
        <Link to="/regalo" className="icon-btn" aria-label="Regalo final" title="Regalo final">
          <Icon name="gift" size={19} />
        </Link>
        <ThemeToggle />
        <Link to="/ajustes" className="icon-btn" aria-label="Ajustes" title="Ajustes">
          <Icon name="gear" size={19} />
        </Link>
      </div>
    </header>
  );
}
