import { NavBar } from '../components/NavBar';

export function GiftPage() {
  return (
    <>
      <NavBar back />
      <main className="page">
        <h1 className="page-title display" style={{ marginBottom: 12 }}>Regalo final</h1>
        <p style={{ color: 'var(--text-2)', margin: '0 0 28px', fontSize: 19 }}>Se desbloquea al completar los 25 días.</p>

        <div className="gift-grid">
          <section className="card" aria-labelledby="g-info">
            <h2 id="g-info">Infografía</h2>
            <p className="card__hint">Los 25 temas con su icono, frase clave y cómo defenderse. Descargable en PDF o PNG.</p>
            <div className="placeholder placeholder--tall">Próximamente</div>
          </section>
          <section className="card" aria-labelledby="g-wrap">
            <h2 id="g-wrap">Wrapped y diploma</h2>
            <p className="card__hint">Tus estadísticas, logros, perfil final y diploma personalizado.</p>
            <div className="placeholder placeholder--tall">Próximamente</div>
          </section>
        </div>
      </main>
    </>
  );
}
