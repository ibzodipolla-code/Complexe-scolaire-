import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Field } from '@/components/ui';
import { ensureDefaultAdminSeeded, signIn } from '@/lib/auth';
import type { Profile } from '@/types';

export default function LoginPage({ onSignedIn }: { onSignedIn: (profile: Profile) => void }) {
  const navigate = useNavigate();
  const [identifiant, setIdentifiant] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void ensureDefaultAdminSeeded().catch(() => undefined);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { profile, error: signInError } = await signIn(identifiant, password);
    setBusy(false);
    if (signInError || !profile) {
      setError(signInError ?? 'Identifiant ou mot de passe incorrect.');
      return;
    }
    onSignedIn(profile);
  };

  return (
    <div className="auth-split">
      <aside className="auth-showcase" aria-label="Présentation de l’établissement">
        <img
          src="/1797890138954.jpg"
          alt="Campus du lycée scientifique CSSE-SADA Tamimou Wane"
          className="auth-showcase-bg"
          referrerPolicy="no-referrer"
        />
        <div className="auth-showcase-scrim" aria-hidden="true" />
        <div className="auth-showcase-inner">
          <div className="auth-showcase-brand">
            <Logo size={38} />
            <div className="auth-showcase-brand-text">
              <strong>CSSE-SADA TAMIMOU WANE</strong>
              <small>Lycée scientifique privé · Mbour</small>
            </div>
          </div>

          <div className="auth-showcase-copy">
            <h2>Plateforme pédagogique et administrative</h2>
            <p>
              Accédez aux exercices par classe, aux rendus corrigés, aux séances vidéo et à la messagerie interne de l’établissement.
            </p>
          </div>

          <div className="auth-showcase-meta">
            <div>
              <strong>Seconde S – Tle S2</strong>
              <span>Filières scientifiques</span>
            </div>
            <div>
              <strong>3 espaces dédiés</strong>
              <span>Élèves, professeurs, direction</span>
            </div>
            <div>
              <strong>Suivi continu</strong>
              <span>Devoirs, annonces, échanges</span>
            </div>
          </div>
        </div>
      </aside>

      <main className="auth-form-pane">
        <div className="auth-form-box">
          <button className="back-home" type="button" onClick={() => navigate('/')}>
            <ArrowLeft size={15} /> Retour au site
          </button>

          <div className="auth-mobile-brand">
            <Logo size={32} />
            <strong style={{ fontSize: 13, letterSpacing: '0.06em' }}>CSSE-SADA TAMIMOU WANE</strong>
          </div>

          <h1>Connexion</h1>
          <p className="auth-subtitle">
            Entrez l’identifiant et le mot de passe fournis par l’administration.
          </p>

          <form onSubmit={handleSubmit}>
            <Field label="Identifiant">
              <input
                required
                value={identifiant}
                onChange={(event) => setIdentifiant(event.target.value)}
                placeholder="Ex. admin, ENS-0001 ou ETU-0001"
                autoComplete="username"
                spellCheck={false}
                autoFocus
              />
            </Field>

            <Field label="Mot de passe">
              <div style={{ position: 'relative' }}>
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 30,
                    height: 30,
                    display: 'inline-grid',
                    placeItems: 'center',
                    color: 'var(--muted)',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>

            {error && <div className="form-error" role="alert">{error}</div>}

            <button className="btn btn-primary btn-block" type="submit" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" /> : null}
              {busy ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <img
      className="official-logo"
      src="/1797890145116.png"
      alt="Logo du Complexe Scolaire Scientifique d’Excellence"
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
    />
  );
}
