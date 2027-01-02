import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  History,
  Lock,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { AiDocMarkdownView, AiDocumentReader } from '@/components/AiDocumentReader';
import { Modal } from '@/components/ui';
import { verifyAdminPassword } from '@/lib/auth';
import { AI_DOC_CATEGORY_LABELS } from '@/lib/aiDocs';
import {
  callAdminAiAgent,
  deleteAdminAiDocument,
  deleteAdminAiThread,
  executeAiProposedAction,
  fetchAdminAiDocuments,
  fetchAdminAiThreads,
  saveAdminAiDocument,
  saveAdminAiThread,
  type AdminAiDocument,
  type AdminAiThread,
  type AiChatMessage,
  type AiProposedAction,
  type AiReasoningMode,
} from '@/lib/adminAi';
import { formatDate, type Announcement, type ClassInfo, type ClassSubjectsMap, type Profile, type Subject } from '@/types';

function makeMsgId(): string {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeThreadTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  return clean.length > 52 ? `${clean.slice(0, 52).trim()}…` : clean || 'Discussion';
}

export default function AdminAiAgent({
  adminProfile,
  classes,
  subjects,
  classSubjectsMap,
  students,
  teachers,
  announcements,
  autoFocusTrigger,
  onDataChanged,
}: {
  adminProfile: Profile;
  classes: ClassInfo[];
  subjects: Subject[];
  classSubjectsMap: ClassSubjectsMap;
  students: Profile[];
  teachers: Profile[];
  announcements: Announcement[];
  autoFocusTrigger?: number;
  onDataChanged: () => void;
}) {
  const [threads, setThreads] = useState<AdminAiThread[]>([]);
  const [documents, setDocuments] = useState<AdminAiDocument[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);

  const [rightOpen, setRightOpen] = useState(false);
  const [rightClosing, setRightClosing] = useState(false);
  const [rightTab, setRightTab] = useState<'threads' | 'docs'>('threads');

  const [reasoningMode, setReasoningMode] = useState<AiReasoningMode>('medium');
  const [thinkMenuOpen, setThinkMenuOpen] = useState(false);

  const [openDoc, setOpenDoc] = useState<AdminAiDocument | null>(null);

  const [pendingAuth, setPendingAuth] = useState<{
    messageId: string;
    action: AiProposedAction;
  } | null>(null);
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const thinkMenuRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [thrList, docList] = await Promise.all([
        fetchAdminAiThreads(),
        fetchAdminAiDocuments(),
      ]);
      setThreads(thrList);
      setDocuments(docList);
    } catch {
      /* ignore transient read errors so chat remains usable */
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(t);
  }, [autoFocusTrigger]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  const closeRightSheet = useCallback(() => {
    if (!rightOpen || rightClosing) return;
    setRightClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setRightOpen(false);
      setRightClosing(false);
    }, 180);
  }, [rightClosing, rightOpen]);

  const openRightSheet = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setRightClosing(false);
    setRightOpen(true);
  }, []);

  useEffect(() => {
    if (!rightOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') closeRightSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeRightSheet, rightOpen]);

  useEffect(() => {
    if (!thinkMenuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (thinkMenuRef.current && !thinkMenuRef.current.contains(e.target as Node)) {
        setThinkMenuOpen(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setThinkMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [thinkMenuOpen]);

  const schoolContext = useMemo(() => {
    const classSubjectsByName: Record<string, string[]> = {};
    for (const cls of classes) {
      const list = classSubjectsMap[cls.id] ?? [];
      if (list.length > 0) classSubjectsByName[cls.name] = list;
    }
    return {
      classes: classes.map((c) => c.name),
      subjects: subjects.map((s) => s.name),
      classSubjects: classSubjectsByName,
      teachers: teachers.map((t) => `${t.full_name}${t.subject ? ` (${t.subject})` : ''}`),
      studentCount: students.length,
      teacherCount: teachers.length,
      announcementTitles: announcements.slice(0, 6).map((a) => a.title),
    };
  }, [announcements, classSubjectsMap, classes, students.length, subjects, teachers]);

  const startNewThread = (): void => {
    setActiveThreadId(null);
    setMessages([]);
    setDraft('');
    closeRightSheet();
    window.setTimeout(() => inputRef.current?.focus(), 80);
  };

  const openThread = (thread: AdminAiThread): void => {
    setActiveThreadId(thread.id);
    setMessages(thread.messages);
    closeRightSheet();
  };

  const handleDeleteThread = async (threadId: string): Promise<void> => {
    await deleteAdminAiThread(threadId);
    setThreads((cur) => cur.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      setActiveThreadId(null);
      setMessages([]);
    }
  };

  const handleDeleteDocument = async (docId: string): Promise<void> => {
    await deleteAdminAiDocument(docId);
    setDocuments((cur) => cur.filter((d) => d.id !== docId));
    if (openDoc?.id === docId) setOpenDoc(null);
  };

  const persistThread = async (threadId: string | null, nextMsgs: AiChatMessage[], firstTitle?: string): Promise<string> => {
    const title =
      firstTitle ||
      threads.find((t) => t.id === threadId)?.title ||
      makeThreadTitle(nextMsgs.find((m) => m.role === 'user')?.content ?? 'Discussion');
    const savedId = await saveAdminAiThread({
      id: threadId ?? undefined,
      title,
      messages: nextMsgs,
      isNew: !threadId,
    });
    const nowIso = new Date().toISOString();
    setThreads((cur) => {
      const existing = cur.find((t) => t.id === savedId);
      const updated: AdminAiThread = {
        id: savedId,
        owner_id: 'admin',
        title: existing?.title ?? title,
        messages: nextMsgs,
        created_at: existing?.created_at ?? nowIso,
        updated_at: nowIso,
      };
      return [updated, ...cur.filter((t) => t.id !== savedId)];
    });
    setActiveThreadId(savedId);
    return savedId;
  };

  const sendMessage = async (rawText?: string): Promise<void> => {
    const content = (rawText ?? draft).trim();
    if (!content || sending) return;

    setDraft('');
    if (inputRef.current) inputRef.current.style.height = 'auto';

    const userMsg: AiChatMessage = {
      id: makeMsgId(),
      role: 'user',
      content,
      at: new Date().toISOString(),
    };
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    setSending(true);

    try {
      const aiRes = await callAdminAiAgent({
        messages: nextWithUser.map((m) => ({ role: m.role, content: m.content })),
        schoolContext,
        reasoning: reasoningMode,
      });

      let savedDocRef: AiChatMessage['document_ref'] = null;
      let threadIdToUse = activeThreadId;

      if (!threadIdToUse) {
        threadIdToUse = await persistThread(null, nextWithUser, makeThreadTitle(content));
      }

      if (aiRes.document) {
        const createdDoc = await saveAdminAiDocument({
          threadId: threadIdToUse,
          title: aiRes.document.title,
          subtitle: aiRes.document.subtitle,
          category: aiRes.document.category,
          class_name: aiRes.document.class_name,
          subject: aiRes.document.subject,
          content_markdown: aiRes.document.content_markdown,
          isNew: true,
        });
        setDocuments((cur) => [createdDoc, ...cur.filter((d) => d.id !== createdDoc.id)]);
        savedDocRef = {
          id: createdDoc.id,
          title: createdDoc.title,
          subtitle: createdDoc.subtitle,
          category: createdDoc.category,
          class_name: createdDoc.class_name,
          subject: createdDoc.subject,
        };
      }

      const assistantMsg: AiChatMessage = {
        id: makeMsgId(),
        role: 'assistant',
        content: aiRes.reply,
        at: new Date().toISOString(),
        proposed_action: aiRes.proposed_action
          ? {
              ...aiRes.proposed_action,
              status: 'pending',
            }
          : null,
        document_ref: savedDocRef,
      };

      const finalMsgs = [...nextWithUser, assistantMsg];
      setMessages(finalMsgs);
      await persistThread(threadIdToUse, finalMsgs);
    } catch {
      /* ne jamais afficher d’erreur brute sur la plateforme */
    } finally {
      setSending(false);
    }
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const handleTextareaInput = (): void => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const updateActionStatus = async (
    messageId: string,
    status: AiProposedAction['status'],
    resultNote?: string,
  ): Promise<void> => {
    const updated = messages.map((m) =>
      m.id === messageId && m.proposed_action
        ? {
            ...m,
            proposed_action: {
              ...m.proposed_action,
              status,
              result_note: resultNote ?? m.proposed_action.result_note ?? '',
            },
          }
        : m,
    );
    setMessages(updated);
    if (activeThreadId) {
      await persistThread(activeThreadId, updated).catch(() => undefined);
    }
  };

  const handleRejectAction = async (messageId: string): Promise<void> => {
    await updateActionStatus(messageId, 'rejected', 'Action refusée par l’administrateur.');
  };

  const openAuthorizeModal = (messageId: string, action: AiProposedAction): void => {
    setAuthPassword('');
    setShowAuthPassword(false);
    setAuthError(null);
    setPendingAuth({ messageId, action });
  };

  const handleConfirmAuthorize = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!pendingAuth || authBusy) return;
    if (!authPassword) {
      setAuthError('Saisissez votre mot de passe administrateur.');
      return;
    }

    setAuthBusy(true);
    setAuthError(null);
    try {
      const check = await verifyAdminPassword(authPassword);
      if (!check.ok) {
        setAuthError(check.error ?? 'Mot de passe administrateur incorrect.');
        return;
      }

      const resultNote = await executeAiProposedAction({
        action: pendingAuth.action,
        adminId: adminProfile.id,
        classes,
        subjects,
        classSubjectsMap,
        students,
        teachers,
      });
      await updateActionStatus(pendingAuth.messageId, 'executed', resultNote);
      setPendingAuth(null);
      setAuthPassword('');
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible d’exécuter cette tâche.';
      setAuthError(msg);
      await updateActionStatus(pendingAuth.messageId, 'error', msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const openDocById = (docId: string): void => {
    const found = documents.find((d) => d.id === docId);
    if (found) {
      setOpenDoc(found);
      closeRightSheet();
    }
  };

  return (
    <div className="ai-page">
      <div className="ai-workspace-top">
        <div className="ai-think-wrap" ref={thinkMenuRef}>
          <button
            type="button"
            className={thinkMenuOpen ? 'ai-think-trigger is-open' : reasoningMode === 'max' ? 'ai-think-trigger is-max' : 'ai-think-trigger'}
            aria-haspopup="menu"
            aria-expanded={thinkMenuOpen}
            aria-label={`Think : ${reasoningMode === 'max' ? 'Max' : 'Médium'}`}
            onClick={() => setThinkMenuOpen((v) => !v)}
          >
            <Brain size={14} aria-hidden="true" />
            <span className="ai-think-label">Think</span>
            <span className={reasoningMode === 'max' ? 'ai-think-tier is-max' : 'ai-think-tier'}>
              {reasoningMode === 'max' ? 'Max' : 'Médium'}
            </span>
            <ChevronDown size={13} className="ai-think-chevron" aria-hidden="true" />
          </button>

          {thinkMenuOpen && (
            <div className="ai-think-menu" role="menu" aria-label="Mode Think">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={reasoningMode === 'medium'}
                className={reasoningMode === 'medium' ? 'ai-think-option is-active' : 'ai-think-option'}
                onClick={() => {
                  setReasoningMode('medium');
                  setThinkMenuOpen(false);
                }}
              >
                <span className="ai-think-opt-text">
                  <strong>Médium</strong>
                  <small>Équilibré et rapide</small>
                </span>
                {reasoningMode === 'medium' && <Check size={14} aria-hidden="true" />}
              </button>
              <button
                type="button"
                role="menuitemradio"
                aria-checked={reasoningMode === 'max'}
                className={reasoningMode === 'max' ? 'ai-think-option is-active' : 'ai-think-option'}
                onClick={() => {
                  setReasoningMode('max');
                  setThinkMenuOpen(false);
                }}
              >
                <span className="ai-think-opt-text">
                  <strong>Max</strong>
                  <small>Analyse approfondie</small>
                </span>
                {reasoningMode === 'max' && <Check size={14} aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          className={rightOpen ? 'ai-history-top-btn is-open' : 'ai-history-top-btn'}
          aria-label={rightOpen ? 'Fermer l’historique et les documents' : 'Ouvrir l’historique et les documents'}
          aria-expanded={rightOpen}
          onClick={() => (rightOpen ? closeRightSheet() : openRightSheet())}
        >
          {rightOpen ? <X size={15} /> : <History size={15} />}
          <span>{rightOpen ? 'Fermer' : 'Historique'}</span>
        </button>
      </div>

      <div className="ai-stream" role="log" aria-live="polite" aria-label="Conversation avec l’assistant IA">
        {messages.length === 0 ? (
          <div className="ai-empty-stage">
            <h1>Que décidez&#8209;vous aujourd’hui&nbsp;?</h1>
          </div>
        ) : (
          <div className="ai-messages-col">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={isUser ? 'ai-msg is-user' : 'ai-msg is-assistant'}
                >
                  {!isUser && (
                    <span className="ai-msg-avatar" aria-hidden="true">
                      <Sparkles size={14} />
                    </span>
                  )}
                  <div className="ai-msg-body">
                    <div className="ai-msg-bubble">
                      {isUser ? (
                        <p>{msg.content}</p>
                      ) : (
                        <AiDocMarkdownView markdown={msg.content} compact />
                      )}
                    </div>

                    {msg.proposed_action && (
                      <div className={`ai-action-card status-${msg.proposed_action.status ?? 'pending'}`}>
                        <div className="ai-action-head">
                          <Lock size={14} aria-hidden="true" />
                          <span>Autorisation requise</span>
                        </div>
                        <strong className="ai-action-summary">{msg.proposed_action.summary}</strong>
                        {msg.proposed_action.warning && (
                          <p className="ai-action-warning">
                            <ShieldAlert size={13} aria-hidden="true" />
                            <span>{msg.proposed_action.warning}</span>
                          </p>
                        )}
                        {(!msg.proposed_action.status || msg.proposed_action.status === 'pending' || msg.proposed_action.status === 'error') ? (
                          <>
                            {msg.proposed_action.status === 'error' && msg.proposed_action.result_note && (
                              <p className="ai-action-error">{msg.proposed_action.result_note}</p>
                            )}
                            <div className="ai-action-btns">
                              <button
                                type="button"
                                className="btn btn-small"
                                onClick={() => void handleRejectAction(msg.id)}
                              >
                                Refuser
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-small"
                                onClick={() => openAuthorizeModal(msg.id, msg.proposed_action!)}
                              >
                                <Lock size={13} /> Autoriser
                              </button>
                            </div>
                          </>
                        ) : msg.proposed_action.status === 'executed' ? (
                          <p className="ai-action-done">
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>{msg.proposed_action.result_note || 'Tâche exécutée.'}</span>
                          </p>
                        ) : (
                          <p className="ai-action-rejected">
                            <XCircle size={14} aria-hidden="true" />
                            <span>{msg.proposed_action.result_note || 'Action refusée.'}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {msg.document_ref && (
                      <button
                        type="button"
                        className="ai-doc-card"
                        onClick={() => openDocById(msg.document_ref!.id)}
                      >
                        <span className="ai-doc-card-icon" aria-hidden="true">
                          <FileText size={18} />
                        </span>
                        <span className="ai-doc-card-info">
                          <strong>{msg.document_ref.title}</strong>
                          <small>
                            {[
                              AI_DOC_CATEGORY_LABELS[msg.document_ref.category] ?? 'Document',
                              msg.document_ref.subject || null,
                              msg.document_ref.class_name || null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </small>
                        </span>
                        <span className="ai-doc-card-cta">Ouvrir A4</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {sending && (
              <div className="ai-msg is-assistant">
                <span className="ai-msg-avatar" aria-hidden="true">
                  <Sparkles size={14} />
                </span>
                <div className="ai-msg-body">
                  <div className="ai-thinking" aria-label="L’assistant réfléchit">
                    <span /><span /><span />
                  </div>
                </div>
              </div>
            )}

            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Barre flottante centrale + bouton droit symétrique */}
      <form
        className="ai-floating-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          disabled={sending}
          placeholder="Écrire à l’assistant IA…"
          aria-label="Message pour l’assistant IA"
          onChange={(e) => {
            setDraft(e.target.value);
            handleTextareaInput();
          }}
          onKeyDown={handleTextareaKeyDown}
        />
        <button
          type="submit"
          className="ai-send-btn"
          disabled={sending || !draft.trim()}
          aria-label="Envoyer"
        >
          <Send size={16} />
        </button>
      </form>

      {/* Bouton flottant symétrique à droite (historique & documents) */}
      <button
        type="button"
        className={rightOpen ? 'ai-fab-right is-open' : 'ai-fab-right'}
        aria-label={rightOpen ? 'Fermer l’historique et les documents' : 'Ouvrir l’historique et les documents'}
        aria-expanded={rightOpen}
        onClick={() => (rightOpen ? closeRightSheet() : openRightSheet())}
      >
        {rightOpen ? <X size={20} /> : <History size={20} />}
      </button>

      {rightOpen && (
        <>
          <div
            className={rightClosing ? 'ai-right-veil is-closing' : 'ai-right-veil'}
            role="presentation"
            onClick={closeRightSheet}
          />
          <aside
            className={rightClosing ? 'ai-right-sheet is-closing' : 'ai-right-sheet'}
            role="dialog"
            aria-modal="true"
            aria-label="Discussions et documents IA"
          >
            <div className="ai-right-head">
              <strong>Espace IA</strong>
              <button type="button" className="btn btn-primary btn-small" onClick={startNewThread}>
                <Plus size={14} /> Nouveau
              </button>
            </div>

            <div className="ai-right-tabs" role="tablist" aria-label="Historique IA">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'threads'}
                className={rightTab === 'threads' ? 'on' : ''}
                onClick={() => setRightTab('threads')}
              >
                <MessageSquare size={14} /> Discussions ({threads.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'docs'}
                className={rightTab === 'docs' ? 'on' : ''}
                onClick={() => setRightTab('docs')}
              >
                <FileText size={14} /> Documents ({documents.length})
              </button>
            </div>

            <div className="ai-right-list">
              {loadingHistory ? (
                <p className="ai-right-empty">Chargement…</p>
              ) : rightTab === 'threads' ? (
                threads.length === 0 ? (
                  <p className="ai-right-empty">Aucune discussion enregistrée.</p>
                ) : (
                  threads.map((thr) => (
                    <div
                      key={thr.id}
                      className={activeThreadId === thr.id ? 'ai-right-item is-active' : 'ai-right-item'}
                    >
                      <button
                        type="button"
                        className="ai-right-item-main"
                        onClick={() => openThread(thr)}
                      >
                        <strong>{thr.title}</strong>
                        <small>{thr.messages.length} msg · {formatDate(thr.updated_at)}</small>
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Supprimer ${thr.title}`}
                        onClick={() => void handleDeleteThread(thr.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                )
              ) : documents.length === 0 ? (
                <p className="ai-right-empty">Aucun document généré.</p>
              ) : (
                documents.map((docItem) => (
                  <div key={docItem.id} className="ai-right-item">
                    <button
                      type="button"
                      className="ai-right-item-main"
                      onClick={() => {
                        setOpenDoc(docItem);
                        closeRightSheet();
                      }}
                    >
                      <strong>{docItem.title}</strong>
                      <small>
                        {[AI_DOC_CATEGORY_LABELS[docItem.category] ?? 'Document', docItem.class_name || null]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Supprimer ${docItem.title}`}
                      onClick={() => void handleDeleteDocument(docItem.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </>
      )}

      {pendingAuth && (
        <Modal
          title="Autoriser cette action"
          onClose={() => {
            if (!authBusy) {
              setPendingAuth(null);
              setAuthError(null);
              setAuthPassword('');
            }
          }}
        >
          <form onSubmit={(e) => void handleConfirmAuthorize(e)}>
            <div className="class-delete-intro">
              <span className="class-delete-intro-icon" aria-hidden="true">
                <Lock size={16} />
              </span>
              <p>{pendingAuth.action.summary}</p>
            </div>
            {pendingAuth.action.warning && (
              <p className="modal-sub" style={{ color: 'var(--danger)' }}>
                {pendingAuth.action.warning}
              </p>
            )}
            <label className="field">
              <span className="field-label">Mot de passe administrateur</span>
              <div className="password-input-wrap">
                <input
                  required
                  autoFocus
                  type={showAuthPassword ? 'text' : 'password'}
                  value={authPassword}
                  disabled={authBusy}
                  onChange={(e) => {
                    setAuthPassword(e.target.value);
                    setAuthError(null);
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showAuthPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowAuthPassword((v) => !v)}
                >
                  {showAuthPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
            {authError && <div className="form-error" role="alert">{authError}</div>}
            <div className="modal-actions">
              <button
                className="btn"
                type="button"
                disabled={authBusy}
                onClick={() => {
                  setPendingAuth(null);
                  setAuthError(null);
                  setAuthPassword('');
                }}
              >
                Annuler
              </button>
              <button className="btn btn-primary" type="submit" disabled={authBusy || !authPassword}>
                {authBusy ? 'Vérification…' : 'Confirmer et exécuter'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {openDoc && (
        <AiDocumentReader
          document={openDoc}
          onSave={async (updated) => {
            const saved = await saveAdminAiDocument({
              id: openDoc.id,
              threadId: openDoc.thread_id,
              title: updated.title,
              subtitle: updated.subtitle,
              category: openDoc.category,
              class_name: openDoc.class_name,
              subject: openDoc.subject,
              content_markdown: updated.content_markdown,
            });
            setOpenDoc(saved);
            setDocuments((cur) => cur.map((d) => (d.id === saved.id ? saved : d)));
          }}
          onClose={() => setOpenDoc(null)}
        />
      )}
    </div>
  );
}
