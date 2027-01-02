import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { subscribeSession } from '@/lib/sessionState';
import type { Profile } from '@/types';

const LoginPage = lazy(() => import('@/LoginPage'));
const AdminApp = lazy(() => import('@/AdminApp'));
const StudentApp = lazy(() => import('@/StudentApp'));
const TeacherApp = lazy(() => import('@/TeacherApp'));
import PublicSite, { PublicLayout } from '@/PublicSite';
const GalleryPage = lazy(() => import('@/GalleryPage'));
const ContactPage = lazy(() => import('@/ContactPage'));

function RouteFallback() {
  return <div className="boot" role="status" aria-live="polite">Chargement…</div>;
}

function SessionRoutes() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    return subscribeSession((nextProfile) => {
      setProfile(nextProfile);
    });
  }, []);

  if (profile) {
    const app =
      profile.role === 'admin' ? <AdminApp profile={profile} /> :
      profile.role === 'teacher' ? <TeacherApp profile={profile} /> :
      profile.role === 'surveillant' ? <RetiredRoleScreen /> :
      <StudentApp profile={profile} />;
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="*" element={app} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/connexion"
          element={
            <LoginPage
              onSignedIn={(loaded) => {
                setProfile(loaded);
              }}
            />
          }
        />
        <Route path="/galerie" element={<GalleryPage onSignIn={() => navigate('/connexion')} />} />
        <Route path="/contact" element={<ContactPage onSignIn={() => navigate('/connexion')} />} />
        <Route path="*" element={<PublicSite onSignIn={() => navigate('/connexion')} />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <SessionRoutes />
      </BrowserRouter>
    </ErrorBoundary>
  );
}

/** Rôle surveillant retiré de la plateforme (allègement demandé par l'école). */
function RetiredRoleScreen() {
  const navigate = useNavigate();
  const leave = async (): Promise<void> => {
    const { signOut } = await import('@/lib/auth');
    await signOut();
    navigate('/');
  };
  return (
    <div className="boot" role="status">
      <div style={{ textAlign: 'center', maxWidth: 380, padding: '0 20px' }}>
        <h1 style={{ fontSize: 17, marginBottom: 14 }}>Espace non disponible</h1>
        <button className="btn" type="button" onClick={() => void leave()}>Déconnexion</button>
      </div>
    </div>
  );
}

/** Page « page introuvable » pour les routes publiques inconnues. */
export function NotFoundPage({ onSignIn }: { onSignIn: () => void }) {
  return (
    <PublicLayout onSignIn={onSignIn}>
      <main className="pv-main" id="contenu">
        <div className="pv-container pv-notfound">
          <h1 className="pv-h1">Page introuvable</h1>
          <p className="pv-muted">Cette page n’existe pas. Retournez à l’accueil pour poursuivre votre visite.</p>
          <Link className="pv-btn pv-btn--navy" to="/">Retour à l’accueil</Link>
        </div>
      </main>
    </PublicLayout>
  );
}
