import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Logo } from '@/components/BrandLogo';
import UserAvatar from '@/components/UserAvatar';
import { IconBell, IconMenuDock } from '@/icons';
import { SettingsProvider } from '@/lib/settings';
import { displayIdentifier, type Profile } from '@/types';

export type NavEntry = { id: string; label: string; icon: ReactNode; hiddenInMenu?: boolean };

const SHEET_CLOSE_MS = 180;

export default function AppShell({
  profile,
  nav,
  active,
  subPage = null,
  onNavigate,
  fullBleed = false,
  floatingBar = null,
  children,
}: {
  profile: Profile;
  nav: NavEntry[];
  active: string;
  subPage?: string | null;
  onNavigate: (id: string) => void;
  fullBleed?: boolean;
  floatingBar?: ReactNode;
  children: ReactNode;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetClosing, setSheetClosing] = useState(false);

  const closeTimerRef = useRef<number | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  const closeSheet = useCallback(() => {
    if (!sheetOpen || sheetClosing) return;
    setSheetClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setSheetOpen(false);
      setSheetClosing(false);
    }, SHEET_CLOSE_MS);
  }, [sheetClosing, sheetOpen]);

  const openSheet = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setSheetClosing(false);
    setSheetOpen(true);
  }, []);

  useEffect(() => {
    setSheetOpen(false);
    setSheetClosing(false);
    mainRef.current?.scrollTo({ top: 0 });
  }, [active, subPage]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeSheet, sheetOpen]);

  const menuEntries = useMemo(
    () => nav.filter((entry) => !entry.hiddenInMenu),
    [nav],
  );
  const sheetEntries = menuEntries;
  const announcementsEntry = useMemo(
    () => nav.find((entry) => entry.id === 'announcements') ?? null,
    [nav],
  );

  const goTo = (id: string): void => {
    onNavigate(id);
    setSheetOpen(false);
    setSheetClosing(false);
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
      <div className={fullBleed ? 'shell-app is-fullbleed' : 'shell-app'}>
        <aside className="sidebar" aria-label="Barre latérale">
          <div className="sidebar-brand">
            <Logo size={30} />
            <span className="sidebar-brand-text">
              <strong>CSSE-SADA</strong>
              <small>TAMIMOU WANE</small>
            </span>
          </div>

          <nav className="sidebar-nav" aria-label="Navigation de l’espace">
            {menuEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={active === entry.id ? 'active' : ''}
                aria-current={active === entry.id ? 'page' : undefined}
                onClick={() => goTo(entry.id)}
                title={entry.label}
              >
                {entry.icon}
                <span>{entry.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="shell-main">
          <header className="topbar">
            <button
              type="button"
              className="topbar-mobile-brand"
              onClick={() => goTo('overview')}
              aria-label="Retour à l’accueil"
            >
              <Logo size={24} />
              <span className="topbar-mobile-title">{currentLabel}</span>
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
              {announcementsEntry && (
                <button
                  type="button"
                  className={active === 'announcements' ? 'topbar-ann-btn is-active' : 'topbar-ann-btn'}
                  onClick={() => goTo('announcements')}
                  aria-label="Annonces"
                  aria-current={active === 'announcements' ? 'page' : undefined}
                  title="Annonces"
                >
                  {announcementsEntry.icon ?? <IconBell size={18} />}
                </button>
              )}

              <button
                type="button"
                className={active === 'settings' ? 'who is-active' : 'who'}
                onClick={() => goTo('settings')}
                aria-label="Paramètres"
                title="Ouvrir les paramètres du compte"
              >
                <UserAvatar profile={profile} size={30} radius={8} />
                <span className="who-text">
                  <strong>{profile.full_name}</strong>
                  <small>{displayIdentifier(profile)}</small>
                </span>
              </button>
            </div>
          </header>

          <main ref={mainRef} className={fullBleed ? 'content content-full' : 'content'}>{children}</main>

          {sheetOpen && (
            <>
              <div
                className={sheetClosing ? 'sheet-veil is-closing' : 'sheet-veil'}
                role="presentation"
                onClick={closeSheet}
              />
              <aside
                className={sheetClosing ? 'mobile-sheet is-closing' : 'mobile-sheet'}
                role="dialog"
                aria-modal="true"
                aria-label="Menu de navigation"
              >
                <nav className="mobile-sheet-grid" aria-label="Navigation mobile">
                  {sheetEntries.map((entry) => {
                    const isCurrent = active === entry.id;
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={isCurrent ? 'mobile-sheet-item is-active' : 'mobile-sheet-item'}
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => goTo(entry.id)}
                      >
                        <span className="mobile-sheet-icon" aria-hidden="true">{entry.icon}</span>
                        <span className="mobile-sheet-label">{entry.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </aside>
            </>
          )}

          {floatingBar}

          <button
            type="button"
            className={sheetOpen ? 'mobile-fab is-open' : 'mobile-fab'}
            aria-label={sheetOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={sheetOpen}
            onClick={() => (sheetOpen ? closeSheet() : openSheet())}
          >
            <span className="mobile-fab-circle" aria-hidden="true">
              <IconMenuDock size={21} open={sheetOpen} />
            </span>
          </button>
        </div>
      </div>
    </SettingsProvider>
  );
}
