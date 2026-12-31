import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addDoc, collection, getDocs, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { ArrowRight, Download, ExternalLink, Play } from 'lucide-react';
import SettingsScreen from '@/SettingsScreen';
import Mailbox from '@/Mailbox';
import AppShell, { type NavEntry } from '@/AppShell';
import { AttachmentPreview } from '@/components/AttachmentPreview';
import { Badge, EmptyState, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';
import { db, FIRESTORE_EPOCH, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import { fetchStudentMailRecipients, type MailRecipient } from '@/lib/mail';
import { createSchoolFileUrl, isSafeMediaUrl, removeSchoolFile, sanitizeDownloadName, uploadSchoolFile } from '@/lib/storage';
import { useSettings } from '@/lib/settings';
import {
  formatDate,
  formatDateTime,
  identifierOf,
  type Announcement,
  type CourseItem,
  type Exercise,
  type PracticeExercise,
  type Profile,
  type Submission,
  type VideoItem,
} from '@/types';
import {
  IconBookCourse,
  IconFilm,
  IconMail,
  IconNotebook,
  IconOpenBook,
  IconPaperPlane,
  IconSpeaker,
  IconSunrise,
} from '@/icons';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue d’ensemble', icon: <IconSunrise /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'courses', label: 'Cours', icon: <IconBookCourse /> },
  { id: 'practice', label: 'Exercices', icon: <IconOpenBook /> },
  { id: 'exercises', label: 'Exercices à rendre', icon: <IconNotebook /> },
  { id: 'submissions', label: 'Mes rendus', icon: <IconPaperPlane /> },
  { id: 'videos', label: 'Vidéos', icon: <IconFilm /> },
  { id: 'announcements', label: 'Annonces', icon: <IconSpeaker /> },
];

type SubmitState = { exercise: Exercise; note: string; file: File | null; error: string | null; busy: boolean } | null;

export default function StudentApp({ profile }: { profile: Profile }) {
  const { noteMax } = useSettings();
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    setNavTick((n) => n + 1);
  };
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [practiceExercises, setPracticeExercises] = useState<PracticeExercise[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [mailRecipients, setMailRecipients] = useState<MailRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<SubmitState>(null);
  const [playing, setPlaying] = useState<VideoItem | null>(null);
  const [playingUrl, setPlayingUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!playing) {
      setPlayingUrl(null);
      return;
    }
    let alive = true;
    void createSchoolFileUrl(playing.url).then((url) => {
      if (alive) setPlayingUrl(url);
    });
    return () => {
      alive = false;
    };
  }, [playing]);

  useEffect(() => {
    if (!profile.class_id) {
      setLoading(false);
      return;
    }
    const load = async (): Promise<void> => {
      try {
        const [crsSnap, pracSnap, exSnap, subSnap, vidAllSnap, vidClassSnap, annSnap, recipients] = await Promise.all([
          getDocs(query(collection(db, 'courses'), where('class_id', '==', profile.class_id), limit(100))),
          getDocs(query(collection(db, 'practice_exercises'), where('class_id', '==', profile.class_id), limit(100))),
          getDocs(query(collection(db, 'exercises'), where('class_id', '==', profile.class_id), limit(100))),
          getDocs(query(collection(db, 'submissions'), where('student_id', '==', profile.id), limit(100))),
          getDocs(query(collection(db, 'videos'), where('class_id', '==', null), limit(100))),
          getDocs(query(collection(db, 'videos'), where('class_id', '==', profile.class_id), limit(100))),
          getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
          fetchStudentMailRecipients(profile.class_id),
        ]);
        setMailRecipients(recipients);

        setCourses(
          crsSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                class_id: String(data.class_id ?? ''),
                teacher_id: String(data.teacher_id ?? ''),
                subject: (data.subject as string | null) ?? null,
                title: String(data.title ?? ''),
                description: (data.description as string | null) ?? null,
                attachment_url: (data.attachment_url as string | null) ?? null,
                attachment_name: (data.attachment_name as string | null) ?? null,
                created_at: timestampToIso(data.created_at),
              };
            })
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );

        setPracticeExercises(
          pracSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                class_id: String(data.class_id ?? ''),
                teacher_id: String(data.teacher_id ?? ''),
                subject: (data.subject as string | null) ?? null,
                title: String(data.title ?? ''),
                description: (data.description as string | null) ?? null,
                attachment_url: (data.attachment_url as string | null) ?? null,
                attachment_name: (data.attachment_name as string | null) ?? null,
                created_at: timestampToIso(data.created_at),
              };
            })
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );

        setExercises(
          exSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                class_id: String(data.class_id ?? ''),
                teacher_id: String(data.teacher_id ?? ''),
                title: String(data.title ?? ''),
                instruction: String(data.instruction ?? ''),
                due_at: String(data.due_at ?? ''),
                attachment_url: (data.attachment_url as string | null) ?? null,
                created_at: timestampToIso(data.created_at),
              };
            })
            .sort((a, b) => a.due_at.localeCompare(b.due_at)),
        );

        setSubmissions(
          subSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                exercise_id: String(data.exercise_id ?? ''),
                student_id: String(data.student_id ?? ''),
                note: (data.note as string | null) ?? null,
                attachment_url: (data.attachment_url as string | null) ?? null,
                status: (data.status === 'graded' ? 'graded' : 'submitted') as Submission['status'],
                grade: typeof data.grade === 'number' ? data.grade : null,
                feedback: (data.feedback as string | null) ?? null,
                created_at: timestampToIso(data.created_at),
              };
            })
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );

        const videoMap = new Map<string, VideoItem>();
        for (const d of [...vidAllSnap.docs, ...vidClassSnap.docs]) {
          const data = d.data();
          videoMap.set(d.id, {
            id: d.id,
            teacher_id: String(data.teacher_id ?? ''),
            class_id: (data.class_id as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            url: String(data.url ?? ''),
            created_at: timestampToIso(data.created_at),
          });
        }
        setVideos([...videoMap.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)));

        setAnnouncements(
          annSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              author_id: String(data.author_id ?? ''),
              title: String(data.title ?? ''),
              body: String(data.body ?? ''),
              created_at: timestampToIso(data.created_at),
            };
          }),
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'student_workspace');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [profile]);

  if (loading) return <div className="boot">Chargement de votre espace…</div>;

  const submittedIds = new Set(submissions.map((item) => item.exercise_id));
  const pending = exercises.filter((item) => !submittedIds.has(item.id));

  const openSubmit = (exercise: Exercise): void => setSubmitting({ exercise, note: '', file: null, error: null, busy: false });

  const closeSubmit = (): void => {
    if (submitting?.busy) return;
    setSubmitting(null);
  };

  const sendSubmission = async (): Promise<void> => {
    if (!submitting) return;
    setSubmitting({ ...submitting, busy: true, error: null });
    let filePath: string | null = null;
    if (submitting.file) {
      const uploaded = await uploadSchoolFile(submitting.file, 'submissions', profile.id);
      if (uploaded.error || !uploaded.path) {
        setSubmitting({ ...submitting, busy: false, error: uploaded.error ?? 'Votre fichier n’a pas pu être envoyé. Réessayez.' });
        return;
      }
      filePath = uploaded.path;
    }
    try {
      const created = await addDoc(collection(db, 'submissions'), {
        exercise_id: submitting.exercise.id,
        student_id: profile.id,
        note: submitting.note.trim() ? submitting.note.trim() : null,
        attachment_url: filePath,
        status: 'submitted',
        created_at: serverTimestamp(),
      });
      setSubmissions((current) => [
        {
          id: created.id,
          exercise_id: submitting.exercise.id,
          student_id: profile.id,
          note: submitting.note.trim() ? submitting.note.trim() : null,
          attachment_url: filePath,
          status: 'submitted',
          grade: null,
          feedback: null,
          created_at: new Date().toISOString(),
        },
        ...current,
      ]);
      setSubmitting(null);
    } catch {
      if (filePath) await removeSchoolFile(filePath);
      setSubmitting({ ...submitting, busy: false, error: 'L’envoi a échoué. Vérifiez votre connexion et réessayez.' });
    }
  };

  const screens: Record<string, ReactNode> = {
    overview: (
      <OverviewScreen
        profile={profile}
        coursesCount={courses.length}
        practiceCount={practiceExercises.length}
        pending={pending}
        submissionsCount={submissions.length}
        videos={videos.length}
        announcements={announcements.slice(0, 3)}
        onSubmit={openSubmit}
        onNavigate={handleNavigate}
      />
    ),
    mailbox: (
      <Mailbox
        profile={profile}
        recipients={mailRecipients}
        subtitle="Écrire à vos professeurs ou à l’administration (texte uniquement)"
        emptyRecipientsText="Aucun professeur ou administrateur disponible pour le moment."
        resetSignal={navTick}
        onDetailChange={setSubPage}
      />
    ),
    courses: (
      <StudentResourcesScreen
        title="Cours"
        subtitle="Libre accès · sans échéance"
        searchPlaceholder="Rechercher un cours…"
        emptyTitle="Aucun cours publié pour votre classe"
        emptyIcon={<IconBookCourse size={24} />}
        items={courses}
      />
    ),
    practice: (
      <StudentResourcesScreen
        title="Exercices"
        subtitle="Libre accès · sans rendu obligatoire"
        searchPlaceholder="Rechercher un exercice…"
        emptyTitle="Aucun exercice en libre accès"
        emptyIcon={<IconOpenBook size={24} />}
        items={practiceExercises}
      />
    ),
    exercises: (
      <ExercisesScreen
        exercises={exercises}
        submittedIds={submittedIds}
        onSubmit={openSubmit}
      />
    ),
    submissions: <SubmissionsScreen submissions={submissions} exercises={exercises} />,
    videos: <VideosScreen videos={videos} onPlay={setPlaying} />,
    announcements: <AnnouncementsScreen announcements={announcements} />,
  };

  if (active === 'settings') {
    return (
      <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
        <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
      </AppShell>
    );
  }

  return (
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
      {screens[active] ?? screens.overview}

      {submitting && (
        <Modal title={submitting.exercise.title} onClose={closeSubmit}>
          <p className="modal-sub">Échéance : {formatDateTime(submitting.exercise.due_at)}</p>
          <label className="field">
            <span className="field-label">
              <span>Note d’accompagnement</span>
              <em>{noteMax} car. max</em>
            </span>
            <textarea
              rows={4}
              maxLength={noteMax}
              value={submitting.note}
              placeholder="Précisions ou réponse rédigée…"
              onChange={(event) => setSubmitting({ ...submitting, note: event.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label"><span>Pièce jointe (PDF, image, Word)</span></span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              disabled={submitting.busy}
              onChange={(event) => setSubmitting({ ...submitting, file: event.target.files?.[0] ?? null })}
            />
          </label>
          {submitting.file && <small className="file-chip"><span>{submitting.file.name}</span></small>}
          {submitting.error && <div className="form-error">{submitting.error}</div>}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={closeSubmit} disabled={submitting.busy}>Annuler</button>
            <button className="btn btn-primary" type="button" onClick={() => void sendSubmission()} disabled={submitting.busy}>
              {submitting.busy ? 'Envoi…' : 'Envoyer le rendu'}
            </button>
          </div>
        </Modal>
      )}

      {playing && (
        <Modal title={playing.title} onClose={() => setPlaying(null)} wide>
          <div className="video-frame">
            {playingUrl ? (
              <video src={playingUrl} controls autoPlay playsInline style={{ width: '100%', height: '100%', background: '#000' }} />
            ) : (
              <div className="boot" style={{ minHeight: '100%' }}>Chargement de la vidéo…</div>
            )}
          </div>
          {playing.description && <p className="modal-sub" style={{ marginTop: 14, marginBottom: 0 }}>{playing.description}</p>}
        </Modal>
      )}
    </AppShell>
  );
}

function OverviewScreen({
  profile,
  coursesCount,
  practiceCount,
  pending,
  submissionsCount,
  videos,
  announcements,
  onSubmit,
  onNavigate,
}: {
  profile: Profile;
  coursesCount: number;
  practiceCount: number;
  pending: Exercise[];
  submissionsCount: number;
  videos: number;
  announcements: Announcement[];
  onSubmit: (exercise: Exercise) => void;
  onNavigate: (id: string) => void;
}) {
  const firstName = profile.full_name.split(' ')[0] || profile.full_name;
  return (
    <>
      <PageHeader
        title={`Bonjour, ${firstName}`}
        subtitle={`${profile.identifiant ?? identifierOf(profile.email)} · ${profile.track === 'renforcement' ? 'En renforcement' : 'En cours'}`}
        action={
          <button className="btn btn-primary" type="button" onClick={() => onNavigate('exercises')}>
            Exercices à rendre <ArrowRight size={14} />
          </button>
        }
      />

      <KpiStrip
        items={[
          { label: 'Cours', value: coursesCount },
          { label: 'Exercices', value: practiceCount },
          { label: 'À rendre', value: pending.length },
          { label: 'Rendus', value: submissionsCount },
          { label: 'Vidéos', value: videos },
        ]}
      />

      <div className="workspace-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>À rendre prochainement</h2>
            {pending.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('exercises')}>
                Tout voir
              </button>
            )}
          </div>
          {pending.length === 0 ? (
            <EmptyState
              icon={<IconOpenBook size={24} />}
              title="Aucun devoir en attente"
              hint="Tous les exercices assignés à votre classe ont été rendus."
            />
          ) : (
            pending.slice(0, 5).map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <MetaLine items={[`Échéance : ${formatDate(item.due_at)}`]} />
                </div>
                <button className="btn btn-small btn-primary" type="button" onClick={() => onSubmit(item)}>
                  Rendre
                </button>
              </div>
            ))
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Annonces récentes</h2>
            {announcements.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('announcements')}>
                Toutes les annonces
              </button>
            )}
          </div>
          {announcements.length === 0 ? (
            <EmptyState icon={<IconSpeaker size={24} />} title="Aucune annonce" />
          ) : (
            announcements.map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.body.slice(0, 110)}{item.body.length > 110 ? '…' : ''}</small>
                  <MetaLine items={[formatDate(item.created_at)]} />
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}

