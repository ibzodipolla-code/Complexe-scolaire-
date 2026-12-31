import { h, replaceContent } from '../core/dom.js';
import { Check, ChevronDown, ChevronRight, Inbox, MailPlus, Reply, Send, Tag, Trash2, Users, X } from '../core/icons.js';
import { handleFirestoreError, onSnapshot, OperationType } from '../lib/firebase.js';
import {
  formatMailDate,
  MAIL_PRIORITIES,
  mailPriorityLabel,
  mailReceivedQuery,
  mailRoleLabel,
  mailSentQuery,
  mapMailDocs,
  markMailRead,
  sendMailMessage,
  sendMailToRecipients,
  softDeleteMail,
  sortRecipientsByLastName,
  splitPersonName,
} from '../lib/mail.js';
import { formatDateTime } from '../lib/types.js';
import { EmptyState, Field, FilterTabs, openConfirmDialog, PageHeader, SearchBar, UserAvatar } from '../components/ui.js';

const UNASSIGNED_CLASS_ID = '__unassigned__';
const MAX_VISIBLE_CHIPS = 8;

function PriorityMention(priority) {
  if (!priority || priority === 'normal') return null;
  return h(
    'span',
    { className: `mail-mention mail-mention-${priority}` },
    h('span', { className: 'mail-mention-dot', 'aria-hidden': 'true' }),
    mailPriorityLabel(priority),
  );
}

