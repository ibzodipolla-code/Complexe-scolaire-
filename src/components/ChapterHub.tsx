import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Circle,
  Eye,
  FileText,
  FolderOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import { LatexText } from '@/components/LatexText';
import { ConfirmDialog, EmptyState, PageHeader } from '@/components/ui';
import {
  cleanChapterTopic,
  exerciseSeriesTitleForChapter,
  groupResourcesByProgram,
  normalizeChapterText,
  subjectsForClassView,
} from '@/lib/chapters';
import { courseProgramDocId, saveCourseProgram } from '@/lib/school';
import {
  formatDate,
  type ClassInfo,
  type ClassSubjectsMap,
  type CourseItem,
  type CourseProgram,
  type PracticeExercise,
  type ProgramItem,
} from '@/types';

export type ChapterHubPrefill = {
  classIds: string[];
  subject: string;
  title: string;
  requirePdf?: boolean;
};

export function ChapterHub({
  kind,
  mode,
  title,
  subtitle,
  actionLabel,
  classes,
  classSubjectsMap,
  programs,
  resources,
  defaultSubject,
  currentUserId,
  onOpenNew,
  onOpenFile,
  onDelete,
  onProgramSaved,
  deleteTitle,
  deleteMessage,
}: {
  kind: 'course' | 'practice';
  mode: 'teacher' | 'student';
  title: string;
  subtitle: string;
  actionLabel?: string;
  classes: ClassInfo[];
  classSubjectsMap: ClassSubjectsMap;
  programs: CourseProgram[];
  resources: (CourseItem | PracticeExercise)[];
  defaultSubject?: string | null;
  currentUserId: string;
  onOpenNew?: (prefill: ChapterHubPrefill | null) => void;
  onOpenFile: (path: string, fileName?: string) => void;
  onDelete?: (id: string) => void;
  onProgramSaved?: (program: CourseProgram) => void;
  deleteTitle?: string;
  deleteMessage?: string;
}) {
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id ?? '');
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<CourseItem | PracticeExercise | null>(null);
  const [chapterStatus, setChapterStatus] = useState<string | null>(null);

  useEffect(() => {
    if (classes.length === 0) {
      setSelectedClassId('');
      return;
    }
    if (!classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(classes[0].id);
      setSelectedSubject(null);
    }
  }, [classes, selectedClassId]);

  const activeClass = classes.find((c) => c.id === selectedClassId) ?? null;

  const affiliatedSubjects = useMemo(
    () => (selectedClassId ? classSubjectsMap[selectedClassId] ?? [] : []),
    [classSubjectsMap, selectedClassId],
  );

  const availableSubjects = useMemo(
    () =>
      selectedClassId
        ? subjectsForClassView({
            classId: selectedClassId,
            affiliatedSubjects,
            programs,
            resources,
            defaultSubject: mode === 'teacher' ? defaultSubject : null,
          })
        : [],
    [selectedClassId, affiliatedSubjects, programs, resources, mode, defaultSubject],
  );

  useEffect(() => {
    if (selectedSubject && !availableSubjects.includes(selectedSubject)) {
      setSelectedSubject(null);
    }
  }, [availableSubjects, selectedSubject]);

  const programForSubject = useMemo(() => {
    if (!selectedClassId || !selectedSubject) return null;
    const targetId = courseProgramDocId(selectedClassId, selectedSubject);
    const subjNorm = normalizeChapterText(selectedSubject);
    return (
      programs.find(
        (p) =>
          p.id === targetId ||
          (p.class_id === selectedClassId && normalizeChapterText(p.subject) === subjNorm),
      ) ?? null
    );
  }, [programs, selectedClassId, selectedSubject]);

  const subjectCards = useMemo(() => {
    return availableSubjects.map((subj) => {
      const subjNorm = normalizeChapterText(subj);
      const prog = programs.find(
        (p) => p.class_id === selectedClassId && normalizeChapterText(p.subject) === subjNorm,
      );
      const items = prog?.items ?? [];
      const { groups, unmatched } = groupResourcesByProgram({
        classId: selectedClassId,
        subject: subj,
        items,
        resources,
        kind,
      });
      const coveredCount = groups.filter((g) => g.resources.length > 0).length;
      const totalFiles = groups.reduce((acc, g) => acc + g.resources.length, 0) + unmatched.length;
      return {
        subject: subj,
        chapterCount: items.length,
        coveredCount,
        totalFiles,
      };
    });
  }, [availableSubjects, programs, selectedClassId, resources, kind]);

  const noSubjectResources = useMemo(() => {
    if (!selectedClassId) return [];
    return resources.filter((r) => r.class_id === selectedClassId && !r.subject?.trim());
  }, [resources, selectedClassId]);

  const activeGrouped = useMemo(() => {
    if (!selectedClassId || !selectedSubject) return null;
    return groupResourcesByProgram({
      classId: selectedClassId,
      subject: selectedSubject,
      items: programForSubject?.items ?? [],
      resources,
      kind,
    });
  }, [selectedClassId, selectedSubject, programForSubject, resources, kind]);

  const handleQuickAddChapter = async (): Promise<void> => {
    const clean = newChapterTitle.trim().replace(/\s+/g, ' ');
    if (!clean || !selectedClassId || !selectedSubject || addingChapter) return;
    setAddingChapter(true);
    setChapterStatus(null);
    try {
      const currentItems: ProgramItem[] = programForSubject ? programForSubject.items : [];
      const nextItem: ProgramItem = {
        id: `ch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: clean,
        notes: null,
        done: false,
      };
      const saved = await saveCourseProgram({
        classId: selectedClassId,
        subject: selectedSubject,
        items: [...currentItems, nextItem],
        updatedBy: currentUserId,
      });
      setNewChapterTitle('');
      setChapterStatus(
        kind === 'practice'
          ? 'Chapitre ajouté · série prête à compléter.'
          : 'Chapitre ajouté au programme.',
      );
      onProgramSaved?.(saved);
    } catch {
      /* ne jamais afficher d’erreur brute sur la plateforme */
    } finally {
      setAddingChapter(false);
    }
  };

  return (
    <section className="ch-hub" aria-label={title}>
      <PageHeader
        title={selectedSubject ? selectedSubject : title}
        subtitle={
          selectedSubject
            ? `${activeClass?.name ?? ''}${kind === 'practice' ? ' · Séries d’exercices par chapitre' : ' · Cours classés selon le programme'}`
            : subtitle
        }
        action={
          mode === 'teacher' && onOpenNew ? (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() =>
                onOpenNew(
                  selectedClassId && selectedSubject
                    ? {
                        classIds: [selectedClassId],
                        subject: selectedSubject,
                        title: '',
                        requirePdf: kind === 'practice',
                      }
                    : null,
                )
              }
            >
              <Plus size={15} /> {actionLabel ?? (kind === 'practice' ? 'Ajouter une série' : 'Publier un cours')}
            </button>
          ) : undefined
        }
      />

      {classes.length > 1 && (
        <div className="ch-class-strip" role="tablist" aria-label="Classes">
          {classes.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={selectedClassId === c.id}
              className={selectedClassId === c.id ? 'ch-class-tab is-active' : 'ch-class-tab'}
              onClick={() => {
                setSelectedClassId(c.id);
                setSelectedSubject(null);
                setChapterStatus(null);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {!selectedSubject ? (
        <>
          {subjectCards.length === 0 ? (
            <EmptyState
              icon={kind === 'practice' ? <FileText size={24} /> : <BookOpen size={24} />}
              title="Aucune matière associée"
              hint={
                mode === 'teacher'
                  ? 'Publiez un premier document ou demandez à l’administration d’affilier les matières à cette classe.'
                  : 'Les matières de votre classe apparaîtront ici dès leur configuration.'
              }
            />
          ) : (
            <div className="ch-subject-grid">
              {subjectCards.map((card) => {
                const pct =
                  card.chapterCount > 0
                    ? Math.round((card.coveredCount / card.chapterCount) * 100)
                    : 0;
                return (
                  <button
                    key={card.subject}
                    type="button"
                    className="ch-subject-card"
                    onClick={() => {
                      setSelectedSubject(card.subject);
                      setChapterStatus(null);
                    }}
                  >
                    <div className="ch-subject-card-top">
                      <span className="ch-subject-icon" aria-hidden="true">
                        {kind === 'practice' ? <FileText size={18} /> : <BookOpen size={18} />}
                      </span>
                      <ChevronRight size={17} className="ch-subject-arrow" aria-hidden="true" />
                    </div>
                    <strong className="ch-subject-name">{card.subject}</strong>
                    <span className="ch-subject-meta tabular-nums">
                      {card.chapterCount > 0
                        ? `${card.chapterCount} chapitre${card.chapterCount > 1 ? 's' : ''} · ${card.coveredCount}/${card.chapterCount} ${kind === 'practice' ? 'PDF publiés' : 'traités'}`
                        : card.totalFiles > 0
                          ? `${card.totalFiles} ${kind === 'practice' ? 'série' : 'cours'}${card.totalFiles > 1 ? 's' : ''}`
                          : 'Programme à définir'}
                    </span>
                    {card.chapterCount > 0 && (
                      <span className="ch-progress-track" aria-hidden="true">
                        <span className="ch-progress-fill" style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {noSubjectResources.length > 0 && (
            <div className="ch-extra-section">
              <h3 className="ch-extra-title">
                {kind === 'practice' ? 'Séries sans matière précisée' : 'Cours sans matière précisée'}
              </h3>
              <div className="ch-extra-list">
                {noSubjectResources.map((res) => (
                  <div key={res.id} className="ch-file-row">
                    <div className="ch-file-info">
                      <strong>{res.title}</strong>
                      <small>{[res.attachment_name, formatDate(res.created_at)].filter(Boolean).join(' · ')}</small>
                    </div>
                    <div className="ch-file-actions">
                      {res.attachment_url && (
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          onClick={() => onOpenFile(res.attachment_url!, res.attachment_name ?? res.title)}
                        >
                          <Eye size={13} /> Lire
                        </button>
                      )}
                      {mode === 'teacher' && onDelete && res.teacher_id === currentUserId && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Supprimer ${res.title}`}
                          onClick={() => setPendingDelete(res)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="ch-detail-view">
          <div className="ch-detail-bar">
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                setSelectedSubject(null);
                setChapterStatus(null);
              }}
            >
              <ArrowLeft size={14} /> Matières
            </button>
            {activeGrouped && activeGrouped.groups.length > 0 && (
              <span className="ch-detail-counter tabular-nums">
                {activeGrouped.groups.filter((g) => g.resources.length > 0).length} / {activeGrouped.groups.length}{' '}
                {kind === 'practice' ? 'série(s) complétée(s)' : 'chapitre(s) avec cours'}
              </span>
            )}
          </div>

          {activeGrouped && activeGrouped.groups.length === 0 ? (
            <EmptyState
              icon={<FolderOpen size={24} />}
              title={`Aucun chapitre dans le programme de ${selectedSubject}`}
              hint={
                mode === 'teacher'
                  ? kind === 'practice'
                    ? 'Ajoutez les chapitres du programme : les séries d’exercices apparaîtront automatiquement ici.'
                    : 'Ajoutez les chapitres (Chapitre 1, Chapitre 2…) ci-dessous pour structurer votre cours.'
                  : 'Votre professeur n’a pas encore publié les chapitres de cette matière.'
              }
            />
          ) : (
            <ol className="ch-chapter-list">
              {activeGrouped?.groups.map((group) => {
                const hasFiles = group.resources.length > 0;
                const displayTitle =
                  kind === 'practice'
                    ? group.seriesTitle
                    : cleanChapterTopic(group.chapter.title);
                const prefillTitle =
                  kind === 'practice'
                    ? exerciseSeriesTitleForChapter(group.chapter.title)
                    : group.chapter.title;

                return (
                  <li
                    key={group.chapter.id}
                    className={hasFiles ? 'ch-chapter-card is-ready' : 'ch-chapter-card'}
                  >
                    <div className="ch-chapter-head">
                      <div className="ch-chapter-title-wrap">
                        <span className="ch-chapter-num">
                          {hasFiles ? (
                            <CheckCircle2 size={14} aria-hidden="true" />
                          ) : (
                            <Circle size={14} aria-hidden="true" />
                          )}
                          <span>{group.chapterLabel}</span>
                        </span>
                        <h3 className="ch-chapter-title">
                          <LatexText text={displayTitle} />
                        </h3>
                        {group.chapter.notes && kind === 'course' && (
                          <p className="ch-chapter-notes">
                            <LatexText text={group.chapter.notes} />
                          </p>
                        )}
                      </div>

                      {mode === 'teacher' && onOpenNew && (
                        <button
                          type="button"
                          className={hasFiles ? 'btn btn-small' : 'btn btn-primary btn-small'}
                          onClick={() =>
                            onOpenNew({
                              classIds: [selectedClassId],
                              subject: selectedSubject,
                              title: prefillTitle,
                              requirePdf: kind === 'practice',
                            })
                          }
                        >
                          <Plus size={13} />
                          <span>
                            {kind === 'practice'
                              ? hasFiles
                                ? 'Ajouter un PDF'
                                : 'Compléter (PDF)'
                              : hasFiles
                                ? 'Ajouter un cours'
                                : 'Publier le cours'}
                          </span>
                        </button>
                      )}
                    </div>

                    {hasFiles ? (
                      <div className="ch-chapter-files">
                        {group.resources.map((res) => (
                          <div key={res.id} className="ch-file-row">
                            <div className="ch-file-info">
                              <FileText size={15} className="ch-file-icon" aria-hidden="true" />
                              <div className="ch-file-text">
                                <strong>{res.attachment_name || res.title}</strong>
                                <small>{formatDate(res.created_at)}</small>
                              </div>
                            </div>
                            <div className="ch-file-actions">
                              {res.attachment_url && (
                                <button
                                  type="button"
                                  className="btn btn-small btn-primary"
                                  onClick={() => onOpenFile(res.attachment_url!, res.attachment_name ?? res.title)}
                                >
                                  <Eye size={13} /> {kind === 'practice' ? 'Lire le PDF' : 'Lire'}
                                </button>
                              )}
                              {mode === 'teacher' && onDelete && res.teacher_id === currentUserId && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  aria-label={`Supprimer ${res.title}`}
                                  onClick={() => setPendingDelete(res)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="ch-chapter-empty">
                        {kind === 'practice'
                          ? mode === 'teacher'
                            ? 'Aucun PDF joint — cliquez sur « Compléter (PDF) » pour déposer la série.'
                            : 'En attente du PDF du professeur.'
                          : mode === 'teacher'
                            ? 'Aucun support de cours publié pour ce chapitre.'
                            : 'Cours à venir.'}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {mode === 'teacher' && (
            <form
              className="ch-quick-add"
              onSubmit={(e) => {
                e.preventDefault();
                void handleQuickAddChapter();
              }}
            >
              <input
                value={newChapterTitle}
                disabled={addingChapter}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                placeholder={`Ajouter un chapitre au programme de ${selectedSubject}…`}
                aria-label="Nouveau chapitre du programme"
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={addingChapter || !newChapterTitle.trim()}
              >
                <Plus size={14} /> {addingChapter ? 'Ajout…' : 'Ajouter un chapitre'}
              </button>
            </form>
          )}

          {chapterStatus && <div className="form-success" style={{ marginTop: 10 }}>{chapterStatus}</div>}

          {activeGrouped && activeGrouped.unmatched.length > 0 && (
            <div className="ch-extra-section">
              <h3 className="ch-extra-title">
                {kind === 'practice' ? 'Autres séries publiées' : 'Autres supports publiés'}
              </h3>
              <div className="ch-extra-list">
                {activeGrouped.unmatched.map((res) => (
                  <div key={res.id} className="ch-file-row">
                    <div className="ch-file-info">
                      <FileText size={15} className="ch-file-icon" aria-hidden="true" />
                      <div className="ch-file-text">
                        <strong>{res.title}</strong>
                        <small>{[res.attachment_name, formatDate(res.created_at)].filter(Boolean).join(' · ')}</small>
                      </div>
                    </div>
                    <div className="ch-file-actions">
                      {res.attachment_url && (
                        <button
                          type="button"
                          className="btn btn-small btn-primary"
                          onClick={() => onOpenFile(res.attachment_url!, res.attachment_name ?? res.title)}
                        >
                          <Eye size={13} /> Lire
                        </button>
                      )}
                      {mode === 'teacher' && onDelete && res.teacher_id === currentUserId && (
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Supprimer ${res.title}`}
                          onClick={() => setPendingDelete(res)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {onDelete && (
        <ConfirmDialog
          open={pendingDelete !== null}
          title={deleteTitle ?? 'Supprimer'}
          message={deleteMessage ?? 'Suppression définitive de ce document.'}
          confirmLabel="Supprimer"
          danger
          onConfirm={() => {
            if (!pendingDelete) return;
            onDelete(pendingDelete.id);
            setPendingDelete(null);
          }}
          onClose={() => setPendingDelete(null)}
        />
      )}
    </section>
  );
}
