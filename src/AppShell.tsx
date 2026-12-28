import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, LogOut, Menu, X } from 'lucide-react';
import { Logo } from '@/LoginPage';
import UserAvatar from '@/components/UserAvatar';
import { signOut } from '@/lib/auth';
import { SettingsProvider } from '@/lib/settings';
import type { Profile } from '@/types';

export type NavEntry = { id: string; label: string; icon: ReactNode };

export default function AppShell({
  profile,
  nav,
  active,
  subPage = null,
  onNavigate,
  fullBleed = false,
  children,
}: {
  profile: Profile;
  nav: NavEntry[];
  active: string;
  subPage?: string | null;
  onNavigate: (id: string) => void;
  fullBleed?: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [rail, setRail] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [active]);

  const goTo = (id: string): void => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const handleMenu = (): void => {
    if (window.matchMedia('(max-width: 900px)').matches) {
      setDrawerOpen(true);
      return;
    }
    setRail((current) => !current);
  };

  const handleSignOut = async (): Promise<void> => {
    await signOut();
    navigate('/');
  };

  const roleLabel = (role: Profile['role']): string =>
    role === 'admin' ? 'Administration' : role === 'teacher' ? 'Professeur' : 'Élève';

  const currentLabel = nav.find((entry) => entry.id === active)?.label ?? 'Vue générale';
  const canReturnToRoot = active !== 'overview' || Boolean(subPage);

  return (
    <SettingsProvider profileId={profile.id}>
      <div className={`shell-app${rail ? ' rail' : ''}`}>
        <aside className={`sidebar${drawerOpen ? ' open' : ''}`}>
          <div className="sidebar-brand">
            <Logo size={30} />
            <span className="sidebar-brand-text">
              <strong>CSSE-SADA</strong>
              <small>TAMIMOU WANE</small>
            </span>
            <button
              className="icon-btn sidebar-close"
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fermer le menu"
            >
              <X size={18} />
            </button>
          </div>

          <nav className="sidebar-nav" aria-label="Navigation de l’espace">
            {nav.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={active === entry.id ? 'active' : ''}
                onClick={() => goTo(entry.id)}
                title={entry.label}
              >
                {entry.icon}
                <span>{entry.label}</span>
              </button>
            ))}
          </nav>

          <div className="sidebar-footer">
            <div className="sidebar-user">
              <UserAvatar profile={profile} size={30} radius={6} className="sidebar-user-logo" />
              <span className="sidebar-user-meta">
                <strong>{profile.full_name}</strong>
                <small>{roleLabel(profile.role)}</small>
              </span>
            </div>
            <button
              className="sidebar-logout"
              type="button"
              onClick={() => void handleSignOut()}
              title="Déconnexion"
              aria-label="Déconnexion"
            >
              <LogOut size={16} />
            </button>
          </div>
        </aside>

        {drawerOpen && <div className="drawer-veil" role="presentation" onClick={() => setDrawerOpen(false)} />}

        <div className="shell-main">
          <header className="topbar">
            <button className="icon-btn burger" type="button" onClick={handleMenu} aria-label="Basculer le menu">
              <Menu size={18} />
            </button>

            <nav className="topbar-breadcrumb" aria-label="Fil d’Ariane">
              {canReturnToRoot ? (
                <button
                  type="button"
                  className="topbar-crumb-link"
                  onClick={() => goTo('overview')}
                  title={`Retourner à ${roleLabel(profile.role)}`}
                >
                  {roleLabel(profile.role)}
                </button>
              ) : (
                <span className="topbar-crumb-root">{roleLabel(profile.role)}</span>
              )}

              <ChevronRight size={14} className="topbar-crumb-sep" aria-hidden="true" />

              {subPage ? (
                <>
                  <button
                    type="button"
                    className="topbar-crumb-link"
                    onClick={() => goTo(active)}
                    title={`Retourner à ${currentLabel}`}
                  >
                    {currentLabel}
                  </button>
                  <ChevronRight size={14} className="topbar-crumb-sep" aria-hidden="true" />
                  <span className="topbar-crumb-current">{subPage}</span>
                </>
              ) : (
                <span className="topbar-crumb-current">{currentLabel}</span>
              )}
            </nav>

            <div className="topbar-right">
              <button
                type="button"
                className="who"
                onClick={() => goTo('settings')}
                title="Ouvrir les paramètres du compte"
              >
                <UserAvatar profile={profile} size={32} radius={8} />
                <span className="who-text">
                  <strong>{profile.full_name}</strong>
                  <small>{profile.identifiant ?? roleLabel(profile.role)}</small>
                </span>
              </button>
            </div>
          </header>

          <main className={fullBleed ? 'content content-full' : 'content'}>{children}</main>
        </div>
      </div>
    </SettingsProvider>
  );
}