function StudentResourcesScreen({
  title,
  subtitle,
  searchPlaceholder,
  emptyTitle,
  emptyIcon,
  items,
}: {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  emptyTitle: string;
  emptyIcon: ReactNode;
  items: (CourseItem | PracticeExercise)[];
}) {
  const [queryText, setQueryText] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');

  const subjects = useMemo(() => {
    const list = new Set<string>();
    for (const item of items) {
      if (item.subject) list.add(item.subject);
    }
    return [...list].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [items]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((item) => {
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.description ?? '').toLowerCase().includes(q) &&
        !(item.subject ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, queryText, subjectFilter]);

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {items.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder={searchPlaceholder}
            label={searchPlaceholder}
          />
          {subjects.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par matière"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="all">Toutes les matières ({items.length})</option>
              {subjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj} ({items.filter((i) => i.subject === subj).length})
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={emptyIcon} title={emptyTitle} />
      ) : (
        <div className="cards">
          {filtered.map((item) => {
            const isExternal = Boolean(item.attachment_url && item.attachment_url.startsWith('http'));
            return (
              <article className="card" key={item.id}>
                <div className="card-top">
                  <MetaLine items={[item.subject, formatDate(item.created_at)]} />
                </div>
                <h3>{item.title}</h3>
                {item.description && <p>{item.description}</p>}
                {item.attachment_url && (
                  <div className="attach-card-media">
                    <AttachmentPreview path={item.attachment_url} label={item.attachment_name ?? item.title} />
                  </div>
                )}
                {item.attachment_url && (
                  <div className="card-actions">
                    <span />
                    <button
                      className="btn btn-primary btn-small"
                      type="button"
                      onClick={() => void openSchoolFile(item.attachment_url!, item.attachment_name ?? item.title)}
                    >
                      {isExternal ? <><ExternalLink size={13} /> Ouvrir</> : <><Download size={13} /> Télécharger</>}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function ExercisesScreen({
  exercises,
  submittedIds,
  onSubmit,
}: {
  exercises: Exercise[];
  submittedIds: Set<string>;
  onSubmit: (exercise: Exercise) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [queryText, setQueryText] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return exercises.filter((item) => {
      const done = submittedIds.has(item.id);
      if (filter === 'todo' && done) return false;
      if (filter === 'done' && !done) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.instruction.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, submittedIds, filter, queryText]);

  const todoCount = exercises.filter((item) => !submittedIds.has(item.id)).length;
  const doneCount = exercises.length - todoCount;

  return (
    <>
      <PageHeader title="Exercices à rendre" />
      <div className="toolbar">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Rechercher un exercice à rendre…"
          label="Rechercher un exercice à rendre"
        />
        <FilterTabs
          label="Filtrer par état"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Tous', count: exercises.length },
            { id: 'todo', label: 'À faire', count: todoCount },
            { id: 'done', label: 'Rendus', count: doneCount },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<IconNotebook size={24} />} title="Aucun exercice à rendre" />
      ) : (
        <div className="cards">
          {filtered.map((item) => {
            const done = submittedIds.has(item.id);
            return (
              <article className="card" key={item.id}>
                <div className="card-top">
                  <Badge tone={done ? 'green' : 'amber'}>{done ? 'Rendu' : 'À faire'}</Badge>
                  <small>Pour le {formatDate(item.due_at)}</small>
                </div>
                <h3>{item.title}</h3>
                <p>{item.instruction}</p>
                {item.attachment_url && (
                  <div className="attach-card-media">
                    <AttachmentPreview path={item.attachment_url} label={item.title} />
                  </div>
                )}
                {(item.attachment_url || !done) && (
                  <div className="card-actions">
                    {item.attachment_url ? (
                      <button className="link" type="button" onClick={() => void openSchoolFile(item.attachment_url!, item.title)}>
                        Document joint <ExternalLink size={13} />
                      </button>
                    ) : <span />}
                    {!done && (
                      <button className="btn btn-primary btn-small" type="button" onClick={() => onSubmit(item)}>
                        Rendre
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

async function openSchoolFile(path: string, fileName?: string): Promise<void> {
  const url = await createSchoolFileUrl(path);
  if (!url || !isSafeMediaUrl(url)) return;
  const link = document.createElement('a');
  link.href = url;
  if (url.startsWith('data:')) {
    link.download = sanitizeDownloadName(fileName, 'document');
  } else {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function SubmissionsScreen({ submissions, exercises }: { submissions: Submission[]; exercises: Exercise[] }) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'graded'>('all');
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';

  const filtered = submissions.filter((item) => {
    if (filter === 'pending' && item.status !== 'submitted') return false;
    if (filter === 'graded' && item.status !== 'graded') return false;
    return true;
  });

  return (
    <>
      <PageHeader title="Mes rendus" />
      <div className="toolbar">
        <FilterTabs
          label="Filtrer les rendus"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Tous', count: submissions.length },
            { id: 'pending', label: 'En attente', count: submissions.filter((s) => s.status === 'submitted').length },
            { id: 'graded', label: 'Traités', count: submissions.filter((s) => s.status === 'graded').length },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<IconPaperPlane size={24} />} title="Aucun rendu" />
      ) : (
        <div className="panel">
          {filtered.map((item) => (
            <div className="row" key={item.id}>
              <div>
                <strong>{titleOf(item.exercise_id)}</strong>
                <MetaLine
                  items={[
                    `Envoyé le ${formatDateTime(item.created_at)}`,
                    item.note ? `« ${item.note.slice(0, 80)}${item.note.length > 80 ? '…' : ''} »` : null,
                  ]}
                />
                {item.status === 'graded' && item.feedback && (
                  <small className="feedback-line">Retour : « {item.feedback} »</small>
                )}
                {item.attachment_url && (
                  <div className="attach-card-media">
                    <AttachmentPreview path={item.attachment_url} label={`Rendu · ${titleOf(item.exercise_id)}`} compact />
                  </div>
                )}
              </div>
              {item.status === 'graded' ? <Badge tone="green">Traité</Badge> : <Badge tone="blue">En attente</Badge>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function VideosScreen({ videos, onPlay }: { videos: VideoItem[]; onPlay: (video: VideoItem) => void }) {
  const [queryText, setQueryText] = useState('');
  const filtered = videos.filter((v) => {
    const q = queryText.trim().toLowerCase();
    return !q || v.title.toLowerCase().includes(q) || (v.description ?? '').toLowerCase().includes(q);
  });

  return (
    <>
      <PageHeader title="Vidéos" />
      {videos.length > 0 && (
        <div className="toolbar">
          <SearchBar value={queryText} onChange={setQueryText} placeholder="Rechercher une vidéo…" label="Rechercher une vidéo" />
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={<IconFilm size={24} />} title="Aucune vidéo" />
      ) : (
        <div className="cards">
          {filtered.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[item.class_id ? 'Votre classe' : 'Toutes classes', formatDate(item.created_at)]} />
              </div>
              <h3>{item.title}</h3>
              {item.description && <p>{item.description}</p>}
              <div className="card-actions">
                <span />
                <button className="btn btn-primary btn-small" type="button" onClick={() => onPlay(item)}>
                  <Play size={13} /> Regarder
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function AnnouncementsScreen({ announcements }: { announcements: Announcement[] }) {
  return (
    <>
      <PageHeader title="Annonces" />
      {announcements.length === 0 ? (
        <EmptyState icon={<IconSpeaker size={24} />} title="Aucune annonce" />
      ) : (
        <div className="cards">
          {announcements.map((item) => (
            <article className="card" key={item.id}>
              <MetaLine items={[formatDate(item.created_at)]} />
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
