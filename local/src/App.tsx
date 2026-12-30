import { useEffect, useState } from 'react';
import { Link, BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import LoginPage from '@/LoginPage';
import AdminApp from '@/AdminApp';
import StudentApp from '@/StudentApp';
import TeacherApp from '@/TeacherApp';
import PublicSite, { PublicLayout } from '@/PublicSite';
import GalleryPage from '@/GalleryPage';
import ContactPage from '@/ContactPage';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { signOut, subscribeSession } from '@/lib/auth';
import type { Profile } from '@/types';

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
      <Routes>
        <Route path="*" element={app} />
      </Routes>
    );
  }

  return (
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
