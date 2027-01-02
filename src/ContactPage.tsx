import '@/index.css';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { PublicLayout } from '@/PublicSite';
import { fetchContactChannels, type ContactChannel } from '@/lib/school';
import { db } from '@/lib/firebase';
import { Field } from '@/components/ui';
import { IconContactBook, IconPinPhone } from '@/icons';

const KIND_LABEL: Record<string, string> = {
  telephone: 'Téléphone',
  email: 'Adresse e-mail',
  adresse: 'Adresse',
  horaires: 'Horaires',
  autre: 'Information',
};

export default function ContactPage({ onSignIn }: { onSignIn: () => void }) {
  const [channels, setChannels] = useState<ContactChannel[] | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchContactChannels()
      .then((rows) => {
        if (active) setChannels(rows);
      })
      .catch(() => {
        if (active) setChannels([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await addDoc(collection(db, 'contact_requests'), {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        message: message.trim(),
        created_at: serverTimestamp(),
      });
      setDone(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch {
      setError('Votre message n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicLayout onSignIn={onSignIn}>
      <main className="pv-main" id="contenu">
        <header className="pv-page-head">
          <div className="pv-container">
            <h1 className="pv-h1">Nous contacter</h1>
            <p className="pv-page-intro">
              Adresse, téléphone et horaires du lycée. Le formulaire envoie votre
              message à l’administration.
            </p>
          </div>
        </header>

        <section className="pv-section pv-section--tight" aria-label="Moyens de contact et formulaire">
          <div className="pv-container">
            <div className="pv-contact-grid">
              <div className="pv-contact-channels">
                <h2 className="pv-contact-title">Nous joindre</h2>
                {channels === null ? (
                  <p className="pv-muted" role="status">Chargement des informations de contact…</p>
                ) : channels.length === 0 ? (
                  <div className="pv-empty">
                    <span className="pv-empty-icon" aria-hidden="true"><IconPinPhone size={32} /></span>
                    <strong>Les moyens de contact seront publiés ici</strong>
                    <p>L’administration ajoute téléphone, adresse et horaires d’accueil depuis son espace.</p>
                  </div>
                ) : (
                  <ul className="pv-channel-list">
                    {channels.map((channel) => (
                      <li className="pv-channel" key={channel.id}>
                        <span className="pv-channel-kind">{KIND_LABEL[channel.kind] ?? 'Information'}</span>
                        <strong>{channel.label}</strong>
                        {channel.kind === 'email' && /^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(channel.value.trim()) ? (
                          <a href={`mailto:${encodeURIComponent(channel.value.trim()).replace(/%40/g, '@')}`}>{channel.value}</a>
                        ) : channel.kind === 'telephone' && /^\+?[0-9\s()-]{6,30}$/.test(channel.value.trim()) ? (
                          <a href={`tel:${channel.value.replace(/[^+0-9()-]/g, '')}`}>{channel.value}</a>
                        ) : (
                          <span>{channel.value}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pv-contact-form">
                <h2 className="pv-contact-title">
                  <IconContactBook size={20} aria-hidden="true" /> Écrivez-nous
                </h2>
                <p className="pv-muted">Il parvient directement à l’administration du lycée.</p>
                {done ? (
                  <div className="pv-form-success" role="status">
                    <strong>Votre message a bien été envoyé.</strong>
                    <p>L’administration l’a reçu et vous répondra.</p>
                    <button className="pv-btn pv-btn--navy pv-btn--sm" type="button" onClick={() => setDone(false)}>
                      Envoyer un autre message
                    </button>
                  </div>
                ) : (
                  <form onSubmit={submit} className="pv-form">
                    <div className="pv-form-grid">
                      <Field label="Votre nom">
                        <input
                          required
                          maxLength={120}
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          placeholder="Prénom et nom…"
                          autoComplete="name"
                        />
                      </Field>
                      <Field label="Votre e-mail">
                        <input
                          required
                          type="email"
                          maxLength={200}
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          placeholder="exemple@mail.com…"
                          autoComplete="email"
                          spellCheck={false}
                        />
                      </Field>
                    </div>
                    <Field label="Téléphone (facultatif)" hint="pour être rappelé">
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={60}
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="+221 77 000 00 00…"
                        autoComplete="tel"
                      />
                    </Field>
                    <Field label="Votre message">
                      <textarea
                        required
                        rows={5}
                        maxLength={2000}
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        placeholder="Votre question ou demande…"
                      />
                    </Field>
                    {error ? (
                      <div className="pv-form-error" role="alert">{error}</div>
                    ) : null}
                    <button className="pv-btn pv-btn--navy pv-btn--block" type="submit" disabled={busy}>
                      {busy ? 'Envoi…' : 'Envoyer le message'}
                    </button>
                  </form>
                )}
                <p className="pv-contact-alt">
                  Vous êtes déjà membre de l’école&nbsp;?{' '}
                  <button className="pv-inline-link" type="button" onClick={onSignIn}>Accédez à votre espace</button>
                  {' · '}<Link to="/">Retour à l’accueil</Link>
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </PublicLayout>
  );
}
