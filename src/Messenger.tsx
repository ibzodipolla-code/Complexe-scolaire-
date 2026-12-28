import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { FileText, MessagesSquare, Mic, Paperclip, Play, Send, Users, X } from 'lucide-react';
import UserAvatar from '@/components/UserAvatar';
import { createSchoolFileUrl, uploadStaffAttachment } from '@/lib/storage';
import { handleFirestoreError, OperationType } from '@/lib/firebase';
import {
  GENERAL,
  conversationKey,
  fetchStaff,
  fileLabel,
  formatClock,
  formatDayLabel,
  formatDuration,
  loadHistory,
  loadUnread,
  messageInConversation,
  newId,
  saveHistory,
  saveUnread,
  sendStaffMessage,
  staffMessagesQuery,
  type ChatMessage,
} from '@/lib/chat';
import type { Profile } from '@/types';

const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.mp4';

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
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState<Record<string, number>>(() => loadUnread(profile.id));
  const [staffSearch, setStaffSearch] = useState('');

  const activeRef = useRef(active);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setChatOpen(false);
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
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              from: String(data.from ?? ''),
              name: String(data.name ?? ''),
              to: String(data.to ?? GENERAL),
              kind: (data.kind as ChatMessage['kind']) ?? 'text',
              text: typeof data.text === 'string' ? data.text : undefined,
              path: typeof data.path === 'string' ? data.path : undefined,
              fileName: typeof data.fileName === 'string' ? data.fileName : undefined,
              duration: typeof data.duration === 'number' ? data.duration : undefined,
              at: Number(data.at ?? Date.now()),
            };
          })
          .reverse();

        setMessages((current) => {
          const existingIds = new Set(current.map((m) => m.id));
          const merged = [...current];
          for (const item of incomingRows) {
            if (!existingIds.has(item.id)) {
              merged.push(item);
              const conv =
                item.from === profile.id
                  ? conversationKey(profile.id, item.to)
                  : conversationKey(profile.id, item.from);
              if (activeRef.current !== conv && item.from !== profile.id) {
                setUnread((prev) => ({ ...prev, [conv]: (prev[conv] ?? 0) + 1 }));
              }
            }
          }
          return merged.sort((a, b) => a.at - b.at);
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'staff_messages');
      },
    );

    return unsubscribe;
  }, [people, profile.id]);

  /* ---------- Envoi ---------- */

  const push = (msg: ChatMessage): void => {
    void sendStaffMessage(msg).then((docId) => {
      setMessages((current) => {
        if (current.some((item) => item.id === docId || item.id === msg.id)) return current;
        return [...current, { ...msg, id: docId }];
      });
    });
  };

  const openConversation = (personId: string): void => {
    setActive(personId);
    setChatOpen(true);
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

  const conversation = active === GENERAL ? GENERAL : conversationKey(profile.id, active);
  const conversationMessages = messages.filter((msg) => messageInConversation(profile.id, conversation, msg));

  const lastFor = (conv: string): ChatMessage | undefined => {
    let found: ChatMessage | undefined;
    for (const msg of messages) {
      if (messageInConversation(profile.id, conv, msg)) found = msg;
    }
    return found;
  };

  const previewOf = (msg: ChatMessage | undefined): string => {
    if (!msg) return '';
    if (msg.kind === 'text') return msg.text ?? '';
    if (msg.kind === 'voice') return 'Message vocal';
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
              <small>{previewOf(lastFor(GENERAL)) || 'Tout le personnel'}</small>
            </span>
            {unread[GENERAL] ? <span className="msgr-person-badge">{unread[GENERAL]}</span> : null}
          </button>
          {visibleColleagues.map((person) => {
            const conv = conversationKey(profile.id, person.id);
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
                  <small>{previewOf(lastFor(conv)) || (person.role === 'admin' ? 'Administration' : 'Professeur')}</small>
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
        <MessageStream
          profile={profile}
          people={people ?? []}
          messages={conversationMessages}
          scrollRef={scrollRef}
          isGeneral={active === GENERAL}
        />

        <Composer profile={profile} target={active} onSend={push} />
      </section>
    </div>
  );
}

/* ---------- Fil de messages ---------- */

function MessageStream({
  profile,
  people,
  messages,
  scrollRef,
  isGeneral,
}: {
  profile: Profile;
  people: Profile[];
  messages: ChatMessage[];
  scrollRef: RefObject<HTMLDivElement>;
  isGeneral: boolean;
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
    rows.push(
      <BubbleRow
        key={msg.id}
        msg={msg}
        senderProfile={senderProfile}
        mine={msg.from === profile.id}
        grouped={grouped}
        showSender={isGeneral && msg.from !== profile.id}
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
  grouped,
  showSender,
}: {
  msg: ChatMessage;
  senderProfile: Pick<Profile, 'id' | 'full_name' | 'role' | 'avatar'>;
  mine: boolean;
  grouped: boolean;
  showSender: boolean;
}) {
  return (
    <div className={`bubble-row${mine ? ' bubble-row-me' : ''}`} style={grouped ? { marginTop: 8 } : undefined}>
      {!mine && showSender ? (
        <UserAvatar profile={senderProfile} size={26} radius={6} />
      ) : null}
      <div className="bubble">
        <div className="bubble-body">
          {showSender ? <span className="bubble-sender">{msg.name}</span> : null}
          {msg.kind === 'text' && <span>{msg.text}</span>}
          {msg.kind === 'file' && <FileBubble msg={msg} />}
          {msg.kind === 'voice' && <VoiceBubble msg={msg} />}
        </div>
        <span className="bubble-meta">{formatClock(msg.at)}</span>
      </div>
    </div>
  );
}

function FileBubble({ msg }: { msg: ChatMessage }) {
  const open = async (): Promise<void> => {
    if (!msg.path) return;
    const url = await createSchoolFileUrl(msg.path);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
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

function VoiceBubble({ msg }: { msg: ChatMessage }) {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const prepare = async (): Promise<void> => {
    if (url || busy || !msg.path) return;
    setBusy(true);
    const signed = await createSchoolFileUrl(msg.path);
    setBusy(false);
    if (signed) setUrl(signed);
  };

  return (
    <div className="bubble-audio">
      {url ? (
        <audio controls preload="none" src={url} aria-label="Message vocal" />
      ) : (
        <button className="btn btn-small" type="button" disabled={busy} onClick={() => void prepare()}>
          {busy ? '…' : <><Play size={13} /> {formatDuration(msg.duration ?? 0)}</>}
        </button>
      )}
    </div>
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
  const [seconds, setSeconds] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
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

  const pickFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    void (async () => {
      const uploaded = await uploadStaffAttachment(file, profile.id, file.name);
      setBusy(false);
      if (uploaded.error || !uploaded.path) {
        setError(uploaded.error ?? 'Fichier non envoyé.');
        return;
      }
      onSend({
        id: newId(),
        from: profile.id,
        name: profile.full_name,
        to: target,
        kind: 'file',
        path: uploaded.path,
        fileName: file.name,
        at: Date.now(),
      });
    })();
  };

  /* ---------- Vocal ---------- */

  const startRecording = (): void => {
    if (recording || busy) return;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Micro non disponible.');
      return;
    }
    cancelledRef.current = false;
    void (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
        const mimeType = candidates.find((type) => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        recorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const elapsed = (Date.now() - startedAtRef.current) / 1000;
          streamRef.current?.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
          if (timerRef.current) window.clearInterval(timerRef.current);
          setRecording(false);
          setSeconds(0);
          if (cancelledRef.current || elapsed < 0.8) return;
          const blob = new Blob(chunksRef.current, { type: mimeType ?? 'audio/webm' });
          setBusy(true);
          void (async () => {
            const extension = (mimeType ?? 'audio/webm').includes('mp4') ? 'mp4' : 'webm';
            const uploaded = await uploadStaffAttachment(blob, profile.id, `vocal-${Date.now()}.${extension}`);
            setBusy(false);
            if (uploaded.error || !uploaded.path) {
              setError(uploaded.error ?? 'Vocal non envoyé.');
              return;
            }
            onSend({
              id: newId(),
              from: profile.id,
              name: profile.full_name,
              to: target,
              kind: 'voice',
              path: uploaded.path,
              duration: elapsed,
              at: Date.now(),
            });
          })();
        };
        startedAtRef.current = Date.now();
        setSeconds(0);
        setRecording(true);
        recorder.start(400);
        timerRef.current = window.setInterval(() => {
          const elapsed = (Date.now() - startedAtRef.current) / 1000;
          setSeconds(elapsed);
          if (elapsed >= 120) stopRecording(false);
        }, 250);
      } catch {
        setError('Micro inaccessible.');
      }
    })();
  };

  const stopRecording = (cancel: boolean): void => {
    cancelledRef.current = cancel;
    recorderRef.current?.stop();
    recorderRef.current = null;
  };

  const canSend = text.trim().length > 0;

  return (
    <>
      {error && <div className="msgr-typing" role="alert">{error}</div>}
      <div className="msgr-inputbar">
        {recording ? (
          <div className="msgr-recording" aria-live="polite">
            <span className="rec-dot" aria-hidden="true" />
            <span className="rec-time">{formatDuration(seconds)}</span>
          </div>
        ) : (
          <div className="msgr-text">
            <textarea
              ref={textareaRef}
              rows={1}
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
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED}
          hidden
          tabIndex={-1}
          aria-hidden="true"
          onChange={pickFile}
        />

        {recording ? (
          <>
            <button className="icon-btn" type="button" onClick={() => stopRecording(true)} aria-label="Annuler le vocal">
              <X size={19} />
            </button>
            <button className="msgr-mic" type="button" onClick={() => stopRecording(false)} aria-label="Envoyer le vocal">
              <Send size={17} />
            </button>
          </>
        ) : canSend ? (
          <button className="msgr-send" type="button" onClick={sendText} disabled={busy} aria-label="Envoyer">
            <Send size={17} />
          </button>
        ) : (
          <>
            <button
              className="icon-btn"
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Joindre un fichier"
            >
              <Paperclip size={19} />
            </button>
            <button className="msgr-mic" type="button" onClick={startRecording} disabled={busy} aria-label="Message vocal">
              <Mic size={18} />
            </button>
          </>
        )}
      </div>
    </>
  );
}
