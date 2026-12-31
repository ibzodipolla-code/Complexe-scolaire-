import { h, replaceContent } from '../core/dom.js';
import { IconContactBook, IconPinPhone } from '../core/icons.js';
import { navigateTo, routeHref } from '../core/router.js';
import { addDoc, collection, db, serverTimestamp } from '../lib/firebase.js';
import { fetchContactChannels } from '../lib/school.js';
import { Field } from '../components/ui.js';
import { PublicLayout } from './publicLayout.js';

const KIND_LABEL = {
  telephone: 'Téléphone',
  email: 'Adresse e-mail',
  adresse: 'Adresse',
  horaires: 'Horaires',
  autre: 'Information',
};

export function renderContactPage({ onSignIn }) {
  const channelsSlot = h(
    'div',
    { className: 'pv-contact-channels' },
    h('h2', { className: 'pv-contact-title' }, 'Nous joindre'),
    h('p', { className: 'pv-muted', role: 'status' }, 'Chargement des informations de contact…'),
  );

  void fetchContactChannels().then((channels) => {
    if (!channelsSlot.isConnected) return;
    const titleEl = h('h2', { className: 'pv-contact-title' }, 'Nous joindre');
    if (channels.length === 0) {
      replaceContent(
        channelsSlot,
        titleEl,
        h(
          'div',
          { className: 'pv-empty' },
          h('span', { className: 'pv-empty-icon', 'aria-hidden': 'true' }, IconPinPhone({ size: 32 })),
          h('strong', null, 'Les moyens de contact seront publiés ici'),
          h('p', null, 'L’administration ajoute téléphone, adresse et horaires d’accueil depuis son espace.'),
        ),
      );
      return;
    }

    replaceContent(
      channelsSlot,
      titleEl,
      h(
        'ul',
        { className: 'pv-channel-list' },
        ...channels.map((channel) => {
          const val = channel.value.trim();
          let valueNode;
          if (channel.kind === 'email' && /^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(val)) {
            valueNode = h('a', { href: `mailto:${encodeURIComponent(val).replace(/%40/g, '@')}` }, channel.value);
          } else if (channel.kind === 'telephone' && /^\+?[0-9\s()-]{6,30}$/.test(val)) {
            valueNode = h('a', { href: `tel:${channel.value.replace(/[^+0-9()-]/g, '')}` }, channel.value);
          } else {
            valueNode = h('span', null, channel.value);
          }
          return h(
            'li',
            { className: 'pv-channel' },
            h('span', { className: 'pv-channel-kind' }, KIND_LABEL[channel.kind] ?? 'Information'),
            h('strong', null, channel.label),
            valueNode,
          );
        }),
      ),
    );
  });

  let name = '';
  let email = '';
  let phone = '';
  let message = '';
  let busy = false;
  let error = null;
  let done = false;

  const formBodySlot = h('div');

  const renderFormBody = () => {
    if (done) {
      replaceContent(
        formBodySlot,
        h(
          'div',
          { className: 'pv-form-success', role: 'status' },
          h('strong', null, 'Votre message a bien été envoyé.'),
          h('p', null, 'L’administration l’a reçu et vous répondra.'),
          h(
            'button',
            {
              className: 'pv-btn pv-btn--navy pv-btn--sm',
              type: 'button',
              onClick: () => {
                done = false;
                renderFormBody();
              },
            },
            'Envoyer un autre message',
          ),
        ),
      );
      return;
    }

    const submitBtn = h(
      'button',
      { className: 'pv-btn pv-btn--navy pv-btn--block', type: 'submit', disabled: busy },
      busy ? 'Envoi…' : 'Envoyer le message',
    );

    const formEl = h(
      'form',
      {
        className: 'pv-form',
        onSubmit: async (event) => {
          event.preventDefault();
          busy = true;
          error = null;
          submitBtn.disabled = true;
          submitBtn.textContent = 'Envoi…';
          try {
            await addDoc(collection(db, 'contact_requests'), {
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim() || null,
              message: message.trim(),
              created_at: serverTimestamp(),
            });
            done = true;
            name = '';
            email = '';
            phone = '';
            message = '';
          } catch {
            error = 'Votre message n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.';
          } finally {
            busy = false;
            renderFormBody();
          }
        },
      },
      h(
        'div',
        { className: 'pv-form-grid' },
        Field({
          label: 'Votre nom',
          control: h('input', {
            required: true,
            maxLength: 120,
            value: name,
            placeholder: 'Prénom et nom…',
            autoComplete: 'name',
            onInput: (e) => { name = e.currentTarget.value; },
          }),
        }),
        Field({
          label: 'Votre e-mail',
          control: h('input', {
            required: true,
            type: 'email',
            maxLength: 200,
            value: email,
            placeholder: 'exemple@mail.com…',
            autoComplete: 'email',
            spellCheck: false,
            onInput: (e) => { email = e.currentTarget.value; },
          }),
        }),
      ),
      Field({
        label: 'Téléphone (facultatif)',
        hint: 'pour être rappelé',
        control: h('input', {
          type: 'tel',
          inputMode: 'tel',
          maxLength: 60,
          value: phone,
          placeholder: '+221 77 000 00 00…',
          autoComplete: 'tel',
          onInput: (e) => { phone = e.currentTarget.value; },
        }),
      }),
      Field({
        label: 'Votre message',
        control: h('textarea', {
          required: true,
          rows: 5,
          maxLength: 2000,
          value: message,
          placeholder: 'Votre question ou demande…',
          onInput: (e) => { message = e.currentTarget.value; },
        }),
      }),
      error ? h('div', { className: 'pv-form-error', role: 'alert' }, error) : null,
      submitBtn,
    );

    replaceContent(formBodySlot, formEl);
  };

  renderFormBody();

  return PublicLayout({
    onSignIn,
    children: h(
      'main',
      { className: 'pv-main', id: 'contenu' },
      h(
        'header',
        { className: 'pv-page-head' },
        h(
          'div',
          { className: 'pv-container' },
          h('h1', { className: 'pv-h1' }, 'Nous contacter'),
          h(
            'p',
            { className: 'pv-page-intro' },
            'Adresse, téléphone et horaires du lycée. Le formulaire envoie votre message à l’administration.',
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section pv-section--tight', 'aria-label': 'Moyens de contact et formulaire' },
        h(
          'div',
          { className: 'pv-container' },
          h(
            'div',
            { className: 'pv-contact-grid' },
            channelsSlot,
            h(
              'div',
              { className: 'pv-contact-form' },
              h(
                'h2',
                { className: 'pv-contact-title' },
                IconContactBook({ size: 20 }),
                ' Écrivez-nous',
              ),
              h('p', { className: 'pv-muted' }, 'Il parvient directement à l’administration du lycée.'),
              formBodySlot,
              h(
                'p',
                { className: 'pv-contact-alt' },
                'Vous êtes déjà membre de l’école\u00a0? ',
                h('button', { className: 'pv-inline-link', type: 'button', onClick: onSignIn }, 'Accédez à votre espace'),
                ' · ',
                h(
                  'a',
                  {
                    href: routeHref('/'),
                    onClick: (e) => {
                      e.preventDefault();
                      navigateTo('/');
                    },
                  },
                  'Retour à l’accueil',
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  });
}
