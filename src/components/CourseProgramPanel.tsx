import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Check, CheckCircle2, Circle, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { LatexText } from '@/components/LatexText';
import { EmptyState } from '@/components/ui';
import { courseProgramDocId, saveCourseProgram } from '@/lib/school';
import type { ClassInfo, ClassSubjectsMap, CourseProgram, ProgramItem } from '@/types';

export function CourseProgramPanel({
  mode,
  classes,
  classSubjectsMap,
  programs,
  defaultSubject,
  userId,
  onProgramSaved,
  onPickChapterForCourse,
}: {
  mode: 'teacher' | 'student';
  classes: ClassInfo[];
  classSubjectsMap: ClassSubjectsMap;
  programs: CourseProgram[];
  defaultSubject?: string | null;
  userId: string;
  onProgramSaved?: (program: CourseProgram) => void;
  onPickChapterForCourse?: (classId: string, subject: string, item: ProgramItem) => void;
}) {
  const [selectedClassId, setSelectedClassId] = useState<string>(classes[0]?.id ?? '');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [customSubject, setCustomSubject] = useState('');
  const [addingSubject, setAddingSubject] = useState(false);

  const [draftItems, setDraftItems] = useState<ProgramItem[]>([]);
  const [dirty, setDirty] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(classes[0]?.id ?? '');
    }
  }, [classes, selectedClassId]);

  const affiliatedSubjects = useMemo(
    () => (selectedClassId ? classSubjectsMap[selectedClassId] ?? [] : []),
    [classSubjectsMap, selectedClassId],
  );

  const programSubjectsForClass = useMemo(
    () =>
      programs
        .filter((p) => p.class_id === selectedClassId)
        .map((p) => p.subject),
    [programs, selectedClassId],
  );

  const availableSubjects = useMemo(() => {
    const set = new Set<string>(affiliatedSubjects);
    for (const s of programSubjectsForClass) set.add(s);
    if (mode === 'teacher' && defaultSubject?.trim()) {
      set.add(defaultSubject.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [affiliatedSubjects, programSubjectsForClass, mode, defaultSubject]);

  useEffect(() => {
    if (availableSubjects.length === 0) {
      setSelectedSubject('');
      return;
    }
    if (!selectedSubject || !availableSubjects.includes(selectedSubject)) {
      const preferred =
        defaultSubject && availableSubjects.includes(defaultSubject)
          ? defaultSubject
          : availableSubjects[0];
      setSelectedSubject(preferred);
    }
  }, [availableSubjects, selectedSubject, defaultSubject]);

  const activeProgram = useMemo(() => {
    if (!selectedClassId || !selectedSubject) return null;
    const targetId = courseProgramDocId(selectedClassId, selectedSubject);
    return (
      programs.find(
        (p) =>
          p.id === targetId ||
          (p.class_id === selectedClassId &&
            p.subject.trim().toLowerCase() === selectedSubject.trim().toLowerCase()),
      ) ?? null
    );
  }, [programs, selectedClassId, selectedSubject]);

  useEffect(() => {
    setDraftItems(activeProgram ? activeProgram.items.map((item) => ({ ...item })) : []);
    setDirty(false);
    setEditingId(null);
    setStatusMsg(null);
    setError(null);
  }, [activeProgram, selectedClassId, selectedSubject]);

  const activeClass = classes.find((c) => c.id === selectedClassId) ?? null;

  const persist = async (nextItems: ProgramItem[]): Promise<void> => {
    if (mode !== 'teacher' || !selectedClassId || !selectedSubject.trim()) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const saved = await saveCourseProgram({
        classId: selectedClassId,
        subject: selectedSubject,
        items: nextItems,
        updatedBy: userId,
      });
      setDraftItems(saved.items.map((i) => ({ ...i })));
      setDirty(false);
      setStatusMsg('Programme enregistré.');
      onProgramSaved?.(saved);
    } catch {
      setError('Impossible d’enregistrer le programme pour le moment.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = async (): Promise<void> => {
    const clean = newTitle.trim();
    if (!clean || !selectedClassId || !selectedSubject.trim()) return;
    const created: ProgramItem = {
      id: `ch-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: clean,
      notes: newNotes.trim() || null,
      done: false,
    };
    const next = [...draftItems, created];
    setDraftItems(next);
    setNewTitle('');
    setNewNotes('');
    setDirty(true);
    await persist(next);
  };

  const handleToggleDone = async (id: string): Promise<void> => {
    if (mode !== 'teacher') return;
    const next = draftItems.map((item) =>
      item.id === id ? { ...item, done: !item.done } : item,
    );
    setDraftItems(next);
    await persist(next);
  };

  const handleMove = async (index: number, delta: -1 | 1): Promise<void> => {
    if (mode !== 'teacher') return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= draftItems.length) return;
    const next = draftItems.slice();
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setDraftItems(next);
    await persist(next);
  };

  const handleRemove = async (id: string): Promise<void> => {
    if (mode !== 'teacher') return;
    const next = draftItems.filter((item) => item.id !== id);
    setDraftItems(next);
    await persist(next);
  };

  const startEdit = (item: ProgramItem): void => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditNotes(item.notes ?? '');
  };

  const commitEdit = async (): Promise<void> => {
    if (!editingId || !editTitle.trim()) return;
    const next = draftItems.map((item) =>
      item.id === editingId
        ? { ...item, title: editTitle.trim(), notes: editNotes.trim() || null }
        : item,
    );
    setDraftItems(next);
    setEditingId(null);
    await persist(next);
  };

  const handleConfirmCustomSubject = (): void => {
    const clean = customSubject.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) return;
    setSelectedSubject(clean);
    setCustomSubject('');
    setAddingSubject(false);
  };

  const completedCount = draftItems.filter((item) => item.done).length;

  return (
    <section className="panel program-panel" aria-label="Programme des cours">
      <div className="program-panel-head">
        <div>
          <h2>Programme des cours</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {mode === 'teacher'
              ? 'Définissez et mettez à jour la progression du programme pour chaque classe et matière.'
              : 'Consultez la progression officielle du programme dans chaque matière de votre classe.'}
          </p>
        </div>
        {draftItems.length > 0 && (
          <div className="program-progress-summary tabular-nums">
            {completedCount} / {draftItems.length} chapitre{draftItems.length > 1 ? 's' : ''} traité{completedCount > 1 ? 's' : ''}
          </div>
        )}
      </div>

      <div className="program-selectors">
        {classes.length > 1 && (
          <div className="program-selector-group">
            <span className="program-selector-label">Classe</span>
            <div className="program-chip-row">
              {classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`program-tab-btn${selectedClassId === c.id ? ' is-active' : ''}`}
                  onClick={() => setSelectedClassId(c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="program-selector-group">
          <span className="program-selector-label">
            Matière {activeClass ? `· ${activeClass.name}` : ''}
          </span>
          <div className="program-chip-row">
            {availableSubjects.map((subj) => {
              const hasProgram = programs.some(
                (p) =>
                  p.class_id === selectedClassId &&
                  p.subject.toLowerCase() === subj.toLowerCase() &&
                  p.items.length > 0,
              );
              const isAffiliated = affiliatedSubjects.includes(subj);
              return (
                <button
                  key={subj}
                  type="button"
                  className={`program-tab-btn${selectedSubject === subj ? ' is-active' : ''}`}
                  onClick={() => setSelectedSubject(subj)}
                >
                  <span>{subj}</span>
                  {hasProgram && <Check size={13} />}
                  {mode === 'teacher' && affiliatedSubjects.length > 0 && !isAffiliated && (
                    <span className="program-unaffiliated-mark" title="Matière non affiliée à cette classe par l'administration">
                      *
                    </span>
                  )}
                </button>
              );
            })}
            {mode === 'teacher' && (
              <button
                type="button"
                className="program-tab-btn is-add"
                onClick={() => setAddingSubject((v) => !v)}
              >
                <Plus size={13} /> Autre matière
              </button>
            )}
          </div>

          {mode === 'teacher' && addingSubject && (
            <div className="subject-inline-create" style={{ marginTop: 8 }}>
              <input
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleConfirmCustomSubject();
                  }
                }}
                placeholder="Nom de la matière (ex. Mathématiques)…"
                aria-label="Matière du programme"
              />
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={handleConfirmCustomSubject}
                disabled={customSubject.trim().length < 2}
              >
                Valider
              </button>
            </div>
          )}
        </div>
      </div>

      {selectedClassId && selectedSubject ? (
        <div className="program-list-wrap">
          {draftItems.length === 0 ? (
            <EmptyState
              icon={<BookOpenCheck size={22} />}
              title={`Aucun point de programme en ${selectedSubject}`}
              hint={
                mode === 'teacher'
                  ? `Ajoutez les chapitres du programme de ${selectedSubject} pour la classe ${activeClass?.name ?? ''}.`
                  : 'Votre professeur n’a pas encore saisi le programme pour cette matière.'
              }
            />
          ) : (
            <ol className="program-list">
              {draftItems.map((item, idx) => {
                const isEditing = editingId === item.id;
                return (
                  <li key={item.id} className={`program-item${item.done ? ' is-done' : ''}`}>
                    {mode === 'teacher' ? (
                      <button
                        type="button"
                        className="program-check-btn"
                        aria-label={item.done ? 'Marquer comme à faire' : 'Marquer comme traité'}
                        disabled={saving}
                        onClick={() => void handleToggleDone(item.id)}
                      >
                        {item.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                      </button>
                    ) : (
                      <span className="program-check-static" aria-hidden="true">
                        {item.done ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                      </span>
                    )}

                    <div className="program-item-body">
                      {isEditing ? (
                        <div className="program-edit-fields">
                          <input
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            placeholder="Intitulé du chapitre…"
                            autoFocus
                          />
                          <input
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Objectifs ou notions clés (facultatif)…"
                          />
                          <div className="program-edit-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-small"
                              disabled={saving || !editTitle.trim()}
                              onClick={() => void commitEdit()}
                            >
                              <Save size={13} /> Enregistrer
                            </button>
                            <button
                              type="button"
                              className="btn btn-small"
                              onClick={() => setEditingId(null)}
                            >
                              <X size={13} /> Annuler
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="program-item-title">
                            <span className="program-item-num tabular-nums">
                              {String(idx + 1).padStart(2, '0')}.
                            </span>{' '}
                            <LatexText text={item.title} />
                          </div>
                          {item.notes && (
                            <div className="program-item-notes">
                              <LatexText text={item.notes} />
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    {mode === 'teacher' && !isEditing && (
                      <div className="program-item-actions">
                        {onPickChapterForCourse && (
                          <button
                            type="button"
                            className="btn btn-small"
                            title="Publier un cours sur ce chapitre"
                            onClick={() => onPickChapterForCourse(selectedClassId, selectedSubject, item)}
                          >
                            <Plus size={13} /> Cours
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Monter"
                          disabled={saving || idx === 0}
                          onClick={() => void handleMove(idx, -1)}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Descendre"
                          disabled={saving || idx === draftItems.length - 1}
                          onClick={() => void handleMove(idx, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Modifier ce point"
                          disabled={saving}
                          onClick={() => startEdit(item)}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Supprimer ce point"
                          disabled={saving}
                          onClick={() => void handleRemove(item.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {mode === 'teacher' && (
            <form
              className="program-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                void handleAddItem();
              }}
            >
              <div className="program-add-inputs">
                <input
                  value={newTitle}
                  disabled={saving}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={`Nouveau chapitre en ${selectedSubject} (ex. Chapitre 1 — Limites et continuité)…`}
                  aria-label="Titre du chapitre"
                />
                <input
                  value={newNotes}
                  disabled={saving}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Sous-thèmes ou remarques (facultatif)…"
                  aria-label="Remarques du chapitre"
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !newTitle.trim()}
              >
                <Plus size={15} /> {saving ? 'Enregistrement…' : 'Ajouter au programme'}
              </button>
            </form>
          )}

          {dirty && mode === 'teacher' && (
            <div style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-small"
                disabled={saving}
                onClick={() => void persist(draftItems)}
              >
                <Save size={13} /> Enregistrer les modifications
              </button>
            </div>
          )}

          {statusMsg && <div className="form-success" style={{ marginTop: 10 }}>{statusMsg}</div>}
          {error && <div className="form-error" style={{ marginTop: 10 }}>{error}</div>}
        </div>
      ) : (
        <EmptyState
          icon={<BookOpenCheck size={22} />}
          title="Aucune matière associée"
          hint={
            mode === 'teacher'
              ? 'Sélectionnez ou ajoutez une matière pour commencer son programme.'
              : 'L’administration n’a pas encore affilié de matières à votre classe.'
          }
        />
      )}
    </section>
  );
}
