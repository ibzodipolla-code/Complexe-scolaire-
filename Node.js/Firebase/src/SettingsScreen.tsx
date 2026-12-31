import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Check, ChevronRight, LogOut, Palette, ShieldCheck, Upload, UserRound } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { ConfirmDialog, PageHeader } from '@/components/ui';
import { isWebpAvatar } from '@/lib/avatars';
import { changePassword, signOut, updateOwnAvatar, updateOwnFullName } from '@/lib/auth';
import { compressImageToWebp } from '@/lib/imageWebp';
import { useSettings, type AccentChoice, type ThemeChoice } from '@/lib/settings';
import { displayIdentifier, type Profile } from '@/types';

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

const ACCENTS: { value: AccentChoice; label: string; color: string }[] = [
  { value: 'green', label: 'Vert institutionnel', color: '#0e6248' },
  { value: 'blue', label: 'Bleu académique', color: '#21517a' },
  { value: 'slate', label: 'Ardoise neutre', color: '#334155' },
];

type SectionId = 'account' | 'appearance' | 'security' | 'school';

const SECTION_LABELS: Record<SectionId, string> = {
  account: 'Compte',
  appearance: 'Apparence',
  security: 'Sécurité',
  school: 'Établissement',
};

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 901px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)');
    const onChange = (event: MediaQueryListEvent): void => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export default function SettingsScreen({
  profile,
  resetSignal = 0,
  onSectionChange,
}: {
  profile: Profile;
  resetSignal?: number;
  onSectionChange?: (sectionTitle: string | null) => void;
}) {
  const isDesktop = useIsDesktop();
  const [section, setSection] = useState<SectionId | null>(() => (isDesktop ? 'account' : null));
  const isAdmin = profile.role === 'admin';

  useEffect(() => {
    if (isDesktop) {
      setSection((current) => current ?? 'account');
    } else {
      setSection(null);
    }
  }, [isDesktop]);

  useEffect(() => {
    if (resetSignal > 0) {
      setSection(isDesktop ? 'account' : null);
    }
  }, [resetSignal, isDesktop]);

  const effectiveSection: SectionId | null =
    section === 'school' && !isAdmin ? (isDesktop ? 'account' : null) : section;

  useEffect(() => {
    onSectionChange?.(effectiveSection ? SECTION_LABELS[effectiveSection] : null);
  }, [effectiveSection, onSectionChange]);

  const sections: Array<{
    id: SectionId;
    title: string;
    description: string;
    icon: ReactNode;
  }> = [
    {
      id: 'account',
      title: 'Compte',
      description: 'Logo, nom et déconnexion',
      icon: <UserRound size={18} />,
    },
    {
      id: 'appearance',
      title: 'Apparence',
      description: 'Thème, couleur et texte',
      icon: <Palette size={18} />,
    },
    {
      id: 'security',
      title: 'Sécurité',
      description: 'Mot de passe',
      icon: <ShieldCheck size={18} />,
    },
    ...(isAdmin
      ? [
          {
            id: 'school' as const,
            title: 'Établissement',
            description: 'Contact et limites',
            icon: <Building2 size={18} />,
          },
        ]
      : []),
  ];

  const renderPanel = (id: SectionId): ReactNode => {
    if (id === 'appearance') return <AppearanceTab />;
    if (id === 'security') return <SecurityTab />;
    if (id === 'school' && isAdmin) return <SchoolTab />;
    return <AccountTab profile={profile} />;
  };

  if (isDesktop) {
    const activeId: SectionId = effectiveSection ?? 'account';
    return (
      <>
        <PageHeader title="Paramètres" />
        <div className="settings-layout">
          <nav className="settings-nav" aria-label="Catégories des paramètres">
            {sections.map((item) => (
              <button
                key={item.id}
                type="button"
                className={activeId === item.id ? 'settings-nav-card active' : 'settings-nav-card'}
                onClick={() => setSection(item.id)}
                aria-current={activeId === item.id ? 'page' : undefined}
              >
                <span className="settings-menu-icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="settings-menu-body">
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </span>
              </button>
            ))}
          </nav>

          <div className="settings-detail">{renderPanel(activeId)}</div>
        </div>
      </>
    );
  }

  if (effectiveSection) {
    return (
      <>
        <PageHeader title={SECTION_LABELS[effectiveSection]} />
        {renderPanel(effectiveSection)}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Paramètres" />
      <div className="settings-menu-grid">
        {sections.map((item) => (
          <button
            key={item.id}
            type="button"
            className="settings-menu-card"
            onClick={() => setSection(item.id)}
          >
            <span className="settings-menu-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="settings-menu-body">
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </span>
            <ChevronRight size={17} className="settings-menu-arrow" aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  );
}

/* ---------- Compte ---------- */

function AccountTab({ profile }: { profile: Profile }) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState(profile.full_name);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<string | null>(null);
  const [avatarErr, setAvatarErr] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(profile.full_name);
  }, [profile.full_name]);

  const roleLabel = (role: Profile['role']): string =>
    role === 'admin' ? 'Administration' : role === 'teacher' ? 'Professeur' : 'Élève';

  const hasCustomWebp = isWebpAvatar(profile.avatar);

  const avatarSubtitle = hasCustomWebp
    ? 'Image personnelle (WebP)'
    : 'Logo par défaut';

  const handleImagePick = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file || avatarBusy) return;

    setAvatarBusy(true);
    setAvatarErr(null);
    setAvatarMsg(null);
    void (async () => {
      try {
        const compressed = await compressImageToWebp(file);
        const error = await updateOwnAvatar(profile, compressed.dataUrl);
        if (error) {
          setAvatarErr(error);
          return;
        }
        const kb = (compressed.byteLength / 1024).toFixed(1).replace('.', ',');
        setAvatarMsg(`Logo mis à jour (${kb} Ko en WebP).`);
      } catch (e) {
        setAvatarErr(e instanceof Error ? e.message : 'L’image n’a pas pu être compressée.');
      } finally {
        setAvatarBusy(false);
      }
    })();
  };

  const save = async (): Promise<void> => {
    const value = fullName.trim();
    if (value.length < 2) {
      setErr('Nom trop court.');
      setMsg(null);
      return;
    }
    if (value === profile.full_name) {
      setErr(null);
      return;
    }
    setBusy(true);
    setErr(null);
    setMsg(null);
    const message = await updateOwnFullName(profile.id, value);
    setBusy(false);
    if (message) {
      setErr(message);
      return;
    }
    setMsg('Enregistré.');
  };

  const handleSignOut = async (): Promise<void> => {
    await signOut();
    navigate('/');
  };

  return (
    <section className="panel settings-panel" aria-label="Compte">
      <h2>Logo du profil</h2>
      <div className="avatar-settings-card">
        <UserAvatar profile={profile} size={64} radius={12} />
        <div className="avatar-settings-info">
          <strong>{profile.full_name}</strong>
          <small>{avatarSubtitle}</small>
          <div className="avatar-settings-actions">
            <button
              type="button"
              className="btn btn-small btn-primary"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> {avatarBusy ? 'Compression WebP…' : 'Changer par une image'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleImagePick}
            />
          </div>
        </div>
      </div>
      {avatarErr && <div className="form-error" role="alert">{avatarErr}</div>}
      {avatarMsg && <div className="form-success" role="status">{avatarMsg}</div>}

      <h2 style={{ marginTop: 8 }}>Identité du compte</h2>
      <div className="form-grid">
        <label className="field">
          <span className="field-label"><span>Nom complet</span></span>
          <input
            maxLength={120}
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Prénom et nom"
            autoComplete="name"
          />
        </label>
        <div className="field">
          <span className="field-label"><span>Identifiant</span></span>
          <input
            className="mono-id"
            value={displayIdentifier(profile)}
            readOnly
            aria-readonly="true"
          />
        </div>
      </div>
      {err && <div className="form-error" role="alert">{err}</div>}
      {msg && <div className="form-success" role="status">{msg}</div>}
      <button className="btn btn-primary" type="button" disabled={busy || fullName.trim() === profile.full_name} onClick={() => void save()}>
        {busy ? 'Enregistrement…' : 'Enregistrer'}
      </button>

      <div className="pair-row" style={{ marginTop: 20 }}>
        <div>
          <strong>Rôle</strong>
          <small>{roleLabel(profile.role)}</small>
        </div>
      </div>

      <div className="danger-zone">
        <div>
          <strong style={{ fontSize: 13.5 }}>Session</strong>
        </div>
        <button className="btn btn-danger" type="button" onClick={() => setConfirmSignOut(true)}>
          <LogOut size={15} /> Déconnexion
        </button>
      </div>

      <ConfirmDialog
        open={confirmSignOut}
        title="Se déconnecter ?"
        message="Vous devrez saisir à nouveau votre identifiant et votre mot de passe pour vous reconnecter."
        confirmLabel="Se déconnecter"
        danger
        onConfirm={() => {
          setConfirmSignOut(false);
          void handleSignOut();
        }}
        onClose={() => setConfirmSignOut(false)}
      />
    </section>
  );
}

