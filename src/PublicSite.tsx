import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { MapPin, X } from 'lucide-react';
import { Logo } from '@/components/BrandLogo';
import {
  IconHome,
  IconPhotoStack,
  IconPinPhone,
} from '@/icons';
import { subscribeClasses } from '@/lib/school';
import type { ClassInfo } from '@/types';
import './public.css';

const heroImage = '/1797890138954.jpg';

/** Pages du site : le menu ne contient que des pages, jamais d’ancres internes. */
const PAGES: Array<{ to: string; label: string; Icon: ComponentType<{ size?: number }> }> = [
  { to: '/', label: 'Accueil', Icon: IconHome },
  { to: '/galerie', label: 'Galerie', Icon: IconPhotoStack },
  { to: '/contact', label: 'Contact', Icon: IconPinPhone },
];

function levelLabel(level: number): string {
  if (level === 2) return 'Seconde · Série S';
  if (level === 1) return 'Première · Série S';
  if (level === 0) return 'Terminale · Série S';
  return 'Série S';
}

export function PublicLayout({ onSignIn, children }: { onSignIn: () => void; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (): void => setMenuOpen(false);

  /* Verrouille le défilement du fond + gestion clavier quand le menu est ouvert. */
  useEffect(() => {
    if (!menuOpen) return;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        burgerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="pv">
      <a className="pv-skip" href="#contenu">Aller au contenu principal</a>

      <header className="pv-header">
        <div className="pv-header-inner">
          <Link className="pv-brand" to="/" onClick={closeMenu} aria-label="CSSE Sada Tamimou Wane, retour à l’accueil">
            <Logo size={44} />
            <span className="pv-brand-text">
              <strong>CSSE Sada Tamimou Wane</strong>
              <small>Lycée scientifique d’excellence</small>
            </span>
          </Link>

          <nav className="pv-nav" aria-label="Pages du site">
            {PAGES.map((page) => (
              <NavLink
                key={page.to}
                to={page.to}
                end={page.to === '/'}
                className="pv-nav-link"
                onClick={closeMenu}
              >
                <span className="pv-nav-icon" aria-hidden="true"><page.Icon size={17} /></span>
                {page.label}
              </NavLink>
            ))}
          </nav>

          <div className="pv-header-actions">
            <button className="pv-btn pv-btn--navy pv-btn--sm" type="button" onClick={onSignIn}>
              Mon espace
            </button>
            <button
              ref={burgerRef}
              className="pv-burger"
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={menuOpen}
              aria-controls="pv-menu-mobile"
            >
              <span className="pv-burger-lines" aria-hidden="true"><span /><span /><span /></span>
            </button>
          </div>
        </div>
      </header>

      {/* Menu mobile : uniquement les pages du site et l’accès à l’espace privé. */}
      {menuOpen ? (
        <div className="pv-drawer" id="pv-menu-mobile" role="dialog" aria-modal="true" aria-label="Menu de navigation">
          <div className="pv-drawer-top">
            <Link className="pv-brand pv-brand--drawer" to="/" onClick={closeMenu}>
              <Logo size={40} />
              <span className="pv-brand-text">
                <strong>CSSE Sada Tamimou Wane</strong>
                <small>Lycée scientifique d’excellence</small>
              </span>
            </Link>
            <button ref={closeRef} className="pv-drawer-close" type="button" onClick={closeMenu} aria-label="Fermer le menu">
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <nav className="pv-drawer-nav" aria-label="Pages du site">
            {PAGES.map((page) => (
              <NavLink
                key={page.to}
                to={page.to}
                end={page.to === '/'}
                className="pv-drawer-link"
                onClick={closeMenu}
              >
                <span className="pv-drawer-icon" aria-hidden="true"><page.Icon size={22} /></span>
                <span className="pv-drawer-label">{page.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="pv-drawer-foot">
            <button
              className="pv-btn pv-btn--gold pv-btn--block"
              type="button"
              onClick={() => { closeMenu(); onSignIn(); }}
            >
              Accéder à mon espace
            </button>
            <p className="pv-drawer-hint">
              Élèves, professeurs et administration se connectent avec les identifiants
              remis par le lycée.
            </p>
          </div>
        </div>
      ) : null}

      {children}

      <footer className="pv-footer">
        <div className="pv-container pv-footer-grid">
          <div className="pv-footer-brand">
            <div className="pv-footer-logo">
              <Logo size={48} />
              <div>
                <strong>CSSE Sada Tamimou Wane</strong>
                <small>Lycée scientifique d’excellence</small>
              </div>
            </div>
            <p>
              Lycée privé à Mbour. Classes de la Seconde S à la Terminale S,
              préparation au baccalauréat série S.
            </p>
            <p className="pv-footer-place">
              <MapPin size={15} aria-hidden="true" /> Mbour, Sénégal
            </p>
          </div>

          <nav className="pv-footer-col" aria-label="Pages du site (pied de page)">
            <h2>Pages</h2>
            <ul>
              {PAGES.map((page) => (
                <li key={page.to}>
                  <Link to={page.to}>{page.label}</Link>
                </li>
              ))}
              <li><button type="button" onClick={onSignIn}>Mon espace</button></li>
            </ul>
          </nav>

          <div className="pv-footer-col">
            <h2>L’établissement</h2>
            <ul>
              <li><Link to="/contact">Nous contacter</Link></li>
              <li><Link to="/galerie">La galerie</Link></li>
              <li><Link to="/#formations">Nos classes</Link></li>
              <li><Link to="/#actualites">Les actualités</Link></li>
            </ul>
          </div>
        </div>
        <div className="pv-footer-bar">
          <div className="pv-container pv-footer-bar-inner">
            <span>© {new Date().getFullYear()} CSSE Sada Tamimou Wane, Mbour, Sénégal</span>
            <button type="button" onClick={onSignIn}>Espace privé</button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function PublicSite({ onSignIn }: { onSignIn: () => void }) {
  const [classes, setClasses] = useState<ClassInfo[] | null>(null);

  useEffect(() => {
    return subscribeClasses(
      (list) => setClasses(list),
      () => setClasses([]),
    );
  }, []);

  return (
    <PublicLayout onSignIn={onSignIn}>
      <main className="pv-main" id="contenu">

        {/* Héros : une photo de l’établissement, un titre factuel, deux actions. */}
        <section className="pv-hero" aria-label="Présentation du lycée">
          <img className="pv-hero-media" src={heroImage} alt="Élèves du CSSE Sada Tamimou Wane à Mbour" />
          <div className="pv-hero-scrim" aria-hidden="true" />
          <div className="pv-container pv-hero-inner">
            <h1 className="pv-title">Un lycée privé scientifique à Mbour</h1>
            <p className="pv-lead">
              Le CSSE Sada Tamimou Wane prépare au baccalauréat série S, de la
              Seconde S à la Terminale S. Les effectifs par classe sont contenus
              et les professeurs suivent leurs classes toute l’année.
            </p>
            <div className="pv-hero-actions">
              <a className="pv-btn pv-btn--gold" href="#formations">Nos classes</a>
              <Link className="pv-btn pv-btn--ghost" to="/contact">Nous contacter</Link>
            </div>
          </div>
        </section>

        {/* L’établissement : texte factuel + encadré « En bref ». */}
        <section className="pv-section" id="a-propos">
          <div className="pv-container">
            <div className="pv-about-grid">
              <div className="pv-about-copy">
                <h2 className="pv-h2">L’établissement</h2>
                <p>
                  Le CSSE Sada Tamimou Wane est un lycée privé de Mbour. Il accueille
                  uniquement des classes scientifiques, de la Seconde S à la Terminale S.
                </p>
                <p>
                  Les effectifs sont contenus. Les professeurs suivent leurs classes sur
                  l’année entière, jusqu’au baccalauréat.
                </p>
              </div>
              <div className="pv-facts">
                <h3>En bref</h3>
                <ul>
                  <li>
                    {classes && classes.length > 0
                      ? `${classes.length} classe${classes.length > 1 ? 's' : ''} scientifique${classes.length > 1 ? 's' : ''} de la Seconde S à la Terminale S.`
                      : 'Classes scientifiques de la Seconde S à la Terminale S.'}
                  </li>
                  <li>Effectifs contenus par classe.</li>
                  <li>L’année scolaire se déroule sans interruption.</li>
                  <li>Préparation au baccalauréat série S.</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Les classes, synchronisées en temps réel depuis la base de données. */}
        <section className="pv-section pv-section--navy" id="formations">
          <div className="pv-container">
            <h2 className="pv-h2">Nos classes</h2>
            <p className="pv-section-sub">
              {classes === null
                ? 'Chargement des classes…'
                : classes.length > 0
                  ? `${classes.length} classe${classes.length > 1 ? 's' : ''} préparent au baccalauréat série S.`
                  : 'Aucune classe publiée pour le moment.'}
            </p>
            {classes && classes.length > 0 ? (
              <ol className="pv-level-list">
                {classes.map((cls) => (
                  <li className="pv-level-row" key={cls.id}>
                    <strong>{cls.name}</strong>
                    <span className="pv-level-note">{levelLabel(cls.level)}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </section>

        {/* Actualités : état vide honnête en attendant les annonces. */}
        <section className="pv-section" id="actualites">
          <div className="pv-container">
            <h2 className="pv-h2">Actualités</h2>
            <div className="pv-notice">
              <p>
                Aucune actualité publiée pour le moment. Les annonces de l’établissement
                (rentrée, compositions, résultats) paraîtront ici.
              </p>
            </div>
          </div>
        </section>

        {/* Contact / visite. */}
        <section className="pv-section pv-section--tight" aria-label="Contacter le lycée">
          <div className="pv-container">
            <div className="pv-cta">
              <h2 className="pv-cta-title">Visiter le lycée</h2>
              <p>Pour organiser une visite ou poser une question, écrivez à l’administration.</p>
              <div className="pv-cta-actions">
                <Link className="pv-btn pv-btn--gold" to="/contact">Nous contacter</Link>
                <Link className="pv-btn pv-btn--ghost" to="/galerie">Voir la galerie</Link>
              </div>
            </div>
          </div>
        </section>

      </main>
    </PublicLayout>
  );
}
