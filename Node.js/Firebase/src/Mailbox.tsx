import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { onSnapshot } from 'firebase/firestore';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Inbox,
  MailPlus,
  Reply,
  Send,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { ConfirmDialog, EmptyState, Field, FilterTabs, PageHeader, SearchBar } from '@/components/ui';
import { handleFirestoreError, OperationType } from '@/lib/firebase';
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
  type MailMessage,
  type MailPriority,
  type MailRecipient,
} from '@/lib/mail';
import { formatDateTime, type ClassInfo, type Profile } from '@/types';

type Folder = 'inbox' | 'sent' | 'important';
type MailView = 'list' | 'read' | 'compose' | 'pick_class' | 'pick_students';

const UNASSIGNED_CLASS_ID = '__unassigned__';
const MAX_VISIBLE_CHIPS = 8;

function PriorityMention({ priority }: { priority: MailPriority }) {
  if (priority === 'normal') return null;
  return (
    <span className={`mail-mention mail-mention-${priority}`}>
      <span className="mail-mention-dot" aria-hidden="true" />
      {mailPriorityLabel(priority)}
    </span>
  );
}

function MentionPicker({
  value,
  disabled,
  onChange,
}: {
  value: MailPriority;
  disabled: boolean;
  onChange: (next: MailPriority) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const rankedMentions = MAIL_PRIORITIES.filter((p) => p.id !== 'normal');
  const noneOption = MAIL_PRIORITIES.find((p) => p.id === 'normal');
  const current = MAIL_PRIORITIES.find((p) => p.id === value);

  const pick = (next: MailPriority): void => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="mail-mention-picker">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`mail-mention-trigger${value !== 'normal' ? ` tone-${value}` : ''}`}
        onClick={() => setOpen((prev) => !prev)}
      >
        {value === 'normal' ? (
          <Tag size={14} aria-hidden="true" />
        ) : (
          <span className="mail-mention-dot" aria-hidden="true" />
        )}
        <span className="mail-mention-trigger-label">
          {value === 'normal' ? 'Ajouter une mention' : `Mention : ${current?.label ?? ''}`}
        </span>
        <ChevronDown
          size={14}
          className={`mail-mention-chevron${open ? ' open' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="mail-mention-panel" role="menu" aria-label="Choisir une mention">
          <div className="mail-mention-panel-head">Par ordre d’importance</div>
          {rankedMentions.map((option) => {
            const active = value === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                className={`mail-mention-option tone-${option.id}${active ? ' on' : ''}`}
                onClick={() => pick(option.id)}
              >
                <span className="mail-mention-dot" aria-hidden="true" />
                <span className="mail-mention-option-copy">
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </span>
                {active && <Check size={14} className="mail-mention-check" aria-hidden="true" />}
              </button>
            );
          })}
          {noneOption && (
            <>
              <div className="mail-mention-divider" role="separator" />
              <button
                type="button"
                role="menuitemradio"
                aria-checked={value === 'normal'}
                className={`mail-mention-option mail-mention-option-none${value === 'normal' ? ' on' : ''}`}
                onClick={() => pick('normal')}
              >
                <span className="mail-mention-option-copy">
                  <strong>{noneOption.label}</strong>
                  <small>{noneOption.hint}</small>
                </span>
                {value === 'normal' && <Check size={14} className="mail-mention-check" aria-hidden="true" />}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function Mailbox({
  profile,
  recipients,
  classes = [],
  subtitle,
  emptyRecipientsText,
  resetSignal = 0,
  onDetailChange,
}: {
  profile: Profile;
  recipients: MailRecipient[];
  classes?: ClassInfo[];
  subtitle: string;
  emptyRecipientsText: string;
  resetSignal?: number;
  onDetailChange?: (label: string | null) => void;
}) {
  const [view, setView] = useState<MailView>('list');
  const [folder, setFolder] = useState<Folder>('inbox');
  const [received, setReceived] = useState<MailMessage[]>([]);
  const [sent, setSent] = useState<MailMessage[]>([]);
  const [search, setSearch] = useState('');
  const [selectedMailId, setSelectedMailId] = useState<string | null>(null);

  // Compose draft state (persists while jumping to pick_class / pick_students)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeClassId, setActiveClassId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState('');
  const [draftPriority, setDraftPriority] = useState<MailPriority>('normal');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [composeError, setComposeError] = useState<string | null>(null);
  const [composeBusy, setComposeBusy] = useState(false);

  // Reply / delete state
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<MailMessage | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (label: string): void => {
    setToast(label);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    setView('list');
    setSelectedMailId(null);
    setReplyOpen(false);
    setReplyBody('');
    setReplyError(null);
    setComposeError(null);
    setStudentSearch('');
  }, [resetSignal]);

  useEffect(() => {
    const unsubReceived = onSnapshot(
      mailReceivedQuery(profile.id),
      (snap) => setReceived(mapMailDocs(snap.docs)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'mail_messages'),
    );
    const unsubSent = onSnapshot(
      mailSentQuery(profile.id),
      (snap) => setSent(mapMailDocs(snap.docs)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'mail_messages'),
    );
    return () => {
      unsubReceived();
      unsubSent();
    };
  }, [profile.id]);

  const visibleInbox = useMemo(
    () => received.filter((m) => !m.deleted_by_recipient),
    [received],
  );
  const visibleSent = useMemo(
    () => sent.filter((m) => !m.deleted_by_sender),
    [sent],
  );
  const visibleImportant = useMemo(
    () => visibleInbox.filter((m) => m.priority === 'important' || m.priority === 'urgent'),
    [visibleInbox],
  );
  const unreadCount = useMemo(
    () => visibleInbox.filter((m) => !m.read_by_recipient).length,
    [visibleInbox],
  );

  const allVisible = useMemo(() => {
    const map = new Map<string, MailMessage>();
    for (const m of visibleInbox) map.set(m.id, m);
    for (const m of visibleSent) map.set(m.id, m);
    return [...map.values()];
  }, [visibleInbox, visibleSent]);

  const selectedMail = useMemo(
    () => allVisible.find((m) => m.id === selectedMailId) ?? null,
    [allVisible, selectedMailId],
  );

  const recipientById = useMemo(
    () => Object.fromEntries(recipients.map((r) => [r.id, r])),
    [recipients],
  );

  const selectedRecipients = useMemo(
    () => selectedIds.map((id) => recipientById[id]).filter((r): r is MailRecipient => Boolean(r)),
    [selectedIds, recipientById],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const hasClassHierarchy = useMemo(
    () => classes.length > 0 && recipients.some((r) => r.role === 'student'),
    [classes.length, recipients],
  );

  const classGroups = useMemo(() => {
    if (!hasClassHierarchy) return [];
    const byClass = new Map<string, MailRecipient[]>();
    for (const c of classes) byClass.set(c.id, []);
    const unassigned: MailRecipient[] = [];

    for (const r of recipients) {
      if (r.class_id && byClass.has(r.class_id)) {
        byClass.get(r.class_id)!.push(r);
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
      const selectedCount = members.filter((m) => selectedSet.has(m.id)).length;
      return { id: c.id, name: c.name, members, selectedCount };
    });

    if (unassigned.length > 0) {
      const members = sortRecipientsByLastName(unassigned);
      const selectedCount = members.filter((m) => selectedSet.has(m.id)).length;
      groups.push({ id: UNASSIGNED_CLASS_ID, name: 'Sans classe', members, selectedCount });
    }

    return groups;
  }, [hasClassHierarchy, classes, recipients, selectedSet]);

  const activeClassGroup = useMemo(
    () => classGroups.find((g) => g.id === activeClassId) ?? null,
    [classGroups, activeClassId],
  );

  useEffect(() => {
    if (view === 'read' && selectedMail) {
      onDetailChange?.(selectedMail.subject);
    } else if (view === 'compose') {
      onDetailChange?.('Nouveau message');
    } else if (view === 'pick_class') {
      onDetailChange?.('Choisir une classe');
    } else if (view === 'pick_students') {
      onDetailChange?.(activeClassGroup ? activeClassGroup.name : 'Choisir des destinataires');
    } else {
      onDetailChange?.(null);
    }
  }, [view, selectedMail, activeClassGroup, onDetailChange]);

  const threadMessages = useMemo(() => {
    if (!selectedMail) return [];
    return allVisible
      .filter((m) => m.thread_id === selectedMail.thread_id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }, [allVisible, selectedMail]);

  const listItems = useMemo(() => {
    const base = folder === 'inbox'
      ? visibleInbox
      : folder === 'important'
        ? visibleImportant
        : visibleSent;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((m) => {
      const peer = folder === 'sent' ? m.to_name : m.from_name;
      const mention = m.priority === 'normal' ? '' : mailPriorityLabel(m.priority).toLowerCase();
      return (
        m.subject.toLowerCase().includes(q)
        || m.body.toLowerCase().includes(q)
        || peer.toLowerCase().includes(q)
        || mention.includes(q)
      );
    });
  }, [folder, visibleInbox, visibleImportant, visibleSent, search]);

  const openMail = (mail: MailMessage): void => {
    setSelectedMailId(mail.id);
    setView('read');
    setReplyOpen(false);
    setReplyBody('');
    setReplyError(null);
    if (mail.to_id === profile.id && !mail.read_by_recipient) {
      void markMailRead(mail.id).catch(() => undefined);
    }
  };

  const startNewCompose = (): void => {
    setSelectedIds([]);
    setActiveClassId(null);
    setStudentSearch('');
    setDraftPriority('normal');
    setDraftSubject('');
    setDraftBody('');
    setComposeError(null);
    setView('compose');
  };

  const openRecipientPicker = (): void => {
    setStudentSearch('');
    if (hasClassHierarchy) {
      setView('pick_class');
    } else {
      setActiveClassId(null);
      setView('pick_students');
    }
  };

  const toggleRecipient = (id: string): void => {
    setSelectedIds((prev) => (
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    ));
  };

  const handleComposeSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (selectedRecipients.length === 0) {
      setComposeError('Sélectionnez au moins un destinataire.');
      return;
    }
    if (!draftSubject.trim()) {
      setComposeError('Indiquez l’objet du message.');
      return;
    }
    if (!draftBody.trim()) {
      setComposeError('Écrivez votre message.');
      return;
    }

    setComposeBusy(true);
    setComposeError(null);
    try {
      const count = await sendMailToRecipients({
        from: profile,
        recipients: selectedRecipients,
        subject: draftSubject.trim(),
        body: draftBody.trim(),
        priority: draftPriority,
      });
      setSelectedIds([]);
      setDraftSubject('');
      setDraftBody('');
      setDraftPriority('normal');
      setFolder('sent');
      setView('list');
      showToast(count > 1 ? `${count} messages envoyés` : 'Message envoyé');
    } catch (e) {
      setComposeError(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setComposeBusy(false);
    }
  };

  const handleReplySubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!selectedMail) return;
    const cleanBody = replyBody.trim();
    if (!cleanBody) {
      setReplyError('Écrivez votre réponse avant d’envoyer.');
      return;
    }

    const peerId = selectedMail.from_id === profile.id ? selectedMail.to_id : selectedMail.from_id;
    const peerName = selectedMail.from_id === profile.id ? selectedMail.to_name : selectedMail.from_name;
    const peerRole = selectedMail.from_id === profile.id ? selectedMail.to_role : selectedMail.from_role;
    const subject = selectedMail.subject.startsWith('Re:')
      ? selectedMail.subject
      : `Re: ${selectedMail.subject}`;

    setReplyBusy(true);
    setReplyError(null);
    try {
      await sendMailMessage({
        threadId: selectedMail.thread_id,
        from: profile,
        to: { id: peerId, full_name: peerName, role: peerRole },
        subject,
        body: cleanBody,
        priority: selectedMail.priority,
      });
      setReplyBody('');
      setReplyOpen(false);
      showToast('Réponse envoyée');
    } catch (e) {
      setReplyError(e instanceof Error ? e.message : 'Envoi impossible.');
    } finally {
      setReplyBusy(false);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    const target = toDelete;
    if (!target) return;
    try {
      await softDeleteMail(target, profile.id);
      if (selectedMailId === target.id) {
        setSelectedMailId(null);
        setView('list');
      }
      showToast('Message supprimé');
    } catch {
      showToast('Suppression impossible');
    } finally {
      setToDelete(null);
    }
  };

  // --- Dedicated full-page: Choose a class ---
  if (view === 'pick_class') {
    return (
      <>
        <PageHeader
          title="Choisir une classe"
          subtitle="Sélectionnez une classe pour cocher vos destinataires"
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setView('compose')}
            >
              {selectedIds.length > 0 ? `Confirmer (${selectedIds.length})` : 'Terminer'}
            </button>
          }
        />

        {classGroups.length === 0 ? (
          <section className="panel">
            <EmptyState
              icon={<Users size={22} />}
              title="Aucune classe disponible"
              hint={emptyRecipientsText}
            />
          </section>
        ) : (
          <div className="settings-menu-list classes-menu-list" role="navigation" aria-label="Liste des classes">
            {classGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className="settings-menu-card"
                onClick={() => {
                  setActiveClassId(group.id);
                  setStudentSearch('');
                  setView('pick_students');
                }}
              >
                <span className="settings-menu-icon" aria-hidden="true">
                  <Users size={18} />
                </span>
                <span className="settings-menu-body">
                  <strong>{group.name}</strong>
                  <span>
                    {group.members.length} élève{group.members.length > 1 ? 's' : ''}
                    {group.selectedCount > 0 ? ` · ${group.selectedCount} sélectionné${group.selectedCount > 1 ? 's' : ''}` : ''}
                  </span>
                </span>
                <ChevronRight size={17} className="settings-menu-arrow" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}

        {toast && <div className="msg-toast" role="status" aria-live="polite">{toast}</div>}
      </>
    );
  }

  // --- Dedicated full-page: Pick students (sorted by last name) or staff recipients ---
  if (view === 'pick_students') {
    const baseList = hasClassHierarchy
      ? (activeClassGroup?.members ?? [])
      : recipients;

    const q = studentSearch.trim().toLowerCase();
    const filteredList = q
      ? baseList.filter((r) => (
        r.full_name.toLowerCase().includes(q)
        || (r.identifiant ?? '').toLowerCase().includes(q)
        || r.detail.toLowerCase().includes(q)
      ))
      : baseList;

    const allFilteredSelected =
      filteredList.length > 0 && filteredList.every((r) => selectedSet.has(r.id));

    const toggleSelectAllVisible = (): void => {
      if (filteredList.length === 0) return;
      const visibleIds = filteredList.map((r) => r.id);
      if (allFilteredSelected) {
        const drop = new Set(visibleIds);
        setSelectedIds((prev) => prev.filter((id) => !drop.has(id)));
      } else {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          for (const id of visibleIds) next.add(id);
          return [...next];
        });
      }
    };

    const classSelectedCount = activeClassGroup
      ? activeClassGroup.members.filter((m) => selectedSet.has(m.id)).length
      : selectedIds.length;

    return (
      <>
        <PageHeader
          title={activeClassGroup ? activeClassGroup.name : 'Destinataires'}
          subtitle={
            hasClassHierarchy
              ? `Triés par nom de famille · ${classSelectedCount} sélectionné${classSelectedCount > 1 ? 's' : ''}`
              : `${selectedIds.length} sélectionné${selectedIds.length > 1 ? 's' : ''}`
          }
          action={
            <div className="table-actions">
              {hasClassHierarchy && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setStudentSearch('');
                    setView('pick_class');
                  }}
                >
                  Autre classe
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setView('compose')}
              >
                {selectedIds.length > 0 ? `Confirmer (${selectedIds.length})` : 'Terminer'}
              </button>
            </div>
          }
        />

        <section className="panel">
          <div className="mail-student-toolbar">
            <SearchBar
              value={studentSearch}
              onChange={setStudentSearch}
              label={hasClassHierarchy ? 'Rechercher un élève' : 'Rechercher un destinataire'}
              placeholder={hasClassHierarchy ? 'Rechercher par nom, prénom ou identifiant…' : 'Rechercher par nom ou matière…'}
            />
            {filteredList.length > 0 && (
              <button
                type="button"
                className="btn"
                onClick={toggleSelectAllVisible}
              >
                <Check size={15} />
                {allFilteredSelected ? 'Tout désélectionner' : 'Tout sélectionner'}
              </button>
            )}
          </div>

          {filteredList.length === 0 ? (
            <EmptyState
              icon={<Users size={22} />}
              title={hasClassHierarchy ? 'Aucun élève trouvé' : 'Aucun destinataire trouvé'}
              hint={q ? 'Essayez une autre recherche.' : emptyRecipientsText}
            />
          ) : (
            <div className="mail-student-list" role="listbox" aria-multiselectable="true">
              {filteredList.map((r) => {
                const checked = selectedSet.has(r.id);
                const { firstNames, lastName } = splitPersonName(r.full_name);

                return (
                  <button
                    key={r.id}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    className={`mail-student-row${checked ? ' selected' : ''}`}
                    onClick={() => toggleRecipient(r.id)}
                  >
                    <span className={`mail-check${checked ? ' on' : ''}`} aria-hidden="true">
                      {checked && <Check size={13} strokeWidth={3} />}
                    </span>
                    <UserAvatar
                      profile={{ id: r.id, full_name: r.full_name, role: r.role, avatar: r.avatar ?? null }}
                      size={36}
                      radius={8}
                    />
                    <div className="mail-student-info">
                      {hasClassHierarchy ? (
                        <span className="mail-student-name">
                          <span className="mail-student-last">{lastName.toUpperCase()}</span>
                          {firstNames && <span> {firstNames}</span>}
                        </span>
                      ) : (
                        <span className="mail-student-name">{r.full_name}</span>
                      )}
                      <small className="mail-student-meta">
                        {r.identifiant ? (
                          <span className="mono-id">{r.identifiant}</span>
                        ) : (
                          r.detail
                        )}
                      </small>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {toast && <div className="msg-toast" role="status" aria-live="polite">{toast}</div>}
      </>
    );
  }

  // --- Dedicated full-page: Compose new message (NO modal, NO back button) ---
  if (view === 'compose') {
    const visibleChips = selectedRecipients.slice(0, MAX_VISIBLE_CHIPS);
    const extraCount = selectedRecipients.length - visibleChips.length;

    return (
      <>
        <PageHeader
          title="Nouveau message"
          subtitle="Message texte uniquement · sans pièce jointe"
        />

        <form className="panel mail-compose-page" onSubmit={(event) => void handleComposeSubmit(event)}>
          <div className="mail-compose-body">
            <div className="mail-field-block">
              <div className="mail-field-label-row">
                <span className="mail-field-label">
                  Destinataires
                  {selectedRecipients.length > 0 && (
                    <span className="mail-field-count"> · {selectedRecipients.length}</span>
                  )}
                </span>
                {selectedRecipients.length > 1 && (
                  <button
                    type="button"
                    className="mail-clear-link"
                    disabled={composeBusy}
                    onClick={() => setSelectedIds([])}
                  >
                    Tout effacer
                  </button>
                )}
              </div>

              <div className="mail-recipient-box">
                <div className="mail-recipient-chips">
                  {selectedRecipients.length === 0 ? (
                    <span className="mail-recipient-placeholder">
                      Aucun destinataire sélectionné
                    </span>
                  ) : (
                    <>
                      {visibleChips.map((r) => (
                        <span key={r.id} className="mail-recipient-chip">
                          <span>{r.full_name}</span>
                          <button
                            type="button"
                            aria-label={`Retirer ${r.full_name}`}
                            disabled={composeBusy}
                            onClick={() => toggleRecipient(r.id)}
                          >
                            <X size={13} />
                          </button>
                        </span>
                      ))}
                      {extraCount > 0 && (
                        <span className="mail-recipient-more">+{extraCount} autre{extraCount > 1 ? 's' : ''}</span>
                      )}
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className="btn"
                  disabled={composeBusy || recipients.length === 0}
                  onClick={openRecipientPicker}
                >
                  <Users size={15} />
                  {selectedRecipients.length === 0 ? 'Choisir des destinataires' : 'Modifier'}
                </button>
              </div>
            </div>

            <div className="mail-mention-row">
              <MentionPicker
                value={draftPriority}
                disabled={composeBusy}
                onChange={setDraftPriority}
              />
            </div>

            <Field label="Objet" hint={`${draftSubject.length} / 160`}>
              <input
                type="text"
                maxLength={160}
                value={draftSubject}
                disabled={composeBusy}
                onChange={(e) => setDraftSubject(e.target.value)}
                placeholder="Ex. Consignes pour le prochain cours"
              />
            </Field>

            <Field label="Message" hint={`${draftBody.length} / 4 000`}>
              <textarea
                rows={10}
                maxLength={4000}
                value={draftBody}
                disabled={composeBusy}
                onChange={(e) => setDraftBody(e.target.value)}
                placeholder="Rédigez votre message…"
              />
            </Field>

            {composeError && <div className="form-error">{composeError}</div>}

            <div className="mail-compose-actions">
              <button type="submit" className="btn btn-primary" disabled={composeBusy}>
                <Send size={15} />
                {composeBusy
                  ? 'Envoi…'
                  : selectedRecipients.length > 1
                    ? `Envoyer (${selectedRecipients.length})`
                    : 'Envoyer'}
              </button>
            </div>
          </div>
        </form>

        {toast && <div className="msg-toast" role="status" aria-live="polite">{toast}</div>}
      </>
    );
  }

  // --- Dedicated full-page: Read thread ---
  if (view === 'read' && selectedMail) {
    const isIncoming = selectedMail.to_id === profile.id;
    const peerName = isIncoming ? selectedMail.from_name : selectedMail.to_name;
    const peerId = isIncoming ? selectedMail.from_id : selectedMail.to_id;
    const peerRole = isIncoming ? selectedMail.from_role : selectedMail.to_role;
    const peerAvatar = recipientById[peerId]?.avatar ?? null;

    return (
      <>
        <PageHeader
          title={selectedMail.subject}
          subtitle={`${mailRoleLabel(peerRole)} · ${peerName}`}
          action={
            <div className="table-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setReplyOpen(true);
                  setReplyError(null);
                }}
              >
                <Reply size={15} /> Répondre
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setToDelete(selectedMail)}
              >
                <Trash2 size={15} /> Supprimer
              </button>
            </div>
          }
        />

        {selectedMail.priority !== 'normal' && (
          <div className="mail-thread-mention">
            <PriorityMention priority={selectedMail.priority} />
          </div>
        )}

        <div className="mail-thread">
          {threadMessages.map((msg) => {
            const mine = msg.from_id === profile.id;
            const avatar = mine ? (profile.avatar ?? null) : (recipientById[msg.from_id]?.avatar ?? peerAvatar);
            return (
              <article key={msg.id} className={`panel mail-message${mine ? ' mail-message-mine' : ''}`}>
                <div className="mail-message-head">
                  <UserAvatar
                    profile={{ id: msg.from_id, full_name: msg.from_name, role: msg.from_role, avatar }}
                    size={34}
                    radius={8}
                  />
                  <div className="mail-message-meta">
                    <div className="mail-message-sender">
                      <strong>{mine ? 'Vous' : msg.from_name}</strong>
                      <span className="muted">· {mailRoleLabel(msg.from_role)}</span>
                    </div>
                    <small className="muted">
                      À {msg.to_id === profile.id ? 'vous' : msg.to_name} · {formatDateTime(msg.created_at)}
                    </small>
                  </div>
                </div>
                <p className="mail-message-body">{msg.body}</p>
              </article>
            );
          })}
        </div>

        {replyOpen && (
          <form className="panel mail-reply-panel" onSubmit={(event) => void handleReplySubmit(event)}>
            <div className="panel-head">
              <h2>Répondre à {peerName}</h2>
            </div>
            <div className="panel-body">
              <Field label="Message texte" hint="4 000 car. max">
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Rédigez votre réponse…"
                  autoFocus
                />
              </Field>
              {replyError && <div className="form-error">{replyError}</div>}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={replyBusy}
                  onClick={() => {
                    setReplyOpen(false);
                    setReplyError(null);
                  }}
                >
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={replyBusy}>
                  <Send size={15} /> {replyBusy ? 'Envoi…' : 'Envoyer'}
                </button>
              </div>
            </div>
          </form>
        )}

        {toDelete && (
          <ConfirmDialog
            open={Boolean(toDelete)}
            title="Supprimer ce message ?"
            message="Le message sera retiré de votre boîte mail."
            confirmLabel="Supprimer"
            danger
            onConfirm={() => void confirmDelete()}
            onClose={() => setToDelete(null)}
          />
        )}

        {toast && <div className="msg-toast" role="status" aria-live="polite">{toast}</div>}
      </>
    );
  }

  // --- Default view: Inbox / Important / Sent list ---
  return (
    <>
      <PageHeader
        title="Boîte mail"
        subtitle={subtitle}
        action={
          <button
            type="button"
            className="btn btn-primary"
            onClick={startNewCompose}
            disabled={recipients.length === 0}
          >
            <MailPlus size={15} /> Nouveau message
          </button>
        }
      />

      <section className="panel">
        <div className="mail-toolbar">
          <FilterTabs<Folder>
            value={folder}
            onChange={setFolder}
            label="Dossiers"
            options={[
              { id: 'inbox', label: 'Boîte de réception', count: unreadCount > 0 ? unreadCount : visibleInbox.length },
              { id: 'important', label: 'Importants', count: visibleImportant.length },
              { id: 'sent', label: 'Envoyés', count: visibleSent.length },
            ]}
          />
          <SearchBar
            value={search}
            onChange={setSearch}
            label="Rechercher dans la boîte mail"
            placeholder="Objet, nom, mention ou texte…"
          />
        </div>

        {listItems.length === 0 ? (
          <EmptyState
            icon={<Inbox size={22} />}
            title={
              folder === 'inbox'
                ? 'Aucun message reçu'
                : folder === 'important'
                  ? 'Aucun message important ou urgent'
                  : 'Aucun message envoyé'
            }
            hint={recipients.length === 0 ? emptyRecipientsText : 'Les messages échangés apparaîtront ici en texte uniquement.'}
          />
        ) : (
          <div className="mail-list" role="list">
            {listItems.map((mail) => {
              const isSent = folder === 'sent';
              const unread = !isSent && !mail.read_by_recipient;
              const peerId = isSent ? mail.to_id : mail.from_id;
              const peerName = isSent ? mail.to_name : mail.from_name;
              const peerRole = isSent ? mail.to_role : mail.from_role;
              const peerAvatar = recipientById[peerId]?.avatar ?? null;

              return (
                <button
                  key={mail.id}
                  type="button"
                  role="listitem"
                  className={`mail-row${unread ? ' mail-row-unread' : ''}`}
                  onClick={() => openMail(mail)}
                >
                  <UserAvatar
                    profile={{ id: peerId, full_name: peerName, role: peerRole, avatar: peerAvatar }}
                    size={36}
                    radius={8}
                  />
                  <div className="mail-row-main">
                    <div className="mail-row-top">
                      <span className="mail-row-peer">
                        {unread && <span className="mail-unread-dot" aria-label="Non lu" />}
                        <strong>{isSent ? `À : ${peerName}` : peerName}</strong>
                        <small className="muted">· {mailRoleLabel(peerRole)}</small>
                      </span>
                      <time className="mail-row-date" dateTime={mail.created_at}>
                        {formatMailDate(mail.created_at)}
                      </time>
                    </div>
                    <div className="mail-row-subject-line">
                      <span className="mail-row-subject">{mail.subject}</span>
                      <PriorityMention priority={mail.priority} />
                    </div>
                    <div className="mail-row-snippet">{mail.body}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {toast && <div className="msg-toast" role="status" aria-live="polite">{toast}</div>}
    </>
  );
}