/* ---------- Apparence ---------- */

function AppearanceTab() {
  const { user, saveUser } = useSettings();
  if (!user) return <section className="panel"><p className="muted">Chargement…</p></section>;

  return (
    <section className="panel settings-panel" aria-label="Apparence">
      <div className="settings-split">
        <div className="settings-split-main">
          <h2>Thème d’affichage</h2>
          <div className="segment">
            {THEMES.map((item) => (
              <button key={item.value} type="button" className={user.theme === item.value ? 'on' : ''} onClick={() => void saveUser({ theme: item.value })}>
                {item.label}
              </button>
            ))}
          </div>

          <h2 style={{ marginTop: 22 }}>Couleur principale</h2>
          <div className="option-list">
            {ACCENTS.map((item) => (
              <button
                key={item.value}
                type="button"
                className={user.accent === item.value ? 'option-row on' : 'option-row'}
                onClick={() => void saveUser({ accent: item.value })}
              >
                <div className="accent-preview">
                  <span className="accent-dot" style={{ background: item.color }} />
                  <strong>{item.label}</strong>
                </div>
                {user.accent === item.value && <Check size={16} />}
              </button>
            ))}
          </div>

          <h2 style={{ marginTop: 22 }}>Échelle du texte</h2>
          <div className="segment segment-3">
            {[
              { value: 90, label: 'Compact' },
              { value: 100, label: 'Standard' },
              { value: 112, label: 'Grand' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                className={user.font_scale === item.value ? 'on' : ''}
                onClick={() => void saveUser({ font_scale: item.value })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <aside className="settings-preview" aria-label="Aperçu de l’affichage">
          <span className="settings-preview-label">Aperçu</span>
          <div className="settings-preview-card">
            <strong>CSSE-SADA · Tamimou Wane</strong>
            <p>Exemple de texte affiché avec le thème, la couleur principale et l’échelle sélectionnés.</p>
            <div className="settings-preview-actions">
              <span className="btn btn-primary btn-small" aria-hidden="true">Bouton principal</span>
              <span className="btn btn-small" aria-hidden="true">Secondaire</span>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

/* ---------- Sécurité ---------- */

function SecurityTab() {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setErr(null);
    setMsg(null);
    if (newPassword.length < 4) {
      setErr('4 caractères minimum.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('Les mots de passe diffèrent.');
      return;
    }
    setBusy(true);
    const message = await changePassword(newPassword);
    setBusy(false);
    if (message) {
      setErr(message);
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    setMsg('Mot de passe modifié.');
  };

  return (
    <section className="panel settings-panel" aria-label="Sécurité">
      <div className="settings-split">
        <div className="settings-split-main">
          <h2>Modifier mon mot de passe</h2>
          <form onSubmit={submit}>
            <label className="field">
              <span className="field-label"><span>Nouveau mot de passe</span></span>
              <input
                required
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span className="field-label"><span>Confirmation</span></span>
              <input
                required
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </label>
            {err && <div className="form-error" role="alert">{err}</div>}
            {msg && <div className="form-success" role="status">{msg}</div>}
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Modification…' : 'Mettre à jour'}</button>
          </form>
        </div>

        <aside className="settings-preview" aria-label="Recommandations">
          <span className="settings-preview-label">Bonnes pratiques</span>
          <ul className="settings-tip-list">
            <li>Utilisez au moins 8 caractères en combinant lettres et chiffres.</li>
            <li>Évitez de réutiliser un mot de passe déjà employé ailleurs.</li>
            <li>Pensez à vous déconnecter depuis l’onglet Compte sur un ordinateur partagé.</li>
          </ul>
        </aside>
      </div>
    </section>
  );
}

/* ---------- École (admin) ---------- */

function SchoolTab() {
  const { app, saveApp, noteMax, announcementMax } = useSettings();
  const [contactEmail, setContactEmail] = useState(app?.contact_email ?? '');
  const [note, setNote] = useState<string>(app?.max_note_length?.toString() ?? '');
  const [ann, setAnn] = useState<string>(app?.max_announcement_length?.toString() ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!app) return;
    setContactEmail(app.contact_email ?? '');
    setNote(String(app.max_note_length));
    setAnn(String(app.max_announcement_length));
  }, [app]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setMsg(null);
    setErr(null);
    const email = contactEmail.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErr('Email invalide.');
      return;
    }
    const parsedNote = Number(note);
    const parsedAnn = Number(ann);
    if (!Number.isInteger(parsedNote) || parsedNote < 100 || parsedNote > 5000) {
      setErr('Notes : 100 à 5000.');
      return;
    }
    if (!Number.isInteger(parsedAnn) || parsedAnn < 200 || parsedAnn > 10000) {
      setErr('Annonces : 200 à 10000.');
      return;
    }
    const error = await saveApp({
      contact_email: email || null,
      max_note_length: parsedNote,
      max_announcement_length: parsedAnn,
    });
    if (error) {
      setErr(error);
      return;
    }
    setMsg('Paramètres enregistrés.');
  };

  return (
    <section className="panel settings-panel" aria-label="Établissement">
      <h2>Configuration de l’établissement</h2>
      <form onSubmit={submit}>
        <label className="field">
          <span className="field-label"><span>Email de contact</span></span>
          <input
            value={contactEmail}
            onChange={(event) => setContactEmail(event.target.value)}
            placeholder="contact@csse-sada.sn"
            type="email"
            autoComplete="off"
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span className="field-label"><span>Longueur max des notes ({noteMax})</span></span>
            <input
              type="number"
              min={100}
              max={5000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label"><span>Longueur max des annonces ({announcementMax})</span></span>
            <input
              type="number"
              min={200}
              max={10000}
              value={ann}
              onChange={(event) => setAnn(event.target.value)}
            />
          </label>
        </div>
        {err && <div className="form-error" role="alert">{err}</div>}
        {msg && <div className="form-success" role="status">{msg}</div>}
        <button className="btn btn-primary" type="submit">Enregistrer</button>
      </form>
    </section>
  );
}