export function createMailboxView({
  profile,
  recipients = [],
  classes = [],
  subtitle,
  emptyRecipientsText,
  onDetailChange = null,
}) {
  const root = h('div');
  let alive = true;
  let view = 'list';
  let folder = 'inbox';
  let received = [];
  let sent = [];
  let search = '';
  let selectedMailId = null;

  let selectedIds = [];
  let activeClassId = null;
  let studentSearch = '';
  let draftPriority = 'normal';
  let draftSubject = '';
  let draftBody = '';
  let composeError = null;
  let composeBusy = false;

  let replyOpen = false;
  let replyBody = '';
  let replyBusy = false;
  let replyError = null;
  let toast = null;
  let toastTimer = null;
  let mentionOpen = false;

  function showToast(label) {
    toast = label;
    if (toastTimer) window.clearTimeout(toastTimer);
    render();
    toastTimer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2600);
  }

  function getLists() {
    const visibleInbox = received.filter((m) => !m.deleted_by_recipient);
    const visibleSent = sent.filter((m) => !m.deleted_by_sender);
    const visibleImportant = visibleInbox.filter((m) => m.priority === 'important' || m.priority === 'urgent');
    const unreadCount = visibleInbox.filter((m) => !m.read_by_recipient).length;
    const allMap = new Map();
    for (const m of visibleInbox) allMap.set(m.id, m);
    for (const m of visibleSent) allMap.set(m.id, m);
    const allVisible = [...allMap.values()];
    const selectedMail = allVisible.find((m) => m.id === selectedMailId) ?? null;
    return { visibleInbox, visibleSent, visibleImportant, unreadCount, allVisible, selectedMail };
  }

  function getClassGroups() {
    const hasClassHierarchy = classes.length > 0 && recipients.some((r) => r.role === 'student');
    if (!hasClassHierarchy) return { hasClassHierarchy: false, classGroups: [] };
    const selectedSet = new Set(selectedIds);
    const byClass = new Map();
    for (const c of classes) byClass.set(c.id, []);
    const unassigned = [];

    for (const r of recipients) {
      if (r.class_id && byClass.has(r.class_id)) {
        byClass.get(r.class_id).push(r);
      } else if (r.class_id) {
        const list = byClass.get(r.class_id) ?? [];
        list.push(r);
        byClass.set(r.class_id, list);
      } else {
        unassigned.push(r);
      }
    }

    const groups = classes.map((c) => {
      const members = sortRecipientsByLastName(byClass.get(c.id) ?? []);
      return {
        id: c.id,
        name: c.name,
        members,
        selectedCount: members.filter((m) => selectedSet.has(m.id)).length,
      };
    });

    if (unassigned.length > 0) {
      const members = sortRecipientsByLastName(unassigned);
      groups.push({
        id: UNASSIGNED_CLASS_ID,
        name: 'Sans classe',
        members,
        selectedCount: members.filter((m) => selectedSet.has(m.id)).length,
      });
    }

    return { hasClassHierarchy: true, classGroups: groups };
  }

  function toggleRecipient(id) {
    selectedIds = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id];
    render();
  }

  function buildMentionPicker() {
    const rankedMentions = MAIL_PRIORITIES.filter((p) => p.id !== 'normal');
    const noneOption = MAIL_PRIORITIES.find((p) => p.id === 'normal');
    const current = MAIL_PRIORITIES.find((p) => p.id === draftPriority);

    const wrap = h('div', { className: 'mail-mention-picker' });
    const trigger = h(
      'button',
      {
        type: 'button',
        disabled: composeBusy,
        'aria-haspopup': 'menu',
        'aria-expanded': mentionOpen ? 'true' : 'false',
        className: `mail-mention-trigger${draftPriority !== 'normal' ? ` tone-${draftPriority}` : ''}`,
        onClick: (e) => {
          e.stopPropagation();
          mentionOpen = !mentionOpen;
          render();
        },
      },
      draftPriority === 'normal' ? Tag({ size: 14 }) : h('span', { className: 'mail-mention-dot', 'aria-hidden': 'true' }),
      h('span', { className: 'mail-mention-trigger-label' }, draftPriority === 'normal' ? 'Ajouter une mention' : `Mention : ${current?.label ?? ''}`),
      ChevronDown({ size: 14, className: `mail-mention-chevron${mentionOpen ? ' open' : ''}` }),
    );
    wrap.appendChild(trigger);

    if (mentionOpen) {
      const panel = h(
        'div',
        { className: 'mail-mention-panel', role: 'menu', 'aria-label': 'Choisir une mention', onClick: (e) => e.stopPropagation() },
        h('div', { className: 'mail-mention-panel-head' }, 'Par ordre d’importance'),
        ...rankedMentions.map((option) => {
          const active = draftPriority === option.id;
          return h(
            'button',
            {
              type: 'button',
              role: 'menuitemradio',
              'aria-checked': active ? 'true' : 'false',
              className: `mail-mention-option tone-${option.id}${active ? ' on' : ''}`,
              onClick: () => {
                draftPriority = option.id;
                mentionOpen = false;
                render();
              },
            },
            h('span', { className: 'mail-mention-dot', 'aria-hidden': 'true' }),
            h('span', { className: 'mail-mention-option-copy' }, h('strong', null, option.label), h('small', null, option.hint)),
            active ? Check({ size: 14, className: 'mail-mention-check' }) : null,
          );
        }),
        noneOption
          ? h('div', { className: 'mail-mention-divider', role: 'separator' })
          : null,
        noneOption
          ? h(
              'button',
              {
                type: 'button',
                role: 'menuitemradio',
                'aria-checked': draftPriority === 'normal' ? 'true' : 'false',
                className: `mail-mention-option mail-mention-option-none${draftPriority === 'normal' ? ' on' : ''}`,
                onClick: () => {
                  draftPriority = 'normal';
                  mentionOpen = false;
                  render();
                },
              },
              h('span', { className: 'mail-mention-option-copy' }, h('strong', null, noneOption.label), h('small', null, noneOption.hint)),
              draftPriority === 'normal' ? Check({ size: 14, className: 'mail-mention-check' }) : null,
            )
          : null,
      );
      wrap.appendChild(panel);
    }

    return wrap;
  }

  function render() {
    const recipientById = Object.fromEntries(recipients.map((r) => [r.id, r]));
    const selectedRecipients = selectedIds.map((id) => recipientById[id]).filter(Boolean);
    const selectedSet = new Set(selectedIds);
    const { hasClassHierarchy, classGroups } = getClassGroups();
    const activeClassGroup = classGroups.find((g) => g.id === activeClassId) ?? null;
    const { visibleInbox, visibleSent, visibleImportant, unreadCount, allVisible, selectedMail } = getLists();

    if (view === 'read' && selectedMail) onDetailChange?.(selectedMail.subject);
    else if (view === 'compose') onDetailChange?.('Nouveau message');
    else if (view === 'pick_class') onDetailChange?.('Choisir une classe');
    else if (view === 'pick_students') onDetailChange?.(activeClassGroup ? activeClassGroup.name : 'Choisir des destinataires');
    else onDetailChange?.(null);

    const toastNode = toast ? h('div', { className: 'msg-toast', role: 'status', 'aria-live': 'polite' }, toast) : null;

    if (view === 'pick_class') {
      replaceContent(
        root,
        PageHeader({
          title: 'Choisir une classe',
          subtitle: 'Sélectionnez une classe pour cocher vos destinataires',
          action: h(
            'button',
            { type: 'button', className: 'btn btn-primary', onClick: () => { view = 'compose'; render(); } },
            selectedIds.length > 0 ? `Confirmer (${selectedIds.length})` : 'Terminer',
          ),
        }),
        classGroups.length === 0
          ? h('section', { className: 'panel' }, EmptyState({ icon: Users({ size: 22 }), title: 'Aucune classe disponible', hint: emptyRecipientsText }))
          : h(
              'div',
              { className: 'settings-menu-list classes-menu-list', role: 'navigation', 'aria-label': 'Liste des classes' },
              ...classGroups.map((group) =>
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'settings-menu-card',
                    onClick: () => {
                      activeClassId = group.id;
                      studentSearch = '';
                      view = 'pick_students';
                      render();
                    },
                  },
                  h('span', { className: 'settings-menu-icon', 'aria-hidden': 'true' }, Users({ size: 18 })),
                  h(
                    'span',
                    { className: 'settings-menu-body' },
                    h('strong', null, group.name),
                    h(
                      'span',
                      null,
                      `${group.members.length} élève${group.members.length > 1 ? 's' : ''}${
                        group.selectedCount > 0 ? ` · ${group.selectedCount} sélectionné${group.selectedCount > 1 ? 's' : ''}` : ''
                      }`,
                    ),
                  ),
                  ChevronRight({ size: 17, className: 'settings-menu-arrow' }),
                ),
              ),
            ),
        toastNode,
      );
      return;
    }

    if (view === 'pick_students') {
      const baseList = hasClassHierarchy ? (activeClassGroup?.members ?? []) : recipients;
      const listContainer = h('div');

      function drawStudentPickerList() {
        const q = studentSearch.trim().toLowerCase();
        const filteredList = q
          ? baseList.filter((r) => r.full_name.toLowerCase().includes(q) || (r.identifiant ?? '').toLowerCase().includes(q) || r.detail.toLowerCase().includes(q))
          : baseList;
        const allFilteredSelected = filteredList.length > 0 && filteredList.every((r) => selectedSet.has(r.id));

        const selectAllBtn = filteredList.length > 0
          ? h(
              'button',
              {
                type: 'button',
                className: 'btn',
                onClick: () => {
                  const visibleIds = filteredList.map((r) => r.id);
                  if (allFilteredSelected) {
                    const drop = new Set(visibleIds);
                    selectedIds = selectedIds.filter((id) => !drop.has(id));
                  } else {
                    const next = new Set(selectedIds);
                    for (const id of visibleIds) next.add(id);
                    selectedIds = [...next];
                  }
                  render();
                },
              },
              Check({ size: 15 }),
              allFilteredSelected ? 'Tout désélectionner' : 'Tout sélectionner',
            )
          : null;

        const listBody = filteredList.length === 0
          ? EmptyState({
              icon: Users({ size: 22 }),
              title: hasClassHierarchy ? 'Aucun élève trouvé' : 'Aucun destinataire trouvé',
              hint: q ? 'Essayez une autre recherche.' : emptyRecipientsText,
            })
          : h(
              'div',
              { className: 'mail-student-list', role: 'listbox', 'aria-multiselectable': 'true' },
              ...filteredList.map((r) => {
                const checked = selectedSet.has(r.id);
                const { firstNames, lastName } = splitPersonName(r.full_name);
                return h(
                  'button',
                  {
                    type: 'button',
                    role: 'option',
                    'aria-selected': checked ? 'true' : 'false',
                    className: `mail-student-row${checked ? ' selected' : ''}`,
                    onClick: () => toggleRecipient(r.id),
                  },
                  h('span', { className: `mail-check${checked ? ' on' : ''}`, 'aria-hidden': 'true' }, checked ? Check({ size: 13 }) : null),
                  UserAvatar({ profile: { id: r.id, full_name: r.full_name, role: r.role, avatar: r.avatar ?? null }, size: 36, radius: 8 }),
                  h(
                    'div',
                    { className: 'mail-student-info' },
                    hasClassHierarchy
                      ? h('span', { className: 'mail-student-name' }, h('span', { className: 'mail-student-last' }, lastName.toUpperCase()), firstNames ? h('span', null, ` ${firstNames}`) : null)
                      : h('span', { className: 'mail-student-name' }, r.full_name),
                    h('small', { className: 'mail-student-meta' }, r.identifiant ? h('span', { className: 'mono-id' }, r.identifiant) : r.detail),
                  ),
                );
              }),
            );

        replaceContent(listContainer, listBody);
        const btnWrap = root.querySelector('.mail-select-all-slot');
        if (btnWrap) replaceContent(btnWrap, selectAllBtn);
      }

      const classSelectedCount = activeClassGroup
        ? activeClassGroup.members.filter((m) => selectedSet.has(m.id)).length
        : selectedIds.length;

      replaceContent(
        root,
        PageHeader({
          title: activeClassGroup ? activeClassGroup.name : 'Destinataires',
          subtitle: hasClassHierarchy
            ? `Triés par nom de famille · ${classSelectedCount} sélectionné${classSelectedCount > 1 ? 's' : ''}`
            : `${selectedIds.length} sélectionné${selectedIds.length > 1 ? 's' : ''}`,
          action: h(
            'div',
            { className: 'table-actions' },
            hasClassHierarchy
              ? h('button', {
                  type: 'button',
                  className: 'btn',
                  onClick: () => {
                    studentSearch = '';
                    view = 'pick_class';
                    render();
                  },
                }, 'Autre classe')
              : null,
            h(
              'button',
              { type: 'button', className: 'btn btn-primary', onClick: () => { view = 'compose'; render(); } },
              selectedIds.length > 0 ? `Confirmer (${selectedIds.length})` : 'Terminer',
            ),
          ),
        }),
        h(
          'section',
          { className: 'panel' },
          h(
            'div',
            { className: 'mail-student-toolbar' },
            SearchBar({
              value: studentSearch,
              onChange: (val) => {
                studentSearch = val;
                drawStudentPickerList();
              },
              label: hasClassHierarchy ? 'Rechercher un élève' : 'Rechercher un destinataire',
              placeholder: hasClassHierarchy ? 'Rechercher par nom, prénom ou identifiant…' : 'Rechercher par nom ou matière…',
            }),
            h('span', { className: 'mail-select-all-slot' }),
          ),
          listContainer,
        ),
        toastNode,
      );
      drawStudentPickerList();
      return;
    }

    if (view === 'compose') {
      const visibleChips = selectedRecipients.slice(0, MAX_VISIBLE_CHIPS);
      const extraCount = selectedRecipients.length - visibleChips.length;

      const subjectHint = h('em', null, `${draftSubject.length} / 160`);
      const bodyHint = h('em', null, `${draftBody.length} / 4 000`);

      const form = h(
        'form',
        {
          className: 'panel mail-compose-page',
          onSubmit: async (event) => {
            event.preventDefault();
            if (selectedRecipients.length === 0) {
              composeError = 'Sélectionnez au moins un destinataire.';
              render();
              return;
            }
            if (!draftSubject.trim()) {
              composeError = 'Indiquez l’objet du message.';
              render();
              return;
            }
            if (!draftBody.trim()) {
              composeError = 'Écrivez votre message.';
              render();
              return;
            }
            composeBusy = true;
            composeError = null;
            render();
            try {
              const count = await sendMailToRecipients({
                from: profile,
                recipients: selectedRecipients,
                subject: draftSubject.trim(),
                body: draftBody.trim(),
                priority: draftPriority,
              });
              selectedIds = [];
              draftSubject = '';
              draftBody = '';
              draftPriority = 'normal';
              folder = 'sent';
              view = 'list';
              showToast(count > 1 ? `${count} messages envoyés` : 'Message envoyé');
            } catch (e) {
              composeError = e instanceof Error ? e.message : 'Envoi impossible.';
            } finally {
              composeBusy = false;
              if (alive) render();
            }
          },
        },
        h(
          'div',
          { className: 'mail-compose-body' },
          h(
            'div',
            { className: 'mail-field-block' },
            h(
              'div',
              { className: 'mail-field-label-row' },
              h(
                'span',
                { className: 'mail-field-label' },
                'Destinataires',
                selectedRecipients.length > 0 ? h('span', { className: 'mail-field-count' }, ` · ${selectedRecipients.length}`) : null,
              ),
              selectedRecipients.length > 1
                ? h('button', {
                    type: 'button',
                    className: 'mail-clear-link',
                    disabled: composeBusy,
                    onClick: () => {
                      selectedIds = [];
                      render();
                    },
                  }, 'Tout effacer')
                : null,
            ),
            h(
              'div',
              { className: 'mail-recipient-box' },
              h(
                'div',
                { className: 'mail-recipient-chips' },
                selectedRecipients.length === 0
                  ? h('span', { className: 'mail-recipient-placeholder' }, 'Aucun destinataire sélectionné')
                  : [
                      ...visibleChips.map((r) =>
                        h(
                          'span',
                          { className: 'mail-recipient-chip' },
                          h('span', null, r.full_name),
                          h('button', {
                            type: 'button',
                            'aria-label': `Retirer ${r.full_name}`,
                            disabled: composeBusy,
                            onClick: () => toggleRecipient(r.id),
                          }, X({ size: 13 })),
                        ),
                      ),
                      extraCount > 0 ? h('span', { className: 'mail-recipient-more' }, `+${extraCount} autre${extraCount > 1 ? 's' : ''}`) : null,
                    ],
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'btn',
                  disabled: composeBusy || recipients.length === 0,
                  onClick: () => {
                    studentSearch = '';
                    if (hasClassHierarchy) {
                      view = 'pick_class';
                    } else {
                      activeClassId = null;
                      view = 'pick_students';
                    }
                    render();
                  },
                },
                Users({ size: 15 }),
                selectedRecipients.length === 0 ? ' Choisir des destinataires' : ' Modifier',
              ),
            ),
          ),
          h('div', { className: 'mail-mention-row' }, buildMentionPicker()),
          h(
            'label',
            { className: 'field' },
            h('span', { className: 'field-label' }, h('span', null, 'Objet'), subjectHint),
            h('input', {
              type: 'text',
              maxLength: 160,
              value: draftSubject,
              disabled: composeBusy,
              placeholder: 'Ex. Consignes pour le prochain cours',
              onInput: (e) => {
                draftSubject = e.currentTarget.value;
                subjectHint.textContent = `${draftSubject.length} / 160`;
              },
            }),
          ),
          h(
            'label',
            { className: 'field' },
            h('span', { className: 'field-label' }, h('span', null, 'Message'), bodyHint),
            h('textarea', {
              rows: 10,
              maxLength: 4000,
              value: draftBody,
              disabled: composeBusy,
              placeholder: 'Rédigez votre message…',
              onInput: (e) => {
                draftBody = e.currentTarget.value;
                bodyHint.textContent = `${draftBody.length} / 4 000`;
              },
            }),
          ),
          composeError ? h('div', { className: 'form-error' }, composeError) : null,
          h(
            'div',
            { className: 'mail-compose-actions' },
            h(
              'button',
              { type: 'submit', className: 'btn btn-primary', disabled: composeBusy },
              Send({ size: 15 }),
              composeBusy
                ? ' Envoi…'
                : selectedRecipients.length > 1
                  ? ` Envoyer (${selectedRecipients.length})`
                  : ' Envoyer',
            ),
          ),
        ),
      );

      replaceContent(
        root,
        PageHeader({ title: 'Nouveau message', subtitle: 'Message texte uniquement · sans pièce jointe' }),
        form,
        toastNode,
      );
      return;
    }

    if (view === 'read' && selectedMail) {
      const isIncoming = selectedMail.to_id === profile.id;
      const peerName = isIncoming ? selectedMail.from_name : selectedMail.to_name;
      const peerId = isIncoming ? selectedMail.from_id : selectedMail.to_id;
      const peerRole = isIncoming ? selectedMail.from_role : selectedMail.to_role;
      const peerAvatar = recipientById[peerId]?.avatar ?? null;

      const threadMessages = allVisible
        .filter((m) => m.thread_id === selectedMail.thread_id)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));

      const replyTextarea = h('textarea', {
        rows: 5,
        maxLength: 4000,
        value: replyBody,
        placeholder: 'Rédigez votre réponse…',
        onInput: (e) => { replyBody = e.currentTarget.value; },
      });

      replaceContent(
        root,
        PageHeader({
          title: selectedMail.subject,
          subtitle: `${mailRoleLabel(peerRole)} · ${peerName}`,
          action: h(
            'div',
            { className: 'table-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'btn btn-primary',
                onClick: () => {
                  replyOpen = true;
                  replyError = null;
                  render();
                  setTimeout(() => replyTextarea.focus(), 0);
                },
              },
              Reply({ size: 15 }),
              ' Répondre',
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger',
                onClick: () => {
                  const target = selectedMail;
                  openConfirmDialog({
                    title: 'Supprimer ce message ?',
                    message: 'Le message sera retiré de votre boîte mail.',
                    confirmLabel: 'Supprimer',
                    danger: true,
                    onConfirm: async () => {
                      try {
                        await softDeleteMail(target, profile.id);
                        if (selectedMailId === target.id) {
                          selectedMailId = null;
                          view = 'list';
                        }
                        showToast('Message supprimé');
                      } catch {
                        showToast('Suppression impossible');
                      }
                    },
                  });
                },
              },
              Trash2({ size: 15 }),
              ' Supprimer',
            ),
          ),
        }),
        selectedMail.priority !== 'normal'
          ? h('div', { className: 'mail-thread-mention' }, PriorityMention(selectedMail.priority))
          : null,
        h(
          'div',
          { className: 'mail-thread' },
          ...threadMessages.map((msg) => {
            const mine = msg.from_id === profile.id;
            const avatar = mine ? (profile.avatar ?? null) : (recipientById[msg.from_id]?.avatar ?? peerAvatar);
            return h(
              'article',
              { className: `panel mail-message${mine ? ' mail-message-mine' : ''}` },
              h(
                'div',
                { className: 'mail-message-head' },
                UserAvatar({ profile: { id: msg.from_id, full_name: msg.from_name, role: msg.from_role, avatar }, size: 34, radius: 8 }),
                h(
                  'div',
                  { className: 'mail-message-meta' },
                  h('div', { className: 'mail-message-sender' }, h('strong', null, mine ? 'Vous' : msg.from_name), h('span', { className: 'muted' }, `· ${mailRoleLabel(msg.from_role)}`)),
                  h('small', { className: 'muted' }, `À ${msg.to_id === profile.id ? 'vous' : msg.to_name} · ${formatDateTime(msg.created_at)}`),
                ),
              ),
              h('p', { className: 'mail-message-body' }, msg.body),
            );
          }),
        ),
        replyOpen
          ? h(
              'form',
              {
                className: 'panel mail-reply-panel',
                onSubmit: async (event) => {
                  event.preventDefault();
                  const cleanBody = replyBody.trim();
                  if (!cleanBody) {
                    replyError = 'Écrivez votre réponse avant d’envoyer.';
                    render();
                    return;
                  }
                  const subject = selectedMail.subject.startsWith('Re:') ? selectedMail.subject : `Re: ${selectedMail.subject}`;
                  replyBusy = true;
                  replyError = null;
                  render();
                  try {
                    await sendMailMessage({
                      threadId: selectedMail.thread_id,
                      from: profile,
                      to: { id: peerId, full_name: peerName, role: peerRole },
                      subject,
                      body: cleanBody,
                      priority: selectedMail.priority,
                    });
                    replyBody = '';
                    replyOpen = false;
                    showToast('Réponse envoyée');
                  } catch (e) {
                    replyError = e instanceof Error ? e.message : 'Envoi impossible.';
                  } finally {
                    replyBusy = false;
                    if (alive) render();
                  }
                },
              },
              h('div', { className: 'panel-head' }, h('h2', null, `Répondre à ${peerName}`)),
              h(
                'div',
                { className: 'panel-body' },
                Field({ label: 'Message texte', hint: '4 000 car. max', control: replyTextarea }),
                replyError ? h('div', { className: 'form-error' }, replyError) : null,
                h(
                  'div',
                  { className: 'modal-actions' },
                  h('button', { type: 'button', className: 'btn', disabled: replyBusy, onClick: () => { replyOpen = false; replyError = null; render(); } }, 'Annuler'),
                  h('button', { type: 'submit', className: 'btn btn-primary', disabled: replyBusy }, Send({ size: 15 }), replyBusy ? ' Envoi…' : ' Envoyer'),
                ),
              ),
            )
          : null,
        toastNode,
      );
      return;
    }

    // List view
    const listWrap = h('div');
    function drawListItems() {
      const base = folder === 'inbox' ? visibleInbox : folder === 'important' ? visibleImportant : visibleSent;
      const q = search.trim().toLowerCase();
      const filtered = !q
        ? base
        : base.filter((m) => {
            const peer = folder === 'sent' ? m.to_name : m.from_name;
            const mention = m.priority === 'normal' ? '' : mailPriorityLabel(m.priority).toLowerCase();
            return m.subject.toLowerCase().includes(q) || m.body.toLowerCase().includes(q) || peer.toLowerCase().includes(q) || mention.includes(q);
          });

      if (filtered.length === 0) {
        replaceContent(
          listWrap,
          EmptyState({
            icon: Inbox({ size: 22 }),
            title:
              folder === 'inbox'
                ? 'Aucun message reçu'
                : folder === 'important'
                  ? 'Aucun message important ou urgent'
                  : 'Aucun message envoyé',
            hint: recipients.length === 0 ? emptyRecipientsText : 'Les messages échangés apparaîtront ici en texte uniquement.',
          }),
        );
        return;
      }

      replaceContent(
        listWrap,
        h(
          'div',
          { className: 'mail-list', role: 'list' },
          ...filtered.map((mail) => {
            const isSent = folder === 'sent';
            const unread = !isSent && !mail.read_by_recipient;
            const peerId = isSent ? mail.to_id : mail.from_id;
            const peerName = isSent ? mail.to_name : mail.from_name;
            const peerRole = isSent ? mail.to_role : mail.from_role;
            const peerAvatar = recipientById[peerId]?.avatar ?? null;
            return h(
              'button',
              {
                type: 'button',
                role: 'listitem',
                className: `mail-row${unread ? ' mail-row-unread' : ''}`,
                onClick: () => {
                  selectedMailId = mail.id;
                  view = 'read';
                  replyOpen = false;
                  replyBody = '';
                  replyError = null;
                  if (mail.to_id === profile.id && !mail.read_by_recipient) {
                    void markMailRead(mail.id).catch(() => undefined);
                  }
                  render();
                },
              },
              UserAvatar({ profile: { id: peerId, full_name: peerName, role: peerRole, avatar: peerAvatar }, size: 36, radius: 8 }),
              h(
                'div',
                { className: 'mail-row-main' },
                h(
                  'div',
                  { className: 'mail-row-top' },
                  h(
                    'span',
                    { className: 'mail-row-peer' },
                    unread ? h('span', { className: 'mail-unread-dot', 'aria-label': 'Non lu' }) : null,
                    h('strong', null, isSent ? `À : ${peerName}` : peerName),
                    h('small', { className: 'muted' }, `· ${mailRoleLabel(peerRole)}`),
                  ),
                  h('time', { className: 'mail-row-date', dateTime: mail.created_at }, formatMailDate(mail.created_at)),
                ),
                h(
                  'div',
                  { className: 'mail-row-subject-line' },
                  h('span', { className: 'mail-row-subject' }, mail.subject),
                  PriorityMention(mail.priority),
                ),
                h('div', { className: 'mail-row-snippet' }, mail.body),
              ),
            );
          }),
        ),
      );
    }

    replaceContent(
      root,
      PageHeader({
        title: 'Boîte mail',
        subtitle,
        action: h(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary',
            disabled: recipients.length === 0,
            onClick: () => {
              selectedIds = [];
              activeClassId = null;
              studentSearch = '';
              draftPriority = 'normal';
              draftSubject = '';
              draftBody = '';
              composeError = null;
              view = 'compose';
              render();
            },
          },
          MailPlus({ size: 15 }),
          ' Nouveau message',
        ),
      }),
      h(
        'section',
        { className: 'panel' },
        h(
          'div',
          { className: 'mail-toolbar' },
          FilterTabs({
            value: folder,
            onChange: (next) => {
              folder = next;
              render();
            },
            label: 'Dossiers',
            options: [
              { id: 'inbox', label: 'Boîte de réception', count: unreadCount > 0 ? unreadCount : visibleInbox.length },
              { id: 'important', label: 'Importants', count: visibleImportant.length },
              { id: 'sent', label: 'Envoyés', count: visibleSent.length },
            ],
          }),
          SearchBar({
            value: search,
            onChange: (val) => {
              search = val;
              drawListItems();
            },
            label: 'Rechercher dans la boîte mail',
            placeholder: 'Objet, nom, mention ou texte…',
          }),
        ),
        listWrap,
      ),
      toastNode,
    );
    drawListItems();
  }

  const onDocClick = () => {
    if (mentionOpen) {
      mentionOpen = false;
      render();
    }
  };
  const onDocKey = (e) => {
    if (e.key === 'Escape' && mentionOpen) {
      mentionOpen = false;
      render();
    }
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKey);

  const unsubReceived = onSnapshot(
    mailReceivedQuery(profile.id),
    (snap) => {
      received = mapMailDocs(snap.docs);
      if (alive) render();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'mail_messages'),
  );
  const unsubSent = onSnapshot(
    mailSentQuery(profile.id),
    (snap) => {
      sent = mapMailDocs(snap.docs);
      if (alive) render();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'mail_messages'),
  );

  render();

  return {
    el: root,
    reset() {
      view = 'list';
      selectedMailId = null;
      replyOpen = false;
      replyBody = '';
      replyError = null;
      composeError = null;
      studentSearch = '';
      render();
    },
    cleanup() {
      alive = false;
      if (toastTimer) window.clearTimeout(toastTimer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKey);
      unsubReceived();
      unsubSent();
    },
  };
}
