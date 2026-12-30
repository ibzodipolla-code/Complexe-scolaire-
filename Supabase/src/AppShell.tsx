import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, Menu, X } from 'lucide-react';
import { Logo } from '@/LoginPage';
import UserAvatar from '@/components/UserAvatar';
import { IconSliders } from '@/icons';
import { SettingsProvider } from '@/lib/settings';
import { displayIdentifier, type Profile } from '@/types';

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
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [active]);

  const goTo = (id: string): void => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const handleMenu = (): void => {
    setDrawerOpen(true);
  };

  const roleLabel = (role: Profile['role']): string =>
    role === 'admin' ? 'Administration' : role === 'teacher' ? 'Professeur' : 'Élève';

  const currentLabel =
    active === 'settings'
      ? 'Paramètres'
      : (nav.find((entry) => entry.id === active)?.label ?? 'Vue générale');
  const canReturnToRoot = active !== 'overview' || Boolean(subPage);

  return (
    <SettingsProvider profileId={profile.id}>
      <div className="shell-app">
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
            <button
              type="button"
              className={active === 'settings' ? 'sidebar-settings-btn active' : 'sidebar-settings-btn'}
              onClick={() => goTo('settings')}
              title="Paramètres"
              aria-label="Paramètres"
            >
              <UserAvatar profile={profile} size={30} radius={6} className="sidebar-user-logo" />
              <span className="sidebar-settings-label">Paramètres</span>
              <IconSliders size={15} className="sidebar-settings-icon" aria-hidden="true" />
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
                  <small>{displayIdentifier(profile)}</small>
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
