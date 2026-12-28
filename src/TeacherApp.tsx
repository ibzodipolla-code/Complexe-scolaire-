import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { ExternalLink, Plus } from 'lucide-react';
import SettingsScreen from '@/SettingsScreen';
import Messenger from '@/Messenger';
import AppShell, { type NavEntry } from '@/AppShell';
import UserAvatar from '@/components/UserAvatar';
import { Badge, ConfirmDialog, EmptyState, Field, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';
import { db, FIRESTORE_EPOCH, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import { createSchoolFileUrl, removeSchoolFile, uploadSchoolFile } from '@/lib/storage';
import { fetchProfilesOfStudents, fetchTeacherAssignments } from '@/lib/school';
import { formatDate, formatDateTime, identifierOf, type Announcement, type ClassInfo, type Exercise, type Profile, type Submission, type VideoItem } from '@/types';
import {
  IconBell,
  IconChat,
  IconDashboardSquares,
  IconFileCheck,
  IconNotebook,
  IconPlayScreen,
  IconSliders,
  IconUsers,
} from '@/icons';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue générale', icon: <IconDashboardSquares /> },
  { id: 'messenger', label: 'Messagerie', icon: <IconChat /> },
  { id: 'exercises', label: 'Exercices', icon: <IconNotebook /> },
  { id: 'submissions', label: 'Rendus', icon: <IconFileCheck /> },
  { id: 'students', label: 'Élèves', icon: <IconUsers /> },
  { id: 'videos', label: 'Vidéos', icon: <IconPlayScreen /> },
  { id: 'announcements', label: 'Annonces', icon: <IconBell /> },
  { id: 'settings', label: 'Paramètres', icon: <IconSliders /> },
];

type StudentsMap = Record<string, Profile>;

export default function TeacherApp({ profile }: { profile: Profile }) {
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    setNavTick((n) => n + 1);
  };
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [myClassIds, setMyClassIds] = useState<string[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [showVideoForm, setShowVideoForm] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [reviewing, setReviewing] = useState<Submission | null>(null);

  const loadAll = useCallback(async (): Promise<void> => {
    try {
      const [clsSnap, myIds, exSnap, sbsSnap, vidSnap, annSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchTeacherAssignments(profile.id),
        getDocs(query(collection(db, 'exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'submissions'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(150))),
        getDocs(query(collection(db, 'videos'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
      ]);

      setClasses(
        clsSnap.docs
          .map((d) => ({
            id: d.id,
            name: String(d.data().name ?? ''),
            level: Number(d.data().level ?? 0),
          }))
          .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
      );
      setMyClassIds(myIds);
      const assignedStudents = myIds.length > 0 ? await fetchProfilesOfStudents(myIds) : [];
      setStudents(assignedStudents);

      setExercises(
        exSnap.docs.map((d) => {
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
        }),
      );

      setSubmissions(
        sbsSnap.docs.map((d) => {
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
        }),
      );

      setVideos(
        vidSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            teacher_id: String(data.teacher_id ?? ''),
            class_id: (data.class_id as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            url: String(data.url ?? ''),
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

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
      handleFirestoreError(error, OperationType.LIST, 'teacher_workspace');
    } finally {
      setLoading(false);
    }
  }, [profile.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  if (loading) return <div className="boot">Chargement de l’espace professeur…</div>;

  const classNameOf = (id: string | null): string => classes.find((item) => item.id === id)?.name ?? 'Toutes classes';
  const studentMap: StudentsMap = Object.fromEntries(students.map((item) => [item.id, item]));
  const pendingSubmissions = submissions.filter((item) => item.status === 'submitted');
  const myClassInfos = classes.filter((c) => myClassIds.includes(c.id));

  const openFile = async (path: string): Promise<void> => {
    const url = await createSchoolFileUrl(path);
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const deleteExercise = async (id: string): Promise<void> => {
    const exercise = exercises.find((item) => item.id === id);
    try {
      await deleteDoc(doc(db, 'exercises', id));
      if (exercise?.attachment_url && !exercise.attachment_url.startsWith('http')) await removeSchoolFile(exercise.attachment_url);
      setExercises((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `exercises/${id}`);
    }
  };

  const deleteVideo = async (id: string): Promise<void> => {
    const video = videos.find((item) => item.id === id);
    try {
      await deleteDoc(doc(db, 'videos', id));
      if (video?.url && !video.url.startsWith('http')) await removeSchoolFile(video.url);
      setVideos((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `videos/${id}`);
    }
  };

  const deleteAnnouncement = async (id: string): Promise<void> => {
    try {
      await deleteDoc(doc(db, 'announcements', id));
      setAnnouncements((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const saveReview = async (feedback: string): Promise<string | null> => {
    if (!reviewing) return null;
    try {
      await updateDoc(doc(db, 'submissions', reviewing.id), {
        status: 'graded',
        feedback: feedback.trim() || null,
        updated_at: serverTimestamp(),
      });
      setSubmissions((current) =>
        current.map((item) =>
          item.id === reviewing.id ? { ...item, status: 'graded', feedback: feedback.trim() || null } : item,
        ),
      );
      setReviewing(null);
      return null;
    } catch {
      return 'Le commentaire n’a pas pu être enregistré.';
    }
  };

  const screens: Record<string, ReactNode> = {
    overview: (
      <Overview
        profile={profile}
        students={students}
        exercises={exercises}
        pendingSubmissions={pendingSubmissions}
        myClasses={myClassInfos}
        announcements={announcements.slice(0, 3)}
        studentMap={studentMap}
        onNewExercise={() => setShowExerciseForm(true)}
        onReview={setReviewing}
        onNavigate={handleNavigate}
      />
    ),
    messenger: <Messenger profile={profile} resetSignal={navTick} onConversationChange={setSubPage} />,
    students: <StudentsScreen students={students} myClasses={myClassInfos} classNameOf={classNameOf} />,
    exercises: <ExercisesScreen exercises={exercises} classNameOf={classNameOf} onNew={() => setShowExerciseForm(true)} onDelete={deleteExercise} onOpenFile={openFile} />,
    submissions: <SubmissionsScreen submissions={submissions} studentMap={studentMap} exercises={exercises} onReview={setReviewing} onOpenFile={openFile} />,
    videos: <VideosScreen videos={videos} classNameOf={classNameOf} onNew={() => setShowVideoForm(true)} onDelete={deleteVideo} onOpenFile={openFile} />,
    announcements: <AnnouncementsScreen announcements={announcements} onNew={() => setShowAnnouncementForm(true)} onDelete={deleteAnnouncement} />,
  };

  if (active === 'settings') {
    return (
      <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
        <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
      </AppShell>
    );
  }

  return (
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate} fullBleed={active === 'messenger'}>
      {screens[active] ?? screens.overview}
      {showExerciseForm && (
        <ExerciseForm
          classes={myClassInfos.length > 0 ? myClassInfos : classes}
          teacherId={profile.id}
          onClose={() => setShowExerciseForm(false)}
          onCreated={(created) => setExercises((current) => [created, ...current])}
        />
      )}
      {showVideoForm && (
        <VideoForm
          classes={myClassInfos.length > 0 ? myClassInfos : classes}
          teacherId={profile.id}
          onClose={() => setShowVideoForm(false)}
          onCreated={(created) => setVideos((current) => [created, ...current])}
        />
      )}
      {showAnnouncementForm && (
        <AnnouncementForm
          teacherId={profile.id}
          onClose={() => setShowAnnouncementForm(false)}
          onCreated={(created) => setAnnouncements((current) => [created, ...current])}
        />
      )}
      {reviewing && (
        <ReviewForm
          submission={reviewing}
          studentName={studentMap[reviewing.student_id]?.full_name ?? 'Élève'}
          exerciseTitle={exercises.find((item) => item.id === reviewing.exercise_id)?.title ?? 'Exercice'}
          onClose={() => setReviewing(null)}
          onSave={saveReview}
          onOpenFile={openFile}
        />
      )}
    </AppShell>
  );
}

function Overview({
  profile,
  students,
  exercises,
  pendingSubmissions,
  myClasses,
  announcements,
  studentMap,
  onNewExercise,
  onReview,
  onNavigate,
}: {
  profile: Profile;
  students: Profile[];
  exercises: Exercise[];
  pendingSubmissions: Submission[];
  myClasses: ClassInfo[];
  announcements: Announcement[];
  studentMap: StudentsMap;
  onNewExercise: () => void;
  onReview: (item: Submission) => void;
  onNavigate: (id: string) => void;
}) {
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice';
  const courseCount = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementCount = students.filter((s) => s.track === 'renforcement').length;

  return (
    <>
      <PageHeader
        title={`Espace de ${profile.full_name}`}
        subtitle={
          myClasses.length > 0
            ? `Classes attribuées : ${myClasses.map((c) => c.name).join(' · ')}`
            : 'Aucune classe attribuée pour le moment'
        }
        action={
          <button className="btn btn-primary" type="button" onClick={onNewExercise}>
            <Plus size={15} /> Nouvel exercice
          </button>
        }
      />

      <KpiStrip
        items={[
          { label: 'Élèves en cours', value: courseCount, note: `${myClasses.length} classe${myClasses.length > 1 ? 's' : ''}` },
          { label: 'Élèves en renforcement', value: reinforcementCount, note: 'Suivi renforcement' },
          { label: 'Exercices publiés', value: exercises.length, note: 'Actifs' },
          { label: 'Rendus à traiter', value: pendingSubmissions.length, note: pendingSubmissions.length === 0 ? 'À jour' : 'En attente' },
        ]}
      />

      <div className="workspace-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Rendus en attente de correction</h2>
            {pendingSubmissions.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('submissions')}>
                Tout voir
              </button>
            )}
          </div>
          {pendingSubmissions.length === 0 ? (
            <EmptyState
              icon={<IconFileCheck size={24} />}
              title="Aucun rendu en attente"
              hint="Les nouveaux devoirs déposés par vos élèves apparaîtront ici."
            />
          ) : (
            pendingSubmissions.slice(0, 5).map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{studentMap[item.student_id]?.full_name ?? 'Élève'}</strong>
                  <MetaLine items={[titleOf(item.exercise_id), formatDateTime(item.created_at)]} />
                </div>
                <button className="btn btn-small btn-primary" type="button" onClick={() => onReview(item)}>
                  Traiter
                </button>
              </div>
            ))
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Annonces récentes</h2>
            <button className="link" type="button" onClick={() => onNavigate('announcements')}>
              Gérer
            </button>
          </div>
          {announcements.length === 0 ? (
            <EmptyState icon={<IconBell size={24} />} title="Aucune annonce" />
          ) : (
            announcements.map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.body.slice(0, 100)}{item.body.length > 100 ? '…' : ''}</small>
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

/* =============== Écrans de gestion =============== */

function StudentsScreen({
  students,
  myClasses,
  classNameOf,
}: {
  students: Profile[];
  myClasses: ClassInfo[];
  classNameOf: (id: string | null) => string;
}) {
  const [queryText, setQueryText] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [trackFilter, setTrackFilter] = useState<'all' | 'ecole' | 'renforcement'>('all');

  const courseTotal = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementTotal = students.filter((s) => s.track === 'renforcement').length;

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return students.filter((item) => {
      if (classFilter !== 'all' && item.class_id !== classFilter) return false;
      const itemTrack = item.track === 'renforcement' ? 'renforcement' : 'ecole';
      if (trackFilter !== 'all' && itemTrack !== trackFilter) return false;
      const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
      if (q && !item.full_name.toLowerCase().includes(q) && !idCode.includes(q)) return false;
      return true;
    });
  }, [students, queryText, classFilter, trackFilter]);

  return (
    <>
      <PageHeader
        title="Élèves"
        subtitle={`${courseTotal} en cours · ${reinforcementTotal} en renforcement`}
      />
      {students.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder="Rechercher un nom ou identifiant…"
            label="Rechercher un élève"
          />
          <FilterTabs
            label="Filtrer par voie"
            value={trackFilter}
            onChange={setTrackFilter}
            options={[
              { id: 'all', label: 'Tous', count: students.length },
              { id: 'ecole', label: 'En cours', count: courseTotal },
              { id: 'renforcement', label: 'En renforcement', count: reinforcementTotal },
            ]}
          />
          {myClasses.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par classe"
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="all">Toutes les classes ({students.length})</option>
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({students.filter((s) => s.class_id === c.id).length})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon={<IconUsers size={24} />} title="Aucun élève" />
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th>Élève</th><th>Identifiant</th><th>Classe</th><th>Voie</th></tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="member-cell">
                      <UserAvatar profile={item} size={28} radius={6} />
                      <strong>{item.full_name}</strong>
                    </div>
                  </td>
                  <td><span className="mono-id">{item.identifiant ?? identifierOf(item.email)}</span></td>
                  <td>{classNameOf(item.class_id)}</td>
                  <td>
                    {item.track === 'renforcement' ? (
                      <Badge tone="amber">En renforcement</Badge>
                    ) : (
                      <Badge tone="blue">En cours</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function ExercisesScreen({
  exercises,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  exercises: Exercise[];
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null);
  return (
    <>
      <PageHeader
        title="Exercices"
        subtitle="Travaux et devoirs publiés pour vos classes"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Nouvel exercice</button>}
      />
      {exercises.length === 0 ? (
        <EmptyState icon={<IconNotebook size={24} />} title="Aucun exercice" />
      ) : (
        <div className="cards">
          {exercises.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[classNameOf(item.class_id), `Pour le ${formatDate(item.due_at)}`]} />
              </div>
              <h3>{item.title}</h3>
              <p>{item.instruction}</p>
              <div className="card-actions">
                {item.attachment_url ? (
                  <button className="link" type="button" onClick={() => onOpenFile(item.attachment_url!)}>
                    Document joint <ExternalLink size={13} />
                  </button>
                ) : <span />}
                <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>Supprimer</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer l’exercice"
        message="Suppression définitive de l’exercice et de son fichier."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function SubmissionsScreen({
  submissions,
  studentMap,
  exercises,
  onReview,
  onOpenFile,
}: {
  submissions: Submission[];
  studentMap: StudentsMap;
  exercises: Exercise[];
  onReview: (item: Submission) => void;
  onOpenFile: (path: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'submitted' | 'graded'>('all');
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice';

  const filtered = submissions.filter((item) => filter === 'all' || item.status === filter);

  return (
    <>
      <PageHeader title="Rendus" subtitle="Corrections et commentaires des travaux d’élèves" />
      {submissions.length > 0 && (
        <div className="toolbar">
          <FilterTabs
            label="Filtrer par statut"
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: 'Tous', count: submissions.length },
              { id: 'submitted', label: 'À traiter', count: submissions.filter((s) => s.status === 'submitted').length },
              { id: 'graded', label: 'Traités', count: submissions.filter((s) => s.status === 'graded').length },
            ]}
          />
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={<IconFileCheck size={24} />} title="Aucun rendu" />
      ) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th>Élève</th><th>Exercice</th><th>Envoyé le</th><th>Statut</th><th className="table-actions-col">Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td><strong>{studentMap[item.student_id]?.full_name ?? 'Élève'}</strong></td>
                  <td>{titleOf(item.exercise_id)}</td>
                  <td>{formatDateTime(item.created_at)}</td>
                  <td>{item.status === 'graded' ? <Badge tone="green">Traité</Badge> : <Badge tone="amber">À traiter</Badge>}</td>
                  <td className="table-actions">
                    {item.attachment_url && (
                      <button className="btn btn-small" type="button" onClick={() => onOpenFile(item.attachment_url!)}>Fichier</button>
                    )}
                    <button className="btn btn-small btn-primary" type="button" onClick={() => onReview(item)}>
                      {item.status === 'graded' ? 'Modifier' : 'Traiter'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function VideosScreen({
  videos,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  videos: VideoItem[];
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<VideoItem | null>(null);
  return (
    <>
      <PageHeader
        title="Vidéos"
        subtitle="Séances vidéo et supports multimédias"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Ajouter une vidéo</button>}
      />
      {videos.length === 0 ? (
        <EmptyState icon={<IconPlayScreen size={24} />} title="Aucune vidéo" />
      ) : (
        <div className="cards">
          {videos.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[classNameOf(item.class_id), formatDate(item.created_at)]} />
              </div>
              <h3>{item.title}</h3>
              {item.description && <p>{item.description}</p>}
              <div className="card-actions">
                <button className="btn btn-small" type="button" onClick={() => onOpenFile(item.url)}>Ouvrir</button>
                <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>Supprimer</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer la vidéo"
        message="Suppression définitive de la vidéo et de son fichier."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function AnnouncementsScreen({
  announcements,
  onNew,
  onDelete,
}: {
  announcements: Announcement[];
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  return (
    <>
      <PageHeader
        title="Annonces"
        subtitle="Communications destinées aux élèves et aux familles"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Nouvelle annonce</button>}
      />
      {announcements.length === 0 ? (
        <EmptyState icon={<IconBell size={24} />} title="Aucune annonce" />
      ) : (
        <div className="cards">
          {announcements.map((item) => (
            <article className="card" key={item.id}>
              <MetaLine items={[formatDate(item.created_at)]} />
              <h3>{item.title}</h3>
              <p>{item.body}</p>
              <div className="card-actions">
                <span />
                <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>Supprimer</button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer l’annonce"
        message="Suppression définitive de l’annonce."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function ExerciseForm({ classes, teacherId, onClose, onCreated }: { classes: ClassInfo[]; teacherId: string; onClose: () => void; onCreated: (item: Exercise) => void }) {
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [dueAt, setDueAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!dueAt || !classId) {
      setError(!dueAt ? 'Choisissez une échéance.' : 'Choisissez une classe.');
      return;
    }
    setBusy(true);
    setError(null);
    let attachmentPath: string | null = linkUrl.trim() || null;
    if (file) {
      const uploaded = await uploadSchoolFile(file, 'exercises', teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'Le fichier n’a pas pu être envoyé.');
        return;
      }
      attachmentPath = uploaded.path;
    }
    const isoDue = new Date(dueAt).toISOString();
    try {
      const docRef = await addDoc(collection(db, 'exercises'), {
        class_id: classId,
        teacher_id: teacherId,
        title: title.trim(),
        instruction: instruction.trim(),
        due_at: isoDue,
        attachment_url: attachmentPath,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        class_id: classId,
        teacher_id: teacherId,
        title: title.trim(),
        instruction: instruction.trim(),
        due_at: isoDue,
        attachment_url: attachmentPath,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file && attachmentPath) await removeSchoolFile(attachmentPath);
      setError('L’exercice n’a pas pu être publié. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nouvel exercice" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Devoir de physique n°2" /></Field>
        <Field label="Consigne"><textarea required rows={4} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Instructions détaillées…" /></Field>
        <div className="form-grid">
          <Field label="Classe">
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Échéance"><input required type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></Field>
        </div>
        <Field label="Fichier" hint="facultatif">
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien document" hint="facultatif">
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function VideoForm({ classes, teacherId, onClose, onCreated }: { classes: ClassInfo[]; teacherId: string; onClose: () => void; onCreated: (item: VideoItem) => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [classId, setClassId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!file && !videoUrl.trim()) {
      setError('Ajoutez une vidéo MP4 ou un lien vidéo.');
      return;
    }
    setBusy(true);
    setError(null);
    let urlValue = videoUrl.trim();
    if (file) {
      const uploaded = await uploadSchoolFile(file, 'videos', teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'La vidéo n’a pas pu être envoyée.');
        return;
      }
      urlValue = uploaded.path;
    }
    try {
      const docRef = await addDoc(collection(db, 'videos'), {
        teacher_id: teacherId,
        class_id: classId || null,
        title: title.trim(),
        description: description.trim() || null,
        url: urlValue,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        teacher_id: teacherId,
        class_id: classId || null,
        title: title.trim(),
        description: description.trim() || null,
        url: urlValue,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file) await removeSchoolFile(urlValue);
      setError('La vidéo n’a pas pu être publiée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Ajouter une vidéo" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Titre de la séance…" /></Field>
        <Field label="Description" hint="facultatif"><textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Notions abordées…" /></Field>
        <Field label="Fichier MP4">
          <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien vidéo (https://…)">
          <input value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        <Field label="Classe destinataire">
          <select value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">Toutes les classes</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function AnnouncementForm({ teacherId, onClose, onCreated }: { teacherId: string; onClose: () => void; onCreated: (item: Announcement) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    try {
      const docRef = await addDoc(collection(db, 'announcements'), {
        author_id: teacherId,
        title: title.trim(),
        body: body.trim(),
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        author_id: teacherId,
        title: title.trim(),
        body: body.trim(),
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      setError('L’annonce n’a pas pu être publiée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nouvelle annonce" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Objet de l’annonce…" /></Field>
        <Field label="Message"><textarea required rows={5} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Contenu…" /></Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReviewForm({ submission, studentName, exerciseTitle, onClose, onSave, onOpenFile }: {
  submission: Submission;
  studentName: string;
  exerciseTitle: string;
  onClose: () => void;
  onSave: (feedback: string) => Promise<string | null>;
  onOpenFile: (path: string) => void;
}) {
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    const message = await onSave(feedback);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <Modal title="Correction du rendu" onClose={onClose}>
      <p className="modal-sub">{studentName} · {exerciseTitle}</p>
      {submission.note && <div className="note-box">« {submission.note} »</div>}
      {submission.attachment_url && (
        <div style={{ marginBottom: 14 }}>
          <button className="link" type="button" onClick={() => onOpenFile(submission.attachment_url!)}>
            Ouvrir la copie jointe <ExternalLink size={13} />
          </button>
        </div>
      )}
      <form onSubmit={submit}>
        <Field label="Commentaire de correction">
          <textarea rows={4} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Appréciation et conseils pour l’élève…" />
        </Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Marquer comme traité'}</button>
        </div>
      </form>
    </Modal>
  );
}
