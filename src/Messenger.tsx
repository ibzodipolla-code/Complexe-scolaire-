import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { onSnapshot } from 'firebase/firestore';
import { ArrowLeft, Copy, Download, FileText, MessagesSquare, Mic, Paperclip, Send, Trash2, Users, X } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { Modal } from '@/components/ui';
import { compressChatImageToWebp } from '@/lib/imageWebp';
import { createSchoolFileUrl, isSafeMediaUrl, sanitizeDownloadName, uploadStaffAttachment } from '@/lib/storage';
import { handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  GENERAL,
  conversationKey,
  deleteStaffMessage,
  fetchStaff,
  fileLabel,
  formatClock,
  formatDayLabel,
  loadHiddenIds,
  loadHistory,
  loadUnread,
  messageInConversation,
  newId,
  saveHiddenIds,
  saveHistory,
  saveUnread,
  sendStaffMessage,
  staffMessagesQuery,
  type ChatMessage,
} from '@/lib/chat';
import type { Profile } from '@/types';

const ACCEPTED = 'image/*,.pdf,.doc,.docx';

function isImageMessage(msg: ChatMessage): boolean {
  if (msg.mimeType?.startsWith('image/')) return true;
  if (msg.path?.startsWith('data:image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(msg.fileName ?? '');
}

export default function Messenger({
  profile,
  resetSignal = 0,
  onConversationChange,
}: {
  profile: Profile;
  resetSignal?: number;
  onConversationChange?: (label: string | null) => void;
}) {
  const [people, setPeople] = useState<Profile[] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadHistory(profile.id));
  const [active, setActive] = useState<string>(GENERAL);
  const [chatOpen, setChatOpen] = useState(true);
  const [unread, setUnread] = useState<Record<string, number>>(() => loadUnread(profile.id));
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => loadHiddenIds(profile.id));
  const [staffSearch, setStaffSearch] = useState('');
  const [previewImage, setPreviewImage] = useState<{ src: string; name: string } | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [messageToDelete, setMessageToDelete] = useState<ChatMessage | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  const activeRef = useRef(active);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (label: string): void => {
    setToast(label);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  };

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    saveHiddenIds(profile.id, hiddenIds);
  }, [hiddenIds, profile.id]);

  useEffect(() => {
    if (!selectedMessage) return;
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') setSelectedMessage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedMessage]);

  useEffect(() => {
    setChatOpen(true);
  }, [resetSignal]);

  useEffect(() => {
    if (!chatOpen) {
      onConversationChange?.(null);
      return;
    }
    const label = active === GENERAL
      ? 'Canal général'
      : people?.find((p) => p.id === active)?.full_name ?? 'Discussion';
    onConversationChange?.(label);
  }, [chatOpen, active, people, onConversationChange]);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    saveHistory(profile.id, messages);
  }, [messages, profile.id]);

  useEffect(() => {
    saveUnread(profile.id, unread);
  }, [unread, profile.id]);

  useEffect(() => {
    if (!previewImage) return;
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewImage]);

  /* ---------- Liste du personnel ---------- */

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const staff = await fetchStaff();
        if (alive) setPeople(staff);
      } catch {
        if (alive) setPeople([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const colleagues = useMemo(
    () => (people ?? []).filter((item) => item.id !== profile.id),
    [people, profile.id],
  );

  const visibleColleagues = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return colleagues;
    return colleagues.filter((item) => item.full_name.toLowerCase().includes(q));
  }, [colleagues, staffSearch]);

  /* ---------- Temps réel Firestore ---------- */

  useEffect(() => {
    if (!profile.id || people === null) return;

    const unsubscribe = onSnapshot(
      staffMessagesQuery(),
      (snapshot) => {
        const incomingRows: ChatMessage[] = snapshot.docs
          .filter((d) => {
            const data = d.data();
            if (data.kind !== 'text' && data.kind !== 'file') return false;
            const mime = typeof data.mimeType === 'string' ? data.mimeType : '';
            const p = typeof data.path === 'string' ? data.path : '';
            if (mime.startsWith('video/') || p.startsWith('data:video/')) return false;
            return true;
          })
          .map((d) => {
            const data = d.data();
            const kind: 'text' | 'file' = data.kind === 'file' ? 'file' : 'text';
            return {
              id: d.id,
              from: String(data.from ?? ''),
              name: String(data.name ?? ''),
              to: String(data.to ?? GENERAL),
              kind,
              text: typeof data.text === 'string' ? data.text : undefined,
              path: typeof data.path === 'string' ? data.path : undefined,
              mimeType: typeof data.mimeType === 'string' ? data.mimeType : undefined,
              fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
              at: Number(data.at ?? Date.now()),
            };
          })
          .reverse();

        const incomingIds = new Set(incomingRows.map((row) => row.id));
        const oldestIncomingAt = incomingRows.length >= 150 ? (incomingRows[0]?.at ?? 0) : 0;

        setMessages((current) => {
          const byId = new Map<string, ChatMessage>();
          for (const existing of current) {
            if (deletedIdsRef.current.has(existing.id)) continue;
            const keepPending = pendingIdsRef.current.has(existing.id);
            const keepOlderWindow = oldestIncomingAt > 0 && existing.at < oldestIncomingAt;
            if (incomingIds.has(existing.id) || keepPending || keepOlderWindow) {
              byId.set(existing.id, existing);
            }
          }
          for (const item of incomingRows) {
            if (deletedIdsRef.current.has(item.id)) continue;
            const existed = byId.has(item.id);
            byId.set(item.id, item);
            if (!existed) {
              const conv =
                item.from === profile.id
                  ? conversationKey(profile.id, item.to)
                  : conversationKey(profile.id, item.from);
              if (activeRef.current !== conv && item.from !== profile.id) {
                setUnread((prev) => ({ ...prev, [conv]: (prev[conv] ?? 0) + 1 }));
              }
            }
          }
          return [...byId.values()].sort((a, b) => a.at - b.at);
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staff_messages');
      },
    );

    return unsubscribe;
  }, [people, profile.id]);

  /* ---------- Envoi & suppression ---------- */

  const push = (msg: ChatMessage): void => {
    setSendError(null);
    pendingIdsRef.current.add(msg.id);
    setMessages((current) => (current.some((item) => item.id === msg.id) ? current : [...current, msg]));
    void sendStaffMessage(msg)
      .then((docId) => {
        pendingIdsRef.current.delete(msg.id);
        if (deletedIdsRef.current.has(msg.id)) {
          deletedIdsRef.current.delete(msg.id);
          void deleteStaffMessage(docId, msg.path).catch(() => undefined);
          return;
        }
        setMessages((current) => {
          const withoutTemp = current.filter((item) => item.id !== msg.id && item.id !== docId);
          return [...withoutTemp, { ...msg, id: docId }].sort((a, b) => a.at - b.at);
        });
      })
      .catch(() => {
        pendingIdsRef.current.delete(msg.id);
        setMessages((current) => current.filter((item) => item.id !== msg.id));
        setSendError('Le message n’a pas pu être envoyé. Vérifiez votre connexion.');
      });
  };

  const canDeleteMessage = (msg: ChatMessage): boolean => {
    return msg.from === profile.id;
  };

  const canDeleteForEveryone = (msg: ChatMessage): boolean => {
    return msg.from === profile.id;
  };

  const copyMessage = async (msg: ChatMessage): Promise<void> => {
    const content =
      msg.kind === 'text'
        ? (msg.text ?? '')
        : msg.fileName || (isImageMessage(msg) ? 'Photo' : 'Fichier');
    if (!content) {
      setSelectedMessage(null);
      return;
    }
    try {
      await navigator.clipboard.writeText(content);
      showToast('Message copié');
    } catch {
      showToast('Copie impossible');
    }
    setSelectedMessage(null);
  };

  const confirmDeleteForMe = (): void => {
    const target = messageToDelete;
    if (!target || target.from !== profile.id || !canDeleteMessage(target)) {
      setMessageToDelete(null);
      return;
    }
    setHiddenIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
    setMessageToDelete(null);
    setSelectedMessage(null);
    showToast('Message supprimé pour vous');
  };

  const confirmDeleteForEveryone = async (): Promise<void> => {
    const target = messageToDelete;
    if (!target || target.from !== profile.id || !canDeleteForEveryone(target)) {
      setMessageToDelete(null);
      return;
    }
    setDeleteBusy(true);
    deletedIdsRef.current.add(target.id);
    setMessages((current) => current.filter((item) => item.id !== target.id));

    if (pendingIdsRef.current.has(target.id)) {
      setMessageToDelete(null);
      setSelectedMessage(null);
      setDeleteBusy(false);
      return;
    }

    try {
      await deleteStaffMessage(target.id, target.path);
      showToast('Message supprimé pour tout le monde');
    } catch {
      deletedIdsRef.current.delete(target.id);
      setMessages((current) =>
        current.some((item) => item.id === target.id)
          ? current
          : [...current, target].sort((a, b) => a.at - b.at),
      );
      showToast('Suppression impossible');
    } finally {
      setMessageToDelete(null);
      setSelectedMessage(null);
      setDeleteBusy(false);
    }
  };

  const openConversation = (personId: string): void => {
    setActive(personId);
    setChatOpen(true);
    setSelectedMessage(null);
    setUnread((current) => {
      const conv = personId === GENERAL ? GENERAL : conversationKey(profile.id, personId);
      if (!current[conv]) return current;
      const next = { ...current };
      delete next[conv];
      return next;
    });
  };

  /* ---------- Défilement ---------- */

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, active]);

  /* ---------- Rendu ---------- */

  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const visibleMessages = useMemo(
    () => messages.filter((msg) => !hiddenSet.has(msg.id)),
    [messages, hiddenSet],
  );

  const conversation = active === GENERAL ? GENERAL : conversationKey(profile.id, active);
  const conversationMessages = visibleMessages.filter((msg) => messageInConversation(profile.id, conversation, msg));

  const lastFor = (conv: string): ChatMessage | undefined => {
    let found: ChatMessage | undefined;
    for (const msg of visibleMessages) {
      if (messageInConversation(profile.id, conv, msg)) found = msg;
    }
    return found;
  };

  const previewOf = (msg: ChatMessage | undefined): string => {
    if (!msg) return '';
    if (msg.kind === 'text') return msg.text ?? '';
    if (isImageMessage(msg)) return 'Photo';
    return fileLabel(msg);
  };

  return (
    <div className={`msgr${chatOpen ? ' chat-open' : ''}`}>
      <aside className="msgr-list" aria-label="Conversations du personnel">
        <div className="msgr-search-wrap">
          <div className="search-box" style={{ maxWidth: 'none' }}>
            <input
              type="search"
              value={staffSearch}
              onChange={(event) => setStaffSearch(event.target.value)}
              placeholder="Rechercher un collègue…"
              aria-label="Rechercher un collègue"
              style={{ paddingLeft: 12 }}
            />
          </div>
        </div>
        <div className="msgr-people" role="list">
          <button
            type="button"
            className={`msgr-person${active === GENERAL ? ' on' : ''}`}
            onClick={() => openConversation(GENERAL)}
            role="listitem"
          >
            <span className="avatar" style={{ width: 36, height: 36 }} aria-hidden="true">
              <MessagesSquare size={16} />
            </span>
            <span className="msgr-person-body">
              <strong>Canal général</strong>
              <small>{previewOf(lastFor(GENERAL)) || 'Personnel'}</small>
            </span>
            {unread[GENERAL] ? <span className="msgr-person-badge">{unread[GENERAL]}</span> : null}
          </button>
          {visibleColleagues.map((person) => {
            const conv = conversationKey(profile.id, person.id);
            const fallbackRole = person.role === 'admin'
              ? 'Administration'
              : person.subject?.trim() || 'Professeur';
            return (
              <button
                key={person.id}
                type="button"
                className={`msgr-person${active === person.id ? ' on' : ''}`}
                onClick={() => openConversation(person.id)}
                role="listitem"
              >
                <UserAvatar profile={person} size={36} radius={8} />
                <span className="msgr-person-body">
                  <strong>{person.full_name}</strong>
                  <small>{previewOf(lastFor(conv)) || fallbackRole}</small>
                </span>
                {unread[conv] ? <span className="msgr-person-badge">{unread[conv]}</span> : null}
              </button>
            );
          })}
          {people !== null && colleagues.length === 0 && (
            <div className="empty"><Users size={22} /><strong>Aucun collègue</strong></div>
          )}
        </div>
      </aside>

      <section className={`msgr-chat${chatOpen ? ' open' : ''}`} aria-label="Conversation">
        <div className="msgr-chat-head">
          <button
            type="button"
            className="icon-btn msgr-back-btn"
            onClick={() => setChatOpen(false)}
            aria-label="Retour aux conversations"
            title="Retour aux conversations"
          >
            <ArrowLeft size={18} />
          </button>
          <div className="msgr-chat-peer">
            {active === GENERAL ? (
              <span className="avatar msgr-chat-avatar" style={{ width: 34, height: 34, borderRadius: 10 }} aria-hidden="true">
                <MessagesSquare size={16} />
              </span>
            ) : (
              <UserAvatar
                profile={people?.find((p) => p.id === active) ?? { id: active, full_name: 'Collègue', role: 'teacher', avatar: null }}
                size={34}
                radius={10}
              />
            )}
            <div className="msgr-chat-peer-info">
              <strong>{active === GENERAL ? 'Canal général' : (people?.find((p) => p.id === active)?.full_name ?? 'Discussion')}</strong>
              <small>
                {active === GENERAL
                  ? 'Personnel & direction'
                  : (people?.find((p) => p.id === active)?.subject || (people?.find((p) => p.id === active)?.role === 'admin' ? 'Administration' : 'Professeur'))}
              </small>
            </div>
          </div>
        </div>

        {selectedMessage && (
          <div className="msg-action-bar" role="toolbar" aria-label="Actions du message">
            <span className="msg-action-label">
              {selectedMessage.kind === 'text'
                ? 'Message sélectionné'
                : isImageMessage(selectedMessage)
                  ? 'Photo sélectionnée'
                  : 'Pièce jointe sélectionnée'}
            </span>
            <div className="msg-action-buttons">
              <button
                type="button"
                className="btn btn-small"
                onClick={() => void copyMessage(selectedMessage)}
              >
                <Copy size={14} /> Copier
              </button>
              {canDeleteMessage(selectedMessage) && (
                <button
                  type="button"
                  className="btn btn-danger btn-small"
                  onClick={() => {
                    setMessageToDelete(selectedMessage);
                    setSelectedMessage(null);
                  }}
                >
                  <Trash2 size={14} /> Supprimer
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedMessage(null)}
                aria-label="Annuler la sélection"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        <MessageStream
          profile={profile}
          people={people ?? []}
          messages={conversationMessages}
          scrollRef={scrollRef}
          selectedId={selectedMessage?.id ?? null}
          onPreviewImage={(src, name) => setPreviewImage({ src, name })}
          onSelectMessage={(msg) => setSelectedMessage((cur) => (cur?.id === msg.id ? null : msg))}
        />

        {sendError && (
          <div className="msgr-typing" role="alert">
            <span>{sendError}</span>
            <button type="button" className="msgr-typing-action" onClick={() => setSendError(null)}>Fermer</button>
          </div>
        )}
        <Composer profile={profile} target={active} onSend={push} />
      </section>

      {previewImage && isSafeMediaUrl(previewImage.src) && createPortal(
        <div
          className="media-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={previewImage.name}
          onClick={() => setPreviewImage(null)}
        >
          <div className="media-lightbox-bar" onClick={(event) => event.stopPropagation()}>
            <span>{previewImage.name}</span>
            <div className="table-actions">
              <a
                className="icon-btn media-lightbox-btn"
                href={previewImage.src}
                download={sanitizeDownloadName(previewImage.name, 'image')}
                aria-label="Télécharger"
              >
                <Download size={18} />
              </a>
              <button
                type="button"
                className="icon-btn media-lightbox-btn"
                onClick={() => setPreviewImage(null)}
                aria-label="Fermer"
              >
                <X size={20} />
              </button>
            </div>
          </div>
          <img
            src={previewImage.src}
            alt={previewImage.name}
            className="media-lightbox-img"
            onClick={(event) => event.stopPropagation()}
          />
        </div>,
        document.body,
      )}

      {messageToDelete && (
        <Modal
          title="Supprimer ce message ?"
          onClose={() => {
            if (!deleteBusy) setMessageToDelete(null);
          }}
        >
          <p className="modal-sub">
            {isImageMessage(messageToDelete)
              ? 'Choisissez comment supprimer cette photo.'
              : 'Choisissez si vous souhaitez retirer ce message uniquement pour vous ou pour tout le monde.'}
          </p>
          <div className="msg-delete-options">
            {canDeleteForEveryone(messageToDelete) && (
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleteBusy}
                onClick={() => void confirmDeleteForEveryone()}
              >
                <Trash2 size={15} /> {deleteBusy ? 'Suppression…' : 'Supprimer pour tout le monde'}
              </button>
            )}
            <button
              type="button"
              className="btn"
              disabled={deleteBusy}
              onClick={confirmDeleteForMe}
            >
              Supprimer pour moi
            </button>
            <button
              type="button"
              className="btn"
              disabled={deleteBusy}
              onClick={() => setMessageToDelete(null)}
            >
              Annuler
            </button>
          </div>
        </Modal>
      )}

      {toast && (
        <div className="msg-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

/* ---------- Fil de messages ---------- */

function MessageStream({
  profile,
  people,
  messages,
  scrollRef,
  selectedId,
  onPreviewImage,
  onSelectMessage,
}: {
  profile: Profile;
  people: Profile[];
  messages: ChatMessage[];
  scrollRef: RefObject<HTMLDivElement>;
  selectedId: string | null;
  onPreviewImage: (src: string, name: string) => void;
  onSelectMessage: (msg: ChatMessage) => void;
}) {
  const rows: ReactNode[] = [];
  let lastDay = '';
  const peopleById = useMemo(() => Object.fromEntries(people.map((p) => [p.id, p])), [people]);

  messages.forEach((msg, index) => {
    const day = formatDayLabel(msg.at);
    if (day !== lastDay) {
      lastDay = day;
      rows.push(<div className="msgr-day" key={`d-${msg.id}`}>{day}</div>);
    }
    const previous = messages[index - 1];
    const grouped = previous !== undefined && previous.from === msg.from && msg.at - previous.at < 5 * 60_000;
    const senderProfile = peopleById[msg.from] ?? {
      id: msg.from,
      full_name: msg.name,
      role: 'teacher' as const,
      avatar: null,
    };
    const mine = msg.from === profile.id;
    rows.push(
      <BubbleRow
        key={msg.id}
        msg={msg}
        senderProfile={senderProfile}
        mine={mine}
        selected={selectedId === msg.id}
        grouped={grouped}
        showSender={!mine && !grouped}
        onPreviewImage={onPreviewImage}
        onSelect={() => onSelectMessage(msg)}
      />,
    );
  });

  return (
    <div className="msgr-scroll" ref={scrollRef}>
      {messages.length === 0 && (
        <div className="empty"><Send size={20} /><strong>Aucun message</strong></div>
      )}
      {rows}
    </div>
  );
}

function BubbleRow({
  msg,
  senderProfile,
  mine,
  selected,
  grouped,
  showSender,
  onPreviewImage,
  onSelect,
}: {
  msg: ChatMessage;
  senderProfile: Pick<Profile, 'id' | 'full_name' | 'role' | 'avatar'>;
  mine: boolean;
  selected: boolean;
  grouped: boolean;
  showSender: boolean;
  onPreviewImage: (src: string, name: string) => void;
  onSelect: () => void;
}) {
  const mediaOnly = msg.kind === 'file' && isImageMessage(msg);
  const isGroupStart = !grouped;
  const pressTimerRef = useRef<number | null>(null);
  const longPressedRef = useRef(false);

  const startPress = (): void => {
    longPressedRef.current = false;
    if (pressTimerRef.current) window.clearTimeout(pressTimerRef.current);
    pressTimerRef.current = window.setTimeout(() => {
      longPressedRef.current = true;
      onSelect();
    }, 450);
  };

  const cancelPress = (): void => {
    if (pressTimerRef.current) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  useEffect(() => cancelPress, []);

  return (
    <div
      className={`bubble-row${mine ? ' bubble-row-me' : ' bubble-row-other'}${selected ? ' bubble-row-selected' : ''}${grouped ? ' bubble-row-grouped' : ''}`}
      onContextMenu={(event) => {
        event.preventDefault();
        onSelect();
      }}
      onTouchStart={startPress}
      onTouchEnd={cancelPress}
      onTouchMove={cancelPress}
      onTouchCancel={cancelPress}
      onClick={() => {
        if (longPressedRef.current) {
          longPressedRef.current = false;
          return;
        }
        if (msg.kind === 'text' || selected) {
          onSelect();
        }
      }}
    >
      {!mine && (
        showSender ? (
          <div className="bubble-avatar">
            <UserAvatar profile={senderProfile} size={28} radius={7} />
          </div>
        ) : (
          <span className="bubble-avatar-spacer" aria-hidden="true" />
        )
      )}
      <div className="bubble">
        <div className={`bubble-body${mediaOnly ? ' bubble-body-media' : ''}${isGroupStart && !mediaOnly ? ' bubble-body-tail' : ''}`}>
          {showSender ? <span className={`bubble-sender${mediaOnly ? ' bubble-sender-media' : ''}`}>{msg.name}</span> : null}
          {msg.kind === 'text' && <span>{msg.text}</span>}
          {msg.kind === 'file' && <FileBubble msg={msg} onPreviewImage={onPreviewImage} />}
        </div>
        <span className="bubble-meta">
          <span>{formatClock(msg.at)}</span>
        </span>
      </div>
    </div>
  );
}

function useResolvedMediaUrl(path?: string): string | null {
  const direct = path && (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://'))
    ? (isSafeMediaUrl(path) ? path : null)
    : null;
  const [resolved, setResolved] = useState<string | null>(direct);

  useEffect(() => {
    if (direct) {
      setResolved(direct);
      return;
    }
    if (!path || path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('javascript:')) {
      setResolved(null);
      return;
    }
    let alive = true;
    void createSchoolFileUrl(path).then((url) => {
      if (alive) setResolved(url && isSafeMediaUrl(url) ? url : null);
    });
    return () => {
      alive = false;
    };
  }, [path, direct]);

  return direct ?? resolved;
}

function FileBubble({
  msg,
  onPreviewImage,
}: {
  msg: ChatMessage;
  onPreviewImage: (src: string, name: string) => void;
}) {
  const url = useResolvedMediaUrl(msg.path);
  const image = isImageMessage(msg);
  const isAudio = msg.mimeType?.startsWith('audio/') || msg.fileName?.startsWith('Message vocal');

  if (isAudio) {
    if (!url) {
      return <div className="bubble-media-loading">Chargement du message vocal…</div>;
    }
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 210, padding: 4 }}>
        <audio controls playsInline src={url} style={{ height: 36, maxWidth: '100%' }} preload="metadata" />
      </div>
    );
  }

  if (image) {
    if (!url) {
      return <div className="bubble-media-loading">Chargement de l’image…</div>;
    }
    return (
      <button
        type="button"
        className="bubble-media-btn"
        onClick={() => onPreviewImage(url, msg.fileName ?? 'Image')}
        aria-label="Agrandir l’image"
      >
        <img className="bubble-media-img" src={url} alt={msg.fileName ?? 'Image'} />
      </button>
    );
  }

  const open = async (): Promise<void> => {
    if (!msg.path) return;
    const resolved = url ?? (await createSchoolFileUrl(msg.path));
    if (!resolved || !isSafeMediaUrl(resolved)) return;
    const link = document.createElement('a');
    link.href = resolved;
    link.download = sanitizeDownloadName(msg.fileName, 'fichier');
    if (!resolved.startsWith('data:')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <button className="bubble-attach-file" type="button" onClick={() => void open()}>
      <FileText size={15} />
      <span>{fileLabel(msg)}</span>
    </button>
  );
}

/* ---------- Barre de saisie ---------- */

function Composer({
  profile,
  target,
  onSend,
}: {
  profile: Profile;
  target: string;
  onSend: (msg: ChatMessage) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartRef = useRef<number>(0);
  const recordCancelledRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        recordCancelledRef.current = true;
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const resize = (): void => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 110)}px`;
  };

  const sendText = (): void => {
    const value = text.trim();
    if (!value) return;
    setError(null);
    onSend({
      id: newId(),
      from: profile.id,
      name: profile.full_name,
      to: target,
      kind: 'text',
      text: value,
      at: Date.now(),
    });
    setText('');
    window.setTimeout(resize, 0);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendText();
    }
  };

  const startVoiceRecording = async (): Promise<void> => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('L’enregistrement vocal n’est pas pris en charge sur ce navigateur.');
      return;
    }

    try {
      setError(null);
      audioChunksRef.current = [];
      recordCancelledRef.current = false;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMimes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
        'audio/ogg',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredMimes.find((mime) => MediaRecorder.isTypeSupported(mime))
          : undefined;

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime, audioBitsPerSecond: 32_000 })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        const cancelled = recordCancelledRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const rawMime = recorder.mimeType || supportedMime || audioChunksRef.current[0]?.type || 'audio/webm';
        const baseMime = rawMime.split(';')[0]?.trim().toLowerCase() || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: baseMime });
        audioChunksRef.current = [];
        setRecording(false);
        setRecordSeconds(0);
        if (!cancelled && blob.size > 0) {
          await handleVoiceBlob(blob, durationSec, baseMime);
        }
      };

      recordStartRef.current = Date.now();
      recorder.start(250);
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.max(0, Math.floor((Date.now() - recordStartRef.current) / 1000)));
      }, 500);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError('Autorisation microphone refusée. Autorisez l’accès au micro dans votre navigateur.');
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('Aucun microphone détecté sur cet appareil.');
      } else {
        setError('Impossible d’accéder au microphone.');
      }
      setRecording(false);
    }
  };

  const stopVoiceRecording = (): void => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
      setRecordSeconds(0);
    }
  };

  const cancelVoiceRecording = (): void => {
    recordCancelledRef.current = true;
    audioChunksRef.current = [];
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
      setRecordSeconds(0);
    }
  };

  const handleVoiceBlob = async (blob: Blob, durationSec: number, mimeType: string): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const ext = mimeType === 'audio/mp4' || mimeType === 'audio/x-m4a'
        ? 'm4a'
        : mimeType === 'audio/ogg'
          ? 'ogg'
          : mimeType === 'audio/mpeg' || mimeType === 'audio/mp3'
            ? 'mp3'
            : mimeType === 'audio/wav' || mimeType === 'audio/x-wav'
              ? 'wav'
              : 'webm';
      const file = new File([blob], `vocal_${Date.now()}.${ext}`, { type: mimeType });
      const uploaded = await uploadStaffAttachment(file, profile.id, file.name);
      if (uploaded.error || !uploaded.path) {
        setError(uploaded.error ?? 'Envoi du vocal impossible.');
        return;
      }
      onSend({
        id: newId(),
        from: profile.id,
        name: profile.full_name,
        to: target,
        kind: 'file',
        path: uploaded.path,
        mimeType,
        fileName: `Message vocal (${durationSec}s)`,
        at: Date.now(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Envoi du vocal impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickedFile = (file: File): void => {
    if (busy) return;
    setBusy(true);
    setError(null);

    void (async () => {
      try {
        if (file.type.startsWith('image/')) {
          const compressed = await compressChatImageToWebp(file);
          onSend({
            id: newId(),
            from: profile.id,
            name: profile.full_name,
            to: target,
            kind: 'file',
            path: compressed.dataUrl,
            mimeType: compressed.mimeType,
            fileName: file.name,
            at: Date.now(),
          });
          return;
        }

        if (file.type.startsWith('video/')) {
          setError('Les fichiers vidéo ne sont pas autorisés.');
          return;
        }

        const uploaded = await uploadStaffAttachment(file, profile.id, file.name);
        if (uploaded.error || !uploaded.path) {
          setError(uploaded.error ?? 'Envoi impossible.');
          return;
        }
        onSend({
          id: newId(),
          from: profile.id,
          name: profile.full_name,
          to: target,
          kind: 'file',
          path: uploaded.path,
          mimeType: file.type || undefined,
          fileName: file.name,
          at: Date.now(),
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Envoi impossible.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const pickFile = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (file) handlePickedFile(file);
  };

  const canSend = text.trim().length > 0;

  const formatRecTime = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <>
      {error && (
        <div className="msgr-typing" role="alert">
          <span>{error}</span>
          <button type="button" className="msgr-typing-action" onClick={() => setError(null)}>Fermer</button>
        </div>
      )}
      <div className="msgr-inputbar">
        {recording ? (
          <div style={{ display: 'flex', alignItems: 'center', flex: 1, gap: 10, padding: '4px 12px', background: 'var(--brand-soft)', borderRadius: 'var(--radius)', border: '1px solid var(--brand-border)' }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)', animation: 'pulse 1s infinite' }} />
            <strong style={{ fontSize: 13, color: 'var(--brand)' }}>Enregistrement vocal… {formatRecTime(recordSeconds)}</strong>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-small btn-danger" onClick={stopVoiceRecording}>Envoyer</button>
              <button type="button" className="btn btn-small" onClick={cancelVoiceRecording}>Annuler</button>
            </div>
          </div>
        ) : (
          <>
            <div className="msgr-text">
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={4000}
                value={text}
                placeholder="Message…"
                aria-label="Votre message"
                onChange={(event) => {
                  setText(event.target.value);
                  resize();
                }}
                onKeyDown={handleKeyDown}
              />
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED}
              hidden
              tabIndex={-1}
              aria-hidden="true"
              onChange={pickFile}
            />

            <button
              className="icon-btn"
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Joindre une photo ou un document"
            >
              <Paperclip size={19} />
            </button>

            {canSend ? (
              <button className="msgr-send" type="button" onClick={sendText} disabled={busy} aria-label="Envoyer">
                <Send size={17} />
              </button>
            ) : (
              <button
                className="msgr-send"
                type="button"
                disabled={busy}
                onClick={() => void startVoiceRecording()}
                aria-label="Faire un vocal"
                title="Enregistrer un message vocal"
                style={{ background: 'var(--surface-2)', color: 'var(--brand)', border: '1px solid var(--brand-border)' }}
              >
                <Mic size={18} />
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
