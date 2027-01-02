import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowRight,
  FlaskConical,
  GraduationCap,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Logo } from '@/components/BrandLogo';
import {
  IconHome,
  IconPhotoStack,
  IconPinPhone,
} from '@/icons';
import './public.css';

const heroImage = '/hero-960.webp';

const PAGES: Array<{ to: string; label: string; Icon: ComponentType<{ size?: number }> }> = [
  { to: '/', label: 'Accueil', Icon: IconHome },
  { to: '/galerie', label: 'Galerie', Icon: IconPhotoStack },
  { to: '/contact', label: 'Contact', Icon: IconPinPhone },
];

type TabKey = 'lycee' | 'college' | 'atouts';

interface TabContent {
  id: TabKey;
  tabLabel: string;
  tabSub: string;
  eyebrow: string;
  headline: string;
  summary: string;
  points: Array<{ title: string; detail: string }>;
  ctaLabel: string;
}

const TABS: Record<TabKey, TabContent> = {
  lycee: {
    id: 'lycee',
    tabLabel: 'Lycée Scientifique',
    tabSub: 'Séries S uniquement',
    eyebrow: 'Lycée · Uniquement classes scientifiques',
    headline: 'Un lycée 100 % scientifique pour viser l’excellence au Bac S.',
    summary:
      'Nous accueillons exclusivement des séries scientifiques au lycée. Toute l’équipe pédagogique et nos ressources convergent vers la réussite en Mathématiques, Physique-Chimie et SVT.',
    points: [
      {
        title: 'Classes exclusivement scientifiques',
        detail: 'Parcours dédié de la Seconde S à la Terminale S avec un rythme soutenu et méthodique.',
      },
      {
        title: 'Double voie Cours & Avancé',
        detail: 'Maîtrise solide du tronc commun et approfondissement ciblé sur les sujets de synthèse.',
      },
      {
        title: 'Continuité totale des cours',
        detail: 'Des professeurs stables suivent leurs classes d’octobre aux examens, sans interruption.',
      },
    ],
    ctaLabel: 'Inscrire au lycée scientifique',
  },
  college: {
    id: 'college',
    tabLabel: 'Collège',
    tabSub: 'De la 6e à la 3e',
    eyebrow: 'Collège · De la 6e à la 3e',
    headline: 'Construire des bases solides de la 6e à la 3e jusqu’au BFEM.',
    summary:
      'Le collège consolide le raisonnement logique, l’expression et la rigueur scientifique dès la 6e afin que chaque élève aborde la 3e et le lycée scientifique avec assurance.',
    points: [
      {
        title: 'Cycle complet de la 6e à la 3e',
        detail: 'Programmes officiels achevés dans les temps avec évaluations régulières.',
      },
      {
        title: 'Culture scientifique précoce',
        detail: 'Accent fort sur les mathématiques, les sciences et la méthode de travail personnelle.',
      },
      {
        title: 'Préparation méthodique au BFEM',
        detail: 'Entraînements encadrés et accompagnement individuel tout au long de l’année.',
      },
    ],
    ctaLabel: 'Inscrire au collège (6e–3e)',
  },
  atouts: {
    id: 'atouts',
    tabLabel: 'Nos atouts',
    tabSub: 'Suivi & plateforme',
    eyebrow: 'Pourquoi choisir le CSSE Sada Tamimou Wane',
    headline: 'Un encadrement exigeant, stable et connecté aux familles.',
    summary:
      'À Mbour, l’établissement associe discipline bienveillante, effectifs maîtrisés et outils numériques modernes pour ne laisser aucun élève décrocher.',
    points: [
      {
        title: 'Effectifs maîtrisés par classe',
        detail: 'Chaque élève est connu, suivi et accompagné dans ses progrès comme dans ses difficultés.',
      },
      {
        title: 'Plateforme numérique complète',
        detail: 'Cours classés par programme officiel, quiz d’entraînement, rendus corrigés et messagerie.',
      },
      {
        title: 'Zéro rupture pédagogique',
        detail: 'Une organisation stricte garantit l’achèvement intégral des programmes chaque année.',
      },
    ],
    ctaLabel: 'Prendre rendez-vous',
  },
};

