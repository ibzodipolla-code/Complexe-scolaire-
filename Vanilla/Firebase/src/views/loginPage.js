import { h, replaceContent } from '../core/dom.js';
import { ArrowLeft, Eye, EyeOff, Loader2 } from '../core/icons.js';
import { navigateTo } from '../core/router.js';
import { signIn } from '../lib/auth.js';
import { Field, Logo } from '../components/ui.js';

export function renderLoginPage({ onSignedIn }) {
  let identifiant = '';
  let password = '';
  let showPassword = false;
  let busy = false;

  const idInput = h('input', {
    required: true,
    value: identifiant,
    placeholder: 'Mettez votre identifiant',
    autoComplete: 'username',
    spellCheck: false,
    onInput: (e) => { identifiant = e.currentTarget.value; },
  });

  const pwInput = h('input', {
    required: true,
    type: 'password',
    value: password,
    autoComplete: 'current-password',
    style: { paddingRight: '40px' },
    onInput: (e) => { password = e.currentTarget.value; },
  });

  const toggleBtn = h(
    'button',
    {
      type: 'button',
      'aria-label': 'Afficher le mot de passe',
      style: {
        position: 'absolute',
        right: '6px',
        top: '50%',
        transform: 'translateY(-50%)',
        width: '30px',
        height: '30px',
        display: 'inline-grid',
        placeItems: 'center',
        color: 'var(--muted)',
      },
      onClick: () => {
        showPassword = !showPassword;
        pwInput.type = showPassword ? 'text' : 'password';
        toggleBtn.setAttribute('aria-label', showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
        toggleBtn.replaceChildren(showPassword ? EyeOff({ size: 16 }) : Eye({ size: 16 }));
      },
    },
    Eye({ size: 16 }),
  );

  const errorSlot = h('div');
  const submitBtn = h(
    'button',
    { className: 'btn btn-primary btn-block', type: 'submit' },
    'Se connecter',
  );

  const form = h(
    'form',
    {
      onSubmit: async (event) => {
        event.preventDefault();
        if (busy) return;
        busy = true;
        submitBtn.disabled = true;
        submitBtn.replaceChildren(Loader2({ size: 16, className: 'spin' }), ' Connexion…');
        replaceContent(errorSlot);

        const { profile, error } = await signIn(identifiant, password);
        busy = false;
        submitBtn.disabled = false;
        submitBtn.replaceChildren('Se connecter');

        if (error || !profile) {
          replaceContent(
            errorSlot,
            h('div', { className: 'form-error', role: 'alert' }, error ?? 'Identifiant ou mot de passe incorrect.'),
          );
          return;
        }
        onSignedIn(profile);
      },
    },
    Field({ label: 'Identifiant', control: idInput }),
    Field({
      label: 'Mot de passe',
      control: h('div', { style: { position: 'relative' } }, pwInput, toggleBtn),
    }),
    errorSlot,
    submitBtn,
  );

  setTimeout(() => idInput.focus(), 0);

  return h(
    'div',
    { className: 'auth-split' },
    h(
      'aside',
      { className: 'auth-showcase', 'aria-label': 'Présentation de l’établissement' },
      h('img', {
        src: './1797890138954.jpg',
        alt: 'Campus du lycée scientifique CSSE-SADA Tamimou Wane',
        className: 'auth-showcase-bg',
        referrerPolicy: 'no-referrer',
      }),
      h('div', { className: 'auth-showcase-scrim', 'aria-hidden': 'true' }),
      h(
        'div',
        { className: 'auth-showcase-inner' },
        h(
          'div',
          { className: 'auth-showcase-brand' },
          Logo({ size: 38 }),
          h(
            'div',
            { className: 'auth-showcase-brand-text' },
            h('strong', null, 'CSSE-SADA TAMIMOU WANE'),
            h('small', null, 'Lycée scientifique privé · Mbour'),
          ),
        ),
        h(
          'div',
          { className: 'auth-showcase-copy' },
          h('h2', null, 'Plateforme pédagogique et administrative'),
          h(
            'p',
            null,
            'Accédez aux exercices par classe, aux rendus corrigés, aux séances vidéo et à la messagerie interne de l’établissement.',
          ),
        ),
        h(
          'div',
          { className: 'auth-showcase-meta' },
          h('div', null, h('strong', null, 'Seconde S – Tle S2'), h('span', null, 'Filières scientifiques')),
          h('div', null, h('strong', null, '3 espaces dédiés'), h('span', null, 'Élèves, professeurs, direction')),
          h('div', null, h('strong', null, 'Suivi continu'), h('span', null, 'Devoirs, annonces, échanges')),
        ),
      ),
    ),
    h(
      'main',
      { className: 'auth-form-pane' },
      h(
        'div',
        { className: 'auth-form-box' },
        h(
          'button',
          {
            className: 'back-home',
            type: 'button',
            onClick: () => navigateTo('/'),
          },
          ArrowLeft({ size: 15 }),
          ' Retour au site',
        ),
        h(
          'div',
          { className: 'auth-mobile-brand' },
          Logo({ size: 32 }),
          h('strong', { style: { fontSize: '13px', letterSpacing: '0.06em' } }, 'CSSE-SADA TAMIMOU WANE'),
        ),
        h('h1', null, 'Connexion'),
        h(
          'p',
          { className: 'auth-subtitle' },
          'Entrez l’identifiant et le mot de passe fournis par l’administration.',
        ),
        form,
      ),
    ),
  );
}