export function PublicLayout({ onSignIn, children }: { onSignIn: () => void; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (): void => setMenuOpen(false);

  useEffect(() => {
    const onScroll = (): void => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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

      <header className={`pv-header${scrolled ? ' is-scrolled' : ''}`}>
        <div className="pv-header-inner">
          <Link className="pv-brand" to="/" onClick={closeMenu} aria-label="CSSE Sada Tamimou Wane, retour à l’accueil">
            <Logo size={38} />
            <span className="pv-brand-text">
              <strong>CSSE Sada Tamimou Wane</strong>
              <small>Collège (6e–3e) · Lycée Scientifique</small>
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
                <span className="pv-nav-icon" aria-hidden="true"><page.Icon size={16} /></span>
                {page.label}
              </NavLink>
            ))}
          </nav>

          <div className="pv-header-actions">
            <button className="pv-btn pv-btn--emerald pv-btn--sm" type="button" onClick={onSignIn}>
              Mon espace
            </button>
            <button
              ref={burgerRef}
              className={`pv-burger${menuOpen ? ' is-open' : ''}`}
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

      {menuOpen ? (
        <div className="pv-drawer" id="pv-menu-mobile" role="dialog" aria-modal="true" aria-label="Menu de navigation">
          <div className="pv-drawer-top">
            <Link className="pv-brand pv-brand--drawer" to="/" onClick={closeMenu}>
              <Logo size={36} />
              <span className="pv-brand-text">
                <strong>CSSE Sada Tamimou Wane</strong>
                <small>Collège · Lycée Scientifique</small>
              </span>
            </Link>
            <button ref={closeRef} className="pv-drawer-close" type="button" onClick={closeMenu} aria-label="Fermer le menu">
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <nav className="pv-drawer-nav" aria-label="Pages du site">
            {PAGES.map((page, index) => (
              <NavLink
                key={page.to}
                to={page.to}
                end={page.to === '/'}
                className="pv-drawer-link"
                style={{ animationDelay: `${50 + index * 45}ms` }}
                onClick={closeMenu}
              >
                <span className="pv-drawer-icon" aria-hidden="true"><page.Icon size={19} /></span>
                <span className="pv-drawer-label">{page.label}</span>
                <ArrowRight size={16} className="pv-drawer-arrow" aria-hidden="true" />
              </NavLink>
            ))}
          </nav>

          <div className="pv-drawer-foot">
            <button
              className="pv-btn pv-btn--emerald pv-btn--block"
              type="button"
              onClick={() => { closeMenu(); onSignIn(); }}
            >
              Accéder à mon espace
            </button>
            <Link className="pv-btn pv-btn--outline-dark pv-btn--block" to="/contact" onClick={closeMenu}>
              Demander une inscription
            </Link>
          </div>
        </div>
      ) : null}

      {children}

      <footer className="pv-footer">
        <div className="pv-container pv-footer-compact">
          <div className="pv-footer-brand">
            <Logo size={38} />
            <div>
              <strong>CSSE Sada Tamimou Wane</strong>
              <span>
                <MapPin size={13} aria-hidden="true" /> Mbour, Sénégal · Collège (6e à 3e) &amp; Lycée Scientifique
              </span>
            </div>
          </div>

          <nav className="pv-footer-links" aria-label="Pied de page">
            {PAGES.map((page) => (
              <Link key={page.to} to={page.to}>{page.label}</Link>
            ))}
            <button type="button" onClick={onSignIn}>Mon espace</button>
          </nav>
        </div>
        <div className="pv-footer-bar">
          <div className="pv-container pv-footer-bar-inner">
            <span>© {new Date().getFullYear()} CSSE Sada Tamimou Wane</span>
            <span>Mbour, Sénégal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function PublicSite({ onSignIn }: { onSignIn: () => void }) {
  const [activeTab, setActiveTab] = useState<TabKey>('lycee');
  const current = TABS[activeTab];

  return (
    <PublicLayout onSignIn={onSignIn}>
      <main className="pv-main" id="contenu">

        {/* 1. Héros compact & percutant (assorti à l'écran de connexion) */}
        <section className="pv-hero" aria-label="Présentation de l’établissement">
          <img
            className="pv-hero-media"
            src={heroImage}
            alt="Élèves et campus du CSSE Sada Tamimou Wane à Mbour"
            loading="eager"
            decoding="async"
            referrerPolicy="no-referrer"
          />
          <div className="pv-hero-scrim" aria-hidden="true" />

          <div className="pv-container pv-hero-inner">
            <p className="pv-hero-kicker pv-stagger-1">
              Mbour, Sénégal · Collège (6e à 3e) &amp; Lycée Scientifique
            </p>
            <h1 className="pv-title pv-stagger-2">
              L’exigence scientifique, de la 6e au Bac&nbsp;S.
            </h1>
            <p className="pv-lead pv-stagger-3">
              Collège complet de la 6e à la 3e et lycée exclusivement scientifique.
              Cours continus toute l’année, effectifs maîtrisés et plateforme numérique dédiée.
            </p>

            <div className="pv-hero-actions pv-stagger-4">
              <Link className="pv-btn pv-btn--emerald-glow" to="/contact">
                Demander une inscription <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <button className="pv-btn pv-btn--ghost" type="button" onClick={onSignIn}>
                Mon espace
              </button>
            </div>

            <div className="pv-hero-proof pv-stagger-5" aria-label="Repères clés">
              <div className="pv-proof-item">
                <strong>Collège · 6e à 3e</strong>
                <span>Bases solides &amp; BFEM</span>
              </div>
              <div className="pv-proof-item">
                <strong>Lycée · 100 % Scientifique</strong>
                <span>Séries S uniquement</span>
              </div>
              <div className="pv-proof-item">
                <strong>Année sans rupture</strong>
                <span>Cours &amp; suivi continus</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Section unique interactive : Parcours & Engagements + CTA d'inscription */}
        <section className="pv-section pv-sheet-lead" id="parcours">
          <div className="pv-container">
            <div className="pv-cycle-switcher" role="tablist" aria-label="Découvrir nos cycles et atouts">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'lycee'}
                className={`pv-cycle-tab${activeTab === 'lycee' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('lycee')}
              >
                <FlaskConical size={17} aria-hidden="true" />
                <span>
                  <strong>{TABS.lycee.tabLabel}</strong>
                  <small>{TABS.lycee.tabSub}</small>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'college'}
                className={`pv-cycle-tab${activeTab === 'college' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('college')}
              >
                <GraduationCap size={17} aria-hidden="true" />
                <span>
                  <strong>{TABS.college.tabLabel}</strong>
                  <small>{TABS.college.tabSub}</small>
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'atouts'}
                className={`pv-cycle-tab${activeTab === 'atouts' ? ' is-active' : ''}`}
                onClick={() => setActiveTab('atouts')}
              >
                <ShieldCheck size={17} aria-hidden="true" />
                <span>
                  <strong>{TABS.atouts.tabLabel}</strong>
                  <small>{TABS.atouts.tabSub}</small>
                </span>
              </button>
            </div>

            <div key={current.id} className="pv-cycle-stage" role="tabpanel">
              <div className="pv-cycle-intro">
                <span className="pv-cycle-meta">{current.eyebrow}</span>
                <h2 className="pv-h2">{current.headline}</h2>
                <p>{current.summary}</p>
                <div className="pv-cycle-actions">
                  <Link className="pv-btn pv-btn--emerald" to="/contact">
                    {current.ctaLabel} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link className="pv-btn pv-btn--outline-dark" to="/galerie">
                    Voir la galerie
                  </Link>
                </div>
              </div>

              <div className="pv-cycle-pillars">
                {current.points.map((point, idx) => (
                  <article className="pv-pillar-card" key={point.title}>
                    <span className="pv-pillar-num">0{idx + 1}</span>
                    <div>
                      <h3>{point.title}</h3>
                      <p>{point.detail}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Bandeau compact de conversion intégré */}
            <div className="pv-cta-strip">
              <div className="pv-cta-strip-copy">
                <strong>Inscriptions ouvertes à Mbour</strong>
                <p>Échangez avec l’administration pour une visite ou une admission en 6e–3e ou série scientifique.</p>
              </div>
              <div className="pv-cta-strip-actions">
                <Link className="pv-btn pv-btn--emerald-glow" to="/contact">
                  Nous contacter <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <button className="pv-btn pv-btn--ghost" type="button" onClick={onSignIn}>
                  Mon espace
                </button>
              </div>
            </div>
          </div>
        </section>

      </main>
    </PublicLayout>
  );
}
