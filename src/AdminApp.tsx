import '@/index.css';
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ArrowLeftRight, BookOpen, Check, ChevronLeft, ChevronRight, Copy, Download, Eye, EyeOff, FileText, Lock, MoreHorizontal, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import AppShell, { type NavEntry } from '@/AppShell';

const SettingsScreen = lazy(() => import('@/SettingsScreen'));
const Messenger = lazy(() => import('@/Messenger'));
const Mailbox = lazy(() => import('@/Mailbox'));
const AdminAiAgent = lazy(() => import('@/components/AdminAiAgent'));
import { ClassRosterA4Modal, type RosterTrackFilter } from '@/components/ClassRosterA4Modal';
import UserAvatar from '@/components/UserAvatar';
import { GalleryImage } from '@/components/GalleryImage';
import { Badge, ConfirmDialog, EmptyState, Field, FilterTabs, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';
import { db, FIRESTORE_EPOCH, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import {
  createSchoolAccountInDb,
  DEFAULT_STUDENT_PASSWORD,
  generateUniquePassword,
  getStudentPassword,
  isIdentifierTaken,
  setAccountPassword,
  verifyAdminPassword,
} from '@/lib/auth';
import { downloadClassRosterPdf } from '@/lib/classPdf';
import { isMediaOrHttpUrl, isSafeHttpUrl, removeSchoolFile, uploadSchoolFile } from '@/lib/storage';
import {
  createClassInDb,
  createSubjectInDb,
  deleteClassFromDb,
  deleteSchoolAccount,
  deleteSubjectInDb,
  deleteWithTrash,
  fetchAllClassSubjects,
  fetchContactChannels,
  fetchContactRequests,
  fetchGalleryAdmin,
  fetchProfilesOfStudents,
  fetchSubjects,
  fetchTrash,
  fetchTeacherAssignmentDetails,
  purgeObsoleteAccounts,
  purgeTrashEntry,
  restoreFromTrash,
  saveClassSubjects,
  subscribeClasses,
  type ContactChannel,
  type ContactRequest,
  type GalleryItem,
  type TeacherAssignment,
  type TrashEntry,
} from '@/lib/school';
import { formatDate, formatDateTime, identifierOf, type Announcement, type ClassInfo, type ClassSubjectsMap, type Profile, type StudentRequest, type Subject } from '@/types';
import {
  IconAccountId,
  IconBookStack,
  IconChat,
  IconContactBook,
  IconGauge,
  IconGallery,
  IconInbox,
  IconMail,
  IconMegaphone,
  IconOpenBook,
  IconTrashRestore,
  IconUsers,
} from '@/icons';

export type Track = 'ecole' | 'renforcement';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue générale', icon: <IconGauge /> },
  { id: 'ai_agent', label: 'Assistant IA', icon: <Sparkles size={18} />, hiddenInMenu: true },
  { id: 'messenger', label: 'Messagerie', icon: <IconChat /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'students', label: 'Élève', icon: <IconUsers /> },
  { id: 'teachers', label: 'Professeur', icon: <IconAccountId /> },
  { id: 'classes', label: 'Classes', icon: <IconOpenBook /> },
  { id: 'subjects', label: 'Matières', icon: <IconBookStack /> },
  { id: 'requests', label: 'Demandes', icon: <IconInbox /> },
  { id: 'announcements', label: 'Annonces', icon: <IconMegaphone />, hiddenInMenu: true },
  { id: 'gallery', label: 'Galerie', icon: <IconGallery /> },
  { id: 'contact', label: 'Contact', icon: <IconContactBook /> },
  { id: 'trash', label: 'Corbeille', icon: <IconTrashRestore /> },
];

function nextAccountSequence(profiles: Profile[], prefix: 'ETU' | 'ENS'): number {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSeq = profiles.length;
  for (const item of profiles) {
    const raw = (item.identifiant ?? identifierOf(item.email)).trim().toUpperCase();
    const match = pattern.exec(raw);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > maxSeq) {
        maxSeq = value;
      }
    }
  }
  return maxSeq + 1;
}

async function provisionSchoolAccount(params: {
  role: 'student' | 'teacher';
  fullName: string;
  password?: string;
  classId: string | null;
  track: Track | null;
  subject?: string | null;
  startSeq: number;
}): Promise<{ identifiant: string; password: string }> {
  const prefix = params.role === 'student' ? 'ETU' : 'ENS';
  const password = params.role === 'student'
    ? DEFAULT_STUDENT_PASSWORD
    : (params.password?.trim() ? params.password.trim() : generateUniquePassword());
  let seq = params.startSeq;
  let identifiant = `${prefix}-${String(seq).padStart(4, '0')}`;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (!(await isIdentifierTaken(identifiant))) break;
    seq += 1;
    identifiant = `${prefix}-${String(seq).padStart(4, '0')}`;
  }
  await createSchoolAccountInDb({
    identifiant,
    password,
    role: params.role,
    fullName: params.fullName,
    classId: params.role === 'student' ? params.classId : null,
    track: params.role === 'student' ? params.track : null,
    subject: params.role === 'teacher' ? (params.subject?.trim() || null) : null,
  });
  return { identifiant, password };
}

type CreatedAccount = {
  identifiant: string;
  password: string;
  fullName: string;
  defaultRole?: 'student' | 'teacher';
  defaultClassId?: string;
  defaultTrack?: Track;
} | null;
type AssignState = { teacher: Profile } | null;
type SubjectState = { teacher: Profile } | null;
type RenameState = { profile: Profile } | null;
type PasswordResetState = { profile: Profile } | null;
type PlacementState = { profile: Profile } | null;

function levelLabelOf(level: number, className = ''): string {
  const normalized = className
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/^(6\b|6e|6eme|sixieme|5\b|5e|5eme|cinquieme|4\b|4e|4eme|quatrieme|3\b|3e|3eme|troisieme)/.test(normalized) || (level >= 3 && level <= 6)) {
    return 'Collège';
  }
  if (/^(2nd|2nde|seconde)/.test(normalized) || level === 2) return 'Seconde';
  if (/^(1re|1ere|premiere)/.test(normalized) || level === 1) return 'Première';
  if (/terminale|\btle\b|\bterm\b/.test(normalized)) return 'Terminale';
  return normalized ? 'Classe' : 'Terminale';
}

export default function AdminApp({ profile }: { profile: Profile }) {
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const [aiFocusTick, setAiFocusTick] = useState(0);
  const [focusedClassId, setFocusedClassId] = useState<string | null>(null);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    if (id === 'classes') setFocusedClassId(null);
    setNavTick((n) => n + 1);
  };
  const openAiAgent = (): void => {
    setAiFocusTick((n) => n + 1);
    handleNavigate('ai_agent');
  };
  const [students, setStudents] = useState<Profile[]>([]);
  const [teachers, setTeachers] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classSubjectsMap, setClassSubjectsMap] = useState<ClassSubjectsMap>({});
  const [teacherAssignmentsMap, setTeacherAssignmentsMap] = useState<Record<string, TeacherAssignment[]>>({});
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [requests, setRequests] = useState<StudentRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [created, setCreated] = useState<CreatedAccount>(null);
  const [assigning, setAssigning] = useState<AssignState>(null);
  const [editingSubject, setEditingSubject] = useState<SubjectState>(null);
  const [renaming, setRenaming] = useState<RenameState>(null);
  const [resettingPassword, setResettingPassword] = useState<PasswordResetState>(null);
  const [editingPlacement, setEditingPlacement] = useState<PlacementState>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const loadAll = async (): Promise<void> => {
    try {
      await purgeObsoleteAccounts();

      const [sts, tcsSnap, clsSnap, subList, classSubMap, annSnap, reqsSnap] = await Promise.all([
        fetchProfilesOfStudents(null),
        getDocs(query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(200))),
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchSubjects(),
        fetchAllClassSubjects(),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'student_requests'), where('status', '==', 'pending'), limit(100))),
      ]);

      setStudents(sts);
      setSubjects(subList);
      setClassSubjectsMap(classSubMap);
      const teacherList = tcsSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            full_name: String(data.full_name ?? ''),
            email: String(data.email ?? ''),
            identifiant: typeof data.identifiant === 'string' ? data.identifiant : undefined,
            role: 'teacher' as const,
            class_id: (data.class_id as string | null) ?? null,
            track: (data.track as Profile['track']) ?? null,
            can_add_reinforcement: data.can_add_reinforcement === true,
            avatar: typeof data.avatar === 'string' ? data.avatar : null,
            subject: typeof data.subject === 'string' ? data.subject : null,
          };
        })
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
      setTeachers(teacherList);
      const assignPairs = await Promise.all(
        teacherList.map(async (t) => [t.id, await fetchTeacherAssignmentDetails(t.id)] as const),
      );
      setTeacherAssignmentsMap(Object.fromEntries(assignPairs));

      setClasses(
        clsSnap.docs
          .map((d) => ({
            id: d.id,
            name: String(d.data().name ?? ''),
            level: Number(d.data().level ?? 0),
          }))
          .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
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

      setRequests(
        reqsSnap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              proposed_by: String(data.proposed_by ?? ''),
              full_name: String(data.full_name ?? ''),
              class_id: String(data.class_id ?? ''),
              track: (data.track === 'renforcement' ? 'renforcement' : 'ecole') as Track,
              status: 'pending' as const,
              created_at: timestampToIso(data.created_at),
            };
          })
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'admin_workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    return subscribeClasses((nextClasses) => {
      setClasses(nextClasses);
    });
  }, []);

  if (loading) return <div className="boot">Chargement…</div>;

  const classNameOf = (id: string | null): string => classes.find((item) => item.id === id)?.name ?? '—';

  const handleSubjectAdded = (subject: Subject): void => {
    setSubjects((current) => {
      if (current.some((s) => s.id === subject.id)) return current;
      return [...current, subject].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    });
  };

  const handleClassSubjectsUpdated = (classId: string, nextSubjects: string[]): void => {
    setClassSubjectsMap((cur) => ({ ...cur, [classId]: nextSubjects }));
  };

  const screens: Record<string, ReactNode> = {
    overview: (
      <AdminOverview
        classesCount={classes.length}
        studentsCount={students.length}
        teachersCount={teachers.length}
        subjectsCount={subjects.length}
      />
    ),
    ai_agent: (
      <AdminAiAgent
        adminProfile={profile}
        classes={classes}
        subjects={subjects}
        classSubjectsMap={classSubjectsMap}
        students={students}
        teachers={teachers}
        announcements={announcements}
        autoFocusTrigger={aiFocusTick}
        onDataChanged={() => void loadAll()}
      />
    ),
    messenger: <Messenger profile={profile} resetSignal={navTick} onConversationChange={setSubPage} />,
    mailbox: (
      <Mailbox
        profile={profile}
        classes={classes}
        recipients={students.map((st) => ({
          id: st.id,
          full_name: st.full_name,
          role: 'student',
          detail: st.class_id ? classNameOf(st.class_id) : 'Élève',
          class_id: st.class_id ?? null,
          class_name: st.class_id ? classNameOf(st.class_id) : 'Sans classe',
          identifiant: st.identifiant ?? identifierOf(st.email),
          avatar: st.avatar ?? null,
        }))}
        subtitle="Échanges texte uniquement avec les élèves"
        emptyRecipientsText="Aucun élève inscrit pour le moment."
        resetSignal={navTick}
        onDetailChange={setSubPage}
      />
    ),
    students: (
      <StudentsScreen
        students={students}
        classes={classes}
        classNameOf={classNameOf}
        onNew={() => setCreated({ identifiant: '', password: '', fullName: '', defaultRole: 'student' })}
        onEditPlacement={(student) => setEditingPlacement({ profile: student })}
        onRename={(target) => setRenaming({ profile: target })}
        onChangePassword={(target) => setResettingPassword({ profile: target })}
        onUpdated={() => void loadAll()}
      />
    ),
    teachers: (
      <TeachersScreen
        teachers={teachers}
        teacherAssignmentsMap={teacherAssignmentsMap}
        classNameOf={classNameOf}
        onNew={() => setCreated({ identifiant: '', password: '', fullName: '', defaultRole: 'teacher' })}
        onAssign={(teacher) => setAssigning({ teacher })}
        onEditSubject={(teacher) => setEditingSubject({ teacher })}
        onRename={(target) => setRenaming({ profile: target })}
        onChangePassword={(target) => setResettingPassword({ profile: target })}
        onUpdated={() => void loadAll()}
      />
    ),
    classes: (
      <ClassesScreen
        classes={classes}
        students={students}
        teachers={teachers}
        subjects={subjects}
        classSubjectsMap={classSubjectsMap}
        selectedClassId={focusedClassId}
        onSelectClass={setFocusedClassId}
        onClassLabelChange={setSubPage}
        onOpenSubjectsStudio={() => handleNavigate('subjects')}
        onClassSubjectsSaved={handleClassSubjectsUpdated}
        onAssignTeacher={(teacher) => setAssigning({ teacher })}
        onNewStudentInClass={(classId, track) =>
          setCreated({
            identifiant: '',
            password: '',
            fullName: '',
            defaultClassId: classId,
            defaultTrack: track,
          })
        }
        onEditPlacement={(student) => setEditingPlacement({ profile: student })}
        onRename={(target) => setRenaming({ profile: target })}
        onChangePassword={(target) => setResettingPassword({ profile: target })}
        onDeleted={() => void loadAll()}
        onClassesChanged={() => void loadAll()}
      />
    ),
    subjects: (
      <SubjectsStudioScreen
        subjects={subjects}
        classes={classes}
        classSubjectsMap={classSubjectsMap}
        onSubjectAdded={handleSubjectAdded}
        onUpdated={() => void loadAll()}
      />
    ),
    requests: (
      <RequestsScreen
        requests={requests}
        nextStudentSeq={nextAccountSequence(students, 'ETU')}
        classNameOf={classNameOf}
        onApproved={(identifiant, password, fullName) => {
          setCopiedCreds(false);
          setCreated({ identifiant, password, fullName });
          void loadAll();
        }}
        onReload={() => void loadAll()}
      />
    ),
    announcements: (
      <AdminAnnouncements
        announcements={announcements}
        authorId={profile.id}
        onCreated={(item) => setAnnouncements((current) => [item, ...current])}
        onDelete={async (id) => {
          const target = announcements.find((item) => item.id === id);
          if (!target || target.author_id !== profile.id) return;
          const message = await deleteWithTrash('announcements', id);
          if (message) return;
          setAnnouncements((current) => current.filter((item) => item.id !== id));
        }}
      />
    ),
    gallery: <GalleryAdmin canDelete={profile.role === 'admin'} ownerId={profile.id} />,
    contact: <ContactAdmin />,
    trash: <TrashAdmin />,
  };

  const floatingAiBar = (
    <div className="overview-ai-bar" role="region" aria-label="Accès rapide Assistant IA">
      <span className="overview-ai-icon" aria-hidden="true">
        <Sparkles size={17} />
      </span>
      <input
        type="text"
        readOnly
        className="overview-ai-input"
        placeholder="Demander à l’assistant IA…"
        aria-label="Ouvrir l’assistant IA"
        onClick={openAiAgent}
        onFocus={(e) => {
          e.currentTarget.blur();
          openAiAgent();
        }}
      />
    </div>
  );

  if (active === 'settings') {
    return (
      <AppShell
        profile={profile}
        nav={nav}
        active={active}
        subPage={subPage}
        onNavigate={handleNavigate}
      >
        <div key="settings" className="view-stage">
          <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
            <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
          </Suspense>
        </div>
      </AppShell>
    );
  }

  const isFullBleed = active === 'messenger' || active === 'ai_agent';
  const showFloatingAiBar = active === 'overview';

  return (
    <AppShell
      profile={profile}
      nav={nav}
      active={active}
      subPage={subPage}
      onNavigate={handleNavigate}
      fullBleed={isFullBleed}
      floatingBar={showFloatingAiBar ? floatingAiBar : null}
    >
      <div key={active} className={isFullBleed ? 'view-stage is-full' : 'view-stage'}>
        <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
          {screens[active] ?? screens.overview}
        </Suspense>
      </div>
      {renaming && (
        <RenameModal
          profile={renaming.profile}
          onClose={() => setRenaming(null)}
          onSaved={() => {
            setRenaming(null);
            void loadAll();
          }}
        />
      )}
      {resettingPassword && (
        <ChangeAccountPasswordModal
          profile={resettingPassword.profile}
          onClose={() => setResettingPassword(null)}
        />
      )}
      {editingPlacement && (
        <EditStudentPlacementModal
          profile={editingPlacement.profile}
          classes={classes}
          students={students}
          onClose={() => setEditingPlacement(null)}
          onSaved={() => {
            setEditingPlacement(null);
            void loadAll();
          }}
        />
      )}
      <AccountForm
        classes={classes}
        students={students}
        subjects={subjects}
        onSubjectAdded={handleSubjectAdded}
        nextStudentSeq={nextAccountSequence(students, 'ETU')}
        nextTeacherSeq={nextAccountSequence(teachers, 'ENS')}
        open={created !== null && !created.identifiant}
        defaultRole={created?.defaultRole}
        defaultClassId={created?.defaultClassId}
        defaultTrack={created?.defaultTrack}
        onClose={() => setCreated(null)}
        onCreated={(identifiant, password, fullName) => {
          setCopiedCreds(false);
          setCreated({ identifiant, password, fullName });
          void loadAll();
        }}
      />
      {assigning && (
        <AssignClassesModal
          classes={classes}
          students={students}
          teacher={assigning.teacher}
          onClose={() => setAssigning(null)}
          onSaved={() => {
            setAssigning(null);
            void loadAll();
          }}
        />
      )}
      {editingSubject && (
        <EditTeacherSubjectModal
          teacher={editingSubject.teacher}
          subjects={subjects}
          onSubjectAdded={handleSubjectAdded}
          onClose={() => setEditingSubject(null)}
          onSaved={() => {
            setEditingSubject(null);
            void loadAll();
          }}
        />
      )}
      {created?.identifiant && (
        <Modal title="Compte créé" onClose={() => setCreated(null)}>
          <p className="modal-sub">{created.fullName}</p>
          <div className="cred-box">
            <div><small>IDENTIFIANT</small><strong>{created.identifiant}</strong></div>
            <div><small>MOT DE PASSE</small><strong>{created.password}</strong></div>
          </div>
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`Identifiant : ${created.identifiant}\nMot de passe : ${created.password}`).catch(() => undefined);
                setCopiedCreds(true);
              }}
            >
              {copiedCreds ? <Check size={15} /> : <Copy size={15} />}
              {copiedCreds ? 'Copié' : 'Copier'}
            </button>
            <button className="btn btn-primary" type="button" onClick={() => setCreated(null)}>Terminé</button>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}

/* =============== Vue générale =============== */

function AdminOverview({
  classesCount,
  studentsCount,
  teachersCount,
  subjectsCount,
}: {
  classesCount: number;
  studentsCount: number;
  teachersCount: number;
  subjectsCount: number;
}) {
  return (
    <div className="overview-minimal-page">
      <PageHeader title="Vue générale" />

      <section className="overview-kpi-grid" aria-label="Indicateurs clés de l’établissement">
        <div className="overview-kpi-card">
          <span>Classes</span>
          <strong className="tabular-nums">{classesCount}</strong>
        </div>
        <div className="overview-kpi-card">
          <span>Élèves</span>
          <strong className="tabular-nums">{studentsCount}</strong>
        </div>
        <div className="overview-kpi-card">
          <span>Professeurs</span>
          <strong className="tabular-nums">{teachersCount}</strong>
        </div>
        <div className="overview-kpi-card">
          <span>Matières</span>
          <strong className="tabular-nums">{subjectsCount}</strong>
        </div>
      </section>
    </div>
  );
}

/* =============== Galerie =============== */

function GalleryAdmin({ canDelete = false, ownerId = 'admin' }: { canDelete?: boolean; ownerId?: string }) {
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [sourceMode, setSourceMode] = useState<'url' | 'file'>('url');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [position, setPosition] = useState('0');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toTrash, setToTrash] = useState<GalleryItem | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  useEffect(() => {
    if (!imageFile) {
      setFilePreview(null);
      return;
    }
    const objectUrl = URL.createObjectURL(imageFile);
    setFilePreview(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [imageFile]);

  const load = async (): Promise<void> => {
    const data = await fetchGalleryAdmin();
    setItems(data);
  };

  useEffect(() => {
    void load();
  }, []);

  const resetModal = (): void => {
    setCreating(false);
    setEditing(null);
    setImageFile(null);
    setError(null);
  };

  const openCreate = (): void => {
    setTitle('');
    setSourceMode('file');
    setImageUrl('');
    setImageFile(null);
    setPosition('0');
    setError(null);
    setCreating(true);
  };

  const openEdit = (item: GalleryItem): void => {
    setTitle(item.title);
    setSourceMode(item.image_url.startsWith('media:') ? 'file' : 'url');
    setImageUrl(item.image_url);
    setImageFile(null);
    setPosition(String(item.position));
    setError(null);
    setEditing(item);
  };

  const save = (): void => {
    setBusy(true);
    setError(null);
    void (async () => {
      const pos = Number(position);
      if (Number.isNaN(pos) || pos < 0) {
        setBusy(false);
        setError('La position doit être un nombre positif (0, 1, 2…).');
        return;
      }

      let finalImageRef = imageUrl.trim();
      let uploadedPath: string | null = null;

      if (sourceMode === 'file' && imageFile) {
        if (!imageFile.type.startsWith('image/')) {
          setBusy(false);
          setError('Sélectionnez un fichier image (PNG, JPG ou WebP).');
          return;
        }
        const uploaded = await uploadSchoolFile(imageFile, 'gallery', ownerId);
        if (uploaded.error || !uploaded.path) {
          setBusy(false);
          setError(uploaded.error ?? 'L’image interne n’a pas pu être enregistrée.');
          return;
        }
        uploadedPath = uploaded.path;
        finalImageRef = uploaded.path;
      } else if (sourceMode === 'url') {
        if (!isSafeHttpUrl(finalImageRef)) {
          setBusy(false);
          setError('L’adresse de l’image doit être une URL complète valide (https://…).');
          return;
        }
      } else if (!isMediaOrHttpUrl(finalImageRef)) {
        setBusy(false);
        setError('Importez une image depuis votre appareil ou saisissez un lien URL.');
        return;
      }

      try {
        if (editing) {
          await updateDoc(doc(db, 'gallery_items', editing.id), {
            title: title.trim(),
            image_url: finalImageRef,
            position: pos,
          });
        } else if (creating) {
          await addDoc(collection(db, 'gallery_items'), {
            title: title.trim(),
            image_url: finalImageRef,
            position: pos,
            active: true,
            created_at: serverTimestamp(),
          });
        }
        resetModal();
        await load();
      } catch {
        if (uploadedPath) await removeSchoolFile(uploadedPath);
        setError('L’enregistrement a échoué. Réessayez.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const toggleActive = (item: GalleryItem): void => {
    void (async () => {
      try {
        await updateDoc(doc(db, 'gallery_items', item.id), { active: !item.active });
        await load();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `gallery_items/${item.id}`);
      }
    })();
  };

  const remove = (item: GalleryItem): void => {
    if (!canDelete) return;
    void (async () => {
      const message = await deleteWithTrash('gallery_items', item.id);
      if (message) setError(message);
      await load();
    })();
  };

  return (
    <>
      <PageHeader
        title="Galerie"
        subtitle="Ajoutez des photos internes ou des liens externes (https://…)"
        action={<button className="btn btn-primary" type="button" onClick={openCreate}><Plus size={15} /> Ajouter</button>}
      />
      {items === null ? (
        <p className="muted">Chargement…</p>
      ) : items.length === 0 ? (
        <EmptyState icon={<IconGallery size={24} />} title="Galerie vide" />
      ) : (
        <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Images publiées</h2>
            <span>{items.length}</span>
          </div>
          <div className="teacher-raw-list">
            {items.map((item) => {
              const menuOpen = openMenuId === item.id;
              return (
                <div className="teacher-raw-row" key={item.id}>
                  <div className="member-cell" style={{ minWidth: 0, flex: 1 }}>
                    {isMediaOrHttpUrl(item.image_url) ? (
                      <GalleryImage className="gallery-thumb" src={item.image_url} alt={item.title || 'Aperçu'} />
                    ) : (
                      <span className="muted">—</span>
                    )}
                    <div className="teacher-raw-info">
                      <span className="teacher-raw-name">{item.title || 'Sans titre'}</span>
                      <MetaLine
                        items={[
                          item.image_url.startsWith('media:') ? 'Interne' : 'Lien URL',
                          `Pos. ${item.position}`,
                          item.active ? 'Visible' : 'Masquée',
                        ]}
                      />
                    </div>
                  </div>
                  <div className="teacher-menu-anchor">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Actions pour ${item.title || 'l’image'}`}
                      aria-expanded={menuOpen}
                      onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpen && (
                      <div className="action-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); openEdit(item); }}>
                          Modifier
                        </button>
                        <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); toggleActive(item); }}>
                          {item.active ? 'Masquer' : 'Afficher'}
                        </button>
                        {canDelete && (
                          <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setToTrash(item); }}>
                            Corbeille
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={toTrash !== null}
        title="Mettre en corbeille ?"
        message="L’image ira en corbeille et pourra être restaurée."
        confirmLabel="Mettre en corbeille"
        danger
        onConfirm={() => { const item = toTrash; setToTrash(null); if (item) remove(item); }}
        onClose={() => setToTrash(null)}
      />
      {(creating || editing) && (
        <Modal title={editing ? 'Modifier l’image' : 'Ajouter une image'} onClose={resetModal}>
          <Field label="Titre">
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Légende de l’image…" />
          </Field>
          <div style={{ marginBottom: 14 }}>
            <FilterTabs
              label="Source de l’image"
              value={sourceMode}
              onChange={(mode) => {
                setSourceMode(mode);
                setError(null);
              }}
              options={[
                { id: 'file', label: 'Image interne' },
                { id: 'url', label: 'Lien URL' },
              ]}
            />
          </div>
          {sourceMode === 'file' ? (
            <Field label="Importer une image" hint="PNG, JPG, WebP">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
              />
            </Field>
          ) : (
            <Field label="URL de l’image">
              <input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://…" />
            </Field>
          )}
          <Field label="Position">
            <input inputMode="numeric" value={position} onChange={(event) => setPosition(event.target.value)} placeholder="0" />
          </Field>
          {sourceMode === 'file' && filePreview ? (
            <figure className="gallery-preview-figure">
              <img src={filePreview} alt="Aperçu" />
            </figure>
          ) : sourceMode === 'file' && imageUrl.startsWith('media:') ? (
            <figure className="gallery-preview-figure">
              <GalleryImage src={imageUrl} alt="Aperçu" />
            </figure>
          ) : sourceMode === 'url' && isSafeHttpUrl(imageUrl) ? (
            <figure className="gallery-preview-figure">
              <img src={imageUrl.trim()} alt="Aperçu" referrerPolicy="no-referrer" />
            </figure>
          ) : null}
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={resetModal} disabled={busy}>Annuler</button>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </Modal>
      )}
    </>
  );
}

/* =============== Contact =============== */

const KINDS: { value: string; label: string }[] = [
  { value: 'telephone', label: 'Téléphone' },
  { value: 'email', label: 'Adresse e-mail' },
  { value: 'adresse', label: 'Adresse' },
  { value: 'horaires', label: 'Horaires' },
  { value: 'autre', label: 'Autre information' },
];

function ContactAdmin() {
  const [channels, setChannels] = useState<ContactChannel[] | null>(null);
  const [requestsList, setRequestsList] = useState<ContactRequest[] | null>(null);
  const [kind, setKind] = useState('telephone');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [position, setPosition] = useState('0');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactChannel | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [channelToTrash, setChannelToTrash] = useState<ContactChannel | null>(null);
  const [requestToDelete, setRequestToDelete] = useState<ContactRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const load = async (): Promise<void> => {
    const [ch, rq] = await Promise.all([fetchContactChannels(), fetchContactRequests()]);
    setChannels(ch);
    setRequestsList(rq);
  };

  useEffect(() => {
    void load();
  }, []);

  const openNewChannel = (): void => {
    setEditing(null);
    setKind('telephone');
    setLabel('');
    setValue('');
    setPosition('0');
    setError(null);
    setFormOpen(true);
  };

  const openEditChannel = (channel: ContactChannel): void => {
    setEditing(channel);
    setKind(channel.kind);
    setLabel(channel.label);
    setValue(channel.value);
    setPosition(String(channel.position));
    setError(null);
    setFormOpen(true);
  };

  const save = (): void => {
    setBusy(true);
    setError(null);
    void (async () => {
      if (label.trim() === '' || value.trim() === '') {
        setBusy(false);
        setError('Renseignez le libellé et la valeur du moyen de contact.');
        return;
      }
      const pos = Math.max(0, Number(position) || 0);
      try {
        if (editing) {
          await updateDoc(doc(db, 'contact_channels', editing.id), {
            kind,
            label: label.trim(),
            value: value.trim(),
            position: pos,
          });
        } else {
          await addDoc(collection(db, 'contact_channels'), {
            kind,
            label: label.trim(),
            value: value.trim(),
            position: pos,
            created_at: serverTimestamp(),
          });
        }
        setFormOpen(false);
        setEditing(null);
        setLabel('');
        setValue('');
        setPosition('0');
        await load();
      } catch {
        setError('L’enregistrement a échoué.');
      } finally {
        setBusy(false);
      }
    })();
  };

  const remove = (channel: ContactChannel): void => {
    void (async () => {
      const message = await deleteWithTrash('contact_channels', channel.id);
      if (message) setError(message);
      await load();
    })();
  };

  const removeRequest = (request: ContactRequest): void => {
    void (async () => {
      try {
        await deleteDoc(doc(db, 'contact_requests', request.id));
        await load();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `contact_requests/${request.id}`);
      }
    })();
  };

  return (
    <>
      <PageHeader
        title="Contact"
        action={
          <button className="btn btn-primary" type="button" onClick={openNewChannel}>
            <Plus size={15} /> Nouveau canal
          </button>
        }
      />

      <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
        <div className="table-header">
          <h2>Canaux publiés</h2>
          <span>{channels?.length ?? 0}</span>
        </div>
        {channels === null ? <p className="muted" style={{ padding: 20 }}>Chargement…</p> : channels.length === 0 ? (
          <EmptyState icon={<IconContactBook size={24} />} title="Aucun canal" />
        ) : (
          <div className="teacher-raw-list">
            {channels.map((channel) => {
              const menuOpen = openMenuId === `ch_${channel.id}`;
              return (
                <div className="teacher-raw-row" key={channel.id}>
                  <div className="teacher-raw-info">
                    <span className="teacher-raw-name">{channel.label}</span>
                    <MetaLine
                      items={[
                        KINDS.find((item) => item.value === channel.kind)?.label ?? 'Information',
                        channel.value,
                        `Pos. ${channel.position}`,
                      ]}
                    />
                  </div>
                  <div className="teacher-menu-anchor">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Actions pour ${channel.label}`}
                      aria-expanded={menuOpen}
                      onClick={() => setOpenMenuId((cur) => (cur === `ch_${channel.id}` ? null : `ch_${channel.id}`))}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpen && (
                      <div className="action-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); openEditChannel(channel); }}>
                          Modifier
                        </button>
                        <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setChannelToTrash(channel); }}>
                          Corbeille
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel" style={{ padding: 0 }}>
        <div className="table-header">
          <h2>Messages reçus</h2>
          <span>{requestsList?.length ?? 0}</span>
        </div>
        {requestsList === null ? <p className="muted" style={{ padding: 20 }}>Chargement…</p> : requestsList.length === 0 ? (
          <EmptyState icon={<IconInbox size={24} />} title="Aucun message" />
        ) : (
          <div className="teacher-raw-list">
            {requestsList.map((request) => (
              <div className="teacher-raw-row" key={request.id}>
                <div className="teacher-raw-info">
                  <span className="teacher-raw-name">{request.name}</span>
                  <MetaLine
                    items={[
                      request.email,
                      ...(request.phone ? [request.phone] : []),
                      formatDateTime(request.created_at),
                    ]}
                  />
                  <small style={{ color: 'var(--ink-soft)', display: 'block', marginTop: 4 }}>{request.message}</small>
                </div>
                <button
                  className="btn btn-danger btn-small"
                  type="button"
                  onClick={() => setRequestToDelete(request)}
                  aria-label={`Supprimer le message de ${request.name}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {formOpen && (
        <Modal title={editing ? 'Modifier le canal' : 'Ajouter un canal'} onClose={() => setFormOpen(false)}>
          <div className="form-grid">
            <Field label="Type">
              <select value={kind} onChange={(event) => setKind(event.target.value)}>
                {KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="Libellé">
              <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex. Secrétariat" />
            </Field>
            <Field label="Valeur">
              <input value={value} onChange={(event) => setValue(event.target.value)} placeholder="Ex. +221 33 000 00 00" />
            </Field>
            <Field label="Position">
              <input inputMode="numeric" value={position} onChange={(event) => setPosition(event.target.value)} placeholder="0" />
            </Field>
          </div>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={() => setFormOpen(false)} disabled={busy}>Annuler</button>
            <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>{busy ? '…' : editing ? 'Enregistrer' : 'Ajouter'}</button>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={channelToTrash !== null}
        title="Mettre en corbeille ?"
        message="Le moyen de contact ira en corbeille et pourra être restauré."
        confirmLabel="Mettre en corbeille"
        danger
        onConfirm={() => { const channel = channelToTrash; setChannelToTrash(null); if (channel) remove(channel); }}
        onClose={() => setChannelToTrash(null)}
      />
      <ConfirmDialog
        open={requestToDelete !== null}
        title="Supprimer ce message ?"
        message="Suppression définitive."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { const request = requestToDelete; setRequestToDelete(null); if (request) removeRequest(request); }}
        onClose={() => setRequestToDelete(null)}
      />
    </>
  );
}

/* =============== Corbeille =============== */

const TABLE_LABEL: Record<string, string> = {
  announcements: 'Annonce',
  gallery_items: 'Image de galerie',
  contact_channels: 'Moyen de contact',
};

function TrashAdmin() {
  const [rows, setRows] = useState<TrashEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<string | null>(null);
  const [toPurge, setToPurge] = useState<TrashEntry | null>(null);

  const load = async (): Promise<void> => {
    const data = await fetchTrash();
    setRows(data);
  };

  useEffect(() => {
    void load();
  }, []);

  const restore = (entry: TrashEntry): void => {
    setBusy(true);
    setError(null);
    void (async () => {
      const message = await restoreFromTrash(entry);
      setBusy(false);
      if (message) {
        setError(message);
        return;
      }
      setRestored(TABLE_LABEL[entry.table_name] ?? entry.table_name);
      await load();
    })();
  };

  const purge = (entry: TrashEntry): void => {
    setBusy(true);
    void (async () => {
      await purgeTrashEntry(entry);
      setBusy(false);
      await load();
    })();
  };

  const describe = (entry: TrashEntry): string => {
    const payload = entry.payload ?? {};
    if (typeof payload.name === 'string') return payload.name;
    if (typeof payload.title === 'string') return payload.title;
    if (typeof payload.label === 'string') return payload.label;
    return entry.row_id.slice(0, 8);
  };

  return (
    <>
      <PageHeader title="Corbeille" />
      {restored && <div className="form-success" role="status">« {restored} » a bien été restauré.</div>}
      {rows === null ? (
        <p className="muted">Chargement…</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={<IconTrashRestore size={24} />} title="Corbeille vide" />
      ) : (
        <div className="panel" style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Éléments supprimés</h2>
            <span>{rows.length}</span>
          </div>
          <div className="teacher-raw-list">
            {rows.map((entry) => (
              <div className="teacher-raw-row" key={entry.id}>
                <div className="teacher-raw-info">
                  <span className="teacher-raw-name">{describe(entry)}</span>
                  <MetaLine
                    items={[
                      TABLE_LABEL[entry.table_name] ?? entry.table_name,
                      formatDateTime(entry.deleted_at),
                    ]}
                  />
                </div>
                <div className="teacher-row-actions-group">
                  <button className="btn btn-primary btn-small" type="button" disabled={busy} onClick={() => restore(entry)}>
                    Restaurer
                  </button>
                  <button className="btn btn-danger btn-small" type="button" disabled={busy} onClick={() => setToPurge(entry)} aria-label="Purger">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      <ConfirmDialog
        open={toPurge !== null}
        title="Supprimer définitivement ?"
        message="Suppression définitive et irréversible."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { const entry = toPurge; setToPurge(null); if (entry) purge(entry); }}
        onClose={() => setToPurge(null)}
      />
    </>
  );
}

/* =============== Volet Élève =============== */

function StudentsScreen({
  students,
  classes,
  classNameOf,
  onNew,
  onEditPlacement,
  onRename,
  onChangePassword,
  onUpdated,
}: {
  students: Profile[];
  classes: ClassInfo[];
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onEditPlacement: (student: Profile) => void;
  onRename: (profile: Profile) => void;
  onChangePassword: (profile: Profile) => void;
  onUpdated: () => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [trackFilter, setTrackFilter] = useState<'all' | 'ecole' | 'renforcement'>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Profile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const courseStudentsCount = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementStudentsCount = students.filter((s) => s.track === 'renforcement').length;

  const q = queryText.trim().toLowerCase();
  const filteredStudents = useMemo(
    () =>
      students.filter((item) => {
        const itemTrack = item.track === 'renforcement' ? 'renforcement' : 'ecole';
        if (trackFilter === 'ecole' && itemTrack !== 'ecole') return false;
        if (trackFilter === 'renforcement' && itemTrack !== 'renforcement') return false;
        if (classFilter !== 'all' && item.class_id !== classFilter) return false;
        if (!q) return true;
        const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
        return item.full_name.toLowerCase().includes(q) || idCode.includes(q);
      }),
    [students, trackFilter, classFilter, q],
  );

  const confirmDelete = async (): Promise<void> => {
    if (!toDelete || deleteBusy) return;
    setDeleteBusy(true);
    await deleteSchoolAccount(toDelete.id);
    setDeleteBusy(false);
    setToDelete(null);
    onUpdated();
  };

  return (
    <>
      <PageHeader
        title="Élève"
        subtitle={`${students.length} élève${students.length > 1 ? 's' : ''} · ${courseStudentsCount} cours, ${reinforcementStudentsCount} avancé`}
        action={
          <button className="btn btn-primary" type="button" onClick={onNew}>
            <Plus size={15} /> Nouvel élève
          </button>
        }
      />

      <div className="toolbar">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Rechercher un élève ou identifiant…"
          label="Rechercher un élève"
        />
        <FilterTabs
          label="Filtrer par voie"
          value={trackFilter}
          onChange={setTrackFilter}
          options={[
            { id: 'all', label: 'Tous', count: students.length },
            { id: 'ecole', label: 'En cours', count: courseStudentsCount },
            { id: 'renforcement', label: 'Avancé', count: reinforcementStudentsCount },
          ]}
        />
        {classes.length > 0 && (
          <select
            className="filter-select"
            aria-label="Filtrer par classe"
            value={classFilter}
            onChange={(event) => setClassFilter(event.target.value)}
          >
            <option value="all">Toutes les classes</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.id}>{cls.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
        <div className="table-header">
          <h2>Liste des élèves</h2>
          <span>{filteredStudents.length}</span>
        </div>
        {filteredStudents.length === 0 ? (
          <EmptyState icon={<IconUsers size={24} />} title="Aucun élève" />
        ) : (
          <div className="teacher-raw-list">
            {filteredStudents.map((item) => {
              const menuOpen = openMenuId === item.id;
              return (
                <div className="teacher-raw-row" key={item.id}>
                  <div className="member-cell" style={{ minWidth: 0, flex: 1 }}>
                    <UserAvatar profile={item} size={32} radius={8} />
                    <div className="teacher-raw-info">
                      <span className="teacher-raw-name">{item.full_name}</span>
                      <MetaLine
                        items={[
                          item.identifiant ?? identifierOf(item.email),
                          classNameOf(item.class_id),
                          item.track === 'renforcement' ? 'Avancé' : 'Cours',
                        ]}
                      />
                    </div>
                  </div>
                  <div className="teacher-row-actions-group">
                    <div className="teacher-menu-anchor">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Actions pour ${item.full_name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menuOpen && (
                        <div className="action-menu" role="menu">
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onEditPlacement(item); }}>
                            Classe / Voie
                          </button>
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onRename(item); }}>
                            Renommer
                          </button>
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onChangePassword(item); }}>
                            Voir mot de passe
                          </button>
                          <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setToDelete(item); }}>
                            Supprimer
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cet élève ?"
        message={toDelete ? `Le compte de ${toDelete.full_name} (${toDelete.identifiant ?? identifierOf(toDelete.email)}) sera définitivement supprimé.` : ''}
        confirmLabel="Supprimer"
        danger
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

/* =============== Volet Professeur =============== */

function TeachersScreen({
  teachers,
  teacherAssignmentsMap,
  classNameOf,
  onNew,
  onAssign,
  onEditSubject,
  onRename,
  onChangePassword,
  onUpdated,
}: {
  teachers: Profile[];
  teacherAssignmentsMap: Record<string, TeacherAssignment[]>;
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onAssign: (teacher: Profile) => void;
  onEditSubject: (teacher: Profile) => void;
  onRename: (profile: Profile) => void;
  onChangePassword: (profile: Profile) => void;
  onUpdated: () => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Profile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const q = queryText.trim().toLowerCase();
  const filteredTeachers = useMemo(
    () =>
      teachers.filter((item) => {
        if (!q) return true;
        const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
        return (
          item.full_name.toLowerCase().includes(q)
          || idCode.includes(q)
          || (item.subject ?? '').toLowerCase().includes(q)
        );
      }),
    [teachers, q],
  );

  const confirmDelete = async (): Promise<void> => {
    if (!toDelete || deleteBusy) return;
    setDeleteBusy(true);
    await deleteSchoolAccount(toDelete.id);
    setDeleteBusy(false);
    setToDelete(null);
    onUpdated();
  };

  return (
    <>
      <PageHeader
        title="Professeur"
        subtitle={`${teachers.length} professeur${teachers.length > 1 ? 's' : ''}`}
        action={
          <button className="btn btn-primary" type="button" onClick={onNew}>
            <Plus size={15} /> Nouveau professeur
          </button>
        }
      />

      <div className="toolbar">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Rechercher un professeur, identifiant ou matière…"
          label="Rechercher un professeur"
        />
      </div>

      <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
        <div className="table-header">
          <h2>Liste des professeurs</h2>
          <span>{filteredTeachers.length}</span>
        </div>
        {filteredTeachers.length === 0 ? (
          <EmptyState icon={<IconAccountId size={24} />} title="Aucun professeur" />
        ) : (
          <div className="teacher-raw-list">
            {filteredTeachers.map((item) => {
              const menuOpen = openMenuId === item.id;
              const assigns = teacherAssignmentsMap[item.id] ?? [];
              const classNames = [...new Set(assigns.map((a) => classNameOf(a.class_id)))];
              return (
                <div className="teacher-raw-row" key={item.id}>
                  <div className="teacher-raw-info">
                    <span className="teacher-raw-name">{item.full_name}</span>
                    <MetaLine
                      items={[
                        item.identifiant ?? identifierOf(item.email),
                        item.subject || 'Matière non définie',
                        classNames.length > 0 ? classNames.join(', ') : 'Aucune classe',
                      ]}
                    />
                  </div>
                  <div className="teacher-row-actions-group">
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => onAssign(item)}
                    >
                      <ArrowLeftRight size={13} /> Classes
                    </button>
                    <div className="teacher-menu-anchor">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Actions pour ${item.full_name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menuOpen && (
                        <div className="action-menu" role="menu">
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onAssign(item); }}>
                            Affilier / Changer classes
                          </button>
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onEditSubject(item); }}>
                            {item.subject ? `Matière (${item.subject})` : 'Matière'}
                          </button>
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onRename(item); }}>
                            Renommer
                          </button>
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onChangePassword(item); }}>
                            Mot de passe
                          </button>
                          <button type="button" role="menuitem" className="danger" onClick={() => { setOpenMenuId(null); setToDelete(item); }}>
                            Supprimer
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer ce professeur ?"
        message={toDelete ? `Le compte de ${toDelete.full_name} (${toDelete.identifiant ?? identifierOf(toDelete.email)}) sera définitivement supprimé.` : ''}
        confirmLabel="Supprimer"
        danger
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

/* =============== Volet Classes =============== */

function ClassesScreen({
  classes,
  students,
  teachers,
  subjects,
  classSubjectsMap,
  selectedClassId,
  onSelectClass,
  onClassLabelChange,
  onOpenSubjectsStudio,
  onClassSubjectsSaved,
  onAssignTeacher,
  onNewStudentInClass,
  onEditPlacement,
  onRename,
  onChangePassword,
  onDeleted,
  onClassesChanged,
}: {
  classes: ClassInfo[];
  students: Profile[];
  teachers: Profile[];
  subjects: Subject[];
  classSubjectsMap: ClassSubjectsMap;
  selectedClassId: string | null;
  onSelectClass: (id: string | null) => void;
  onClassLabelChange?: (label: string | null) => void;
  onOpenSubjectsStudio: () => void;
  onClassSubjectsSaved: (classId: string, nextSubjects: string[]) => void;
  onAssignTeacher: (teacher: Profile) => void;
  onNewStudentInClass: (classId: string, track: Track) => void;
  onEditPlacement: (student: Profile) => void;
  onRename: (profile: Profile) => void;
  onChangePassword: (profile: Profile) => void;
  onDeleted: () => void;
  onClassesChanged: () => void;
}) {
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [openMenuClassId, setOpenMenuClassId] = useState<string | null>(null);
  const [a4Modal, setA4Modal] = useState<{ cls: ClassInfo; initialTrack: RosterTrackFilter } | null>(null);
  const [subjectsModalClass, setSubjectsModalClass] = useState<ClassInfo | null>(null);
  const [draftSubjects, setDraftSubjects] = useState<Set<string>>(new Set());
  const [subjSaveBusy, setSubjSaveBusy] = useState(false);
  const [subjSaveErr, setSubjSaveErr] = useState<string | null>(null);
  const [creatingClass, setCreatingClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [createClassPassword, setCreateClassPassword] = useState('');
  const [showCreateClassPassword, setShowCreateClassPassword] = useState(false);
  const [classError, setClassError] = useState<string | null>(null);
  const [classBusy, setClassBusy] = useState(false);
  const [rosterMenuId, setRosterMenuId] = useState<string | null>(null);
  const [deleteStep, setDeleteStep] = useState<{ cls: ClassInfo; stage: 'confirm' | 'password' } | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [deleteClassError, setDeleteClassError] = useState<string | null>(null);
  const [deleteClassSuccess, setDeleteClassSuccess] = useState<string | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Profile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [teacherMap, setTeacherMap] = useState<Record<string, string[]>>({});
  const menuListRef = useRef<HTMLDivElement | null>(null);
  const rosterWrapRef = useRef<HTMLDivElement | null>(null);

  const openSubjectsModalForClass = (cls: ClassInfo): void => {
    setOpenMenuClassId(null);
    setDraftSubjects(new Set(classSubjectsMap[cls.id] ?? []));
    setSubjSaveErr(null);
    setSubjectsModalClass(cls);
  };

  const handleSaveClassSubjectsModal = async (): Promise<void> => {
    if (!subjectsModalClass || subjSaveBusy) return;
    setSubjSaveBusy(true);
    setSubjSaveErr(null);
    try {
      const saved = await saveClassSubjects(subjectsModalClass.id, [...draftSubjects]);
      onClassSubjectsSaved(subjectsModalClass.id, saved);
      setSubjectsModalClass(null);
    } catch {
      setSubjSaveErr('Impossible d’enregistrer les matières.');
    } finally {
      setSubjSaveBusy(false);
    }
  };

  const activeClass = useMemo(
    () => (selectedClassId ? classes.find((c) => c.id === selectedClassId) ?? null : null),
    [classes, selectedClassId],
  );

  useEffect(() => {
    setSelectedTrack(null);
  }, [selectedClassId]);

  useEffect(() => {
    if (!activeClass) {
      onClassLabelChange?.(null);
    } else if (selectedTrack === 'ecole') {
      onClassLabelChange?.(`${activeClass.name} · Cours`);
    } else if (selectedTrack === 'renforcement') {
      onClassLabelChange?.(`${activeClass.name} · Avancé`);
    } else {
      onClassLabelChange?.(activeClass.name);
    }
  }, [activeClass, selectedTrack, onClassLabelChange]);

  useEffect(() => {
    if (!openMenuClassId && !rosterMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuListRef.current && !menuListRef.current.contains(event.target as Node)) {
        setOpenMenuClassId(null);
      }
      if (rosterWrapRef.current && !rosterWrapRef.current.contains(event.target as Node)) {
        setRosterMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpenMenuClassId(null);
        setRosterMenuId(null);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuClassId, rosterMenuId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const entries = await Promise.all(
        teachers.map(async (t) => [t.full_name, await fetchTeacherAssignmentDetails(t.id)] as const),
      );
      if (cancelled) return;
      const byClass: Record<string, Map<string, Set<'ecole' | 'renforcement'>>> = {};
      for (const [name, list] of entries) {
        for (const item of list) {
          byClass[item.class_id] ??= new Map();
          const tracks = byClass[item.class_id].get(name) ?? new Set<'ecole' | 'renforcement'>();
          tracks.add(item.track);
          byClass[item.class_id].set(name, tracks);
        }
      }
      const formatted: Record<string, string[]> = {};
      for (const [cid, map] of Object.entries(byClass)) {
        formatted[cid] = [...map.entries()].map(([name, tracks]) => {
          if (tracks.has('ecole') && tracks.has('renforcement')) return `${name} (Cours & Avancé)`;
          if (tracks.has('renforcement')) return `${name} (Avancé)`;
          return name;
        });
      }
      setTeacherMap(formatted);
    })();
    return () => {
      cancelled = true;
    };
  }, [teachers, classes]);

  const activeStudents = useMemo(
    () => (activeClass ? students.filter((s) => s.class_id === activeClass.id) : []),
    [activeClass, students],
  );
  const courseRoster = useMemo(
    () => activeStudents.filter((s) => s.track !== 'renforcement'),
    [activeStudents],
  );
  const advancedRoster = useMemo(
    () => activeStudents.filter((s) => s.track === 'renforcement'),
    [activeStudents],
  );
  const trackRoster = selectedTrack === 'renforcement' ? advancedRoster : courseRoster;
  const activeTrackLabel = selectedTrack === 'renforcement' ? 'Avancé' : 'Cours';

  const handleCreateClass = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const clean = newClassName.trim();
    if (!clean) {
      setClassError('Indiquez le nom de la classe.');
      return;
    }
    if (!createClassPassword) {
      setClassError('Saisissez votre mot de passe administrateur pour confirmer.');
      return;
    }
    setClassBusy(true);
    setClassError(null);
    setDeleteClassSuccess(null);
    try {
      const check = await verifyAdminPassword(createClassPassword);
      if (!check.ok) {
        setClassError(check.error ?? 'Code administrateur incorrect.');
        setClassBusy(false);
        return;
      }
      const created = await createClassInDb(clean);
      setCreatingClass(false);
      setCreateClassPassword('');
      setShowCreateClassPassword(false);
      onClassesChanged();
      onSelectClass(created.id);
    } catch (err) {
      setClassError(err instanceof Error ? err.message : 'La classe n’a pas pu être créée.');
    } finally {
      setClassBusy(false);
    }
  };

  const openClassDeleteStep = (cls: ClassInfo): void => {
    setOpenMenuClassId(null);
    setDeleteClassError(null);
    setDeleteClassSuccess(null);
    setAdminPassword('');
    setShowAdminPassword(false);
    setDeleteStep({ cls, stage: 'confirm' });
  };

  const closeClassDeleteStep = (): void => {
    if (deleteBusy) return;
    setDeleteStep(null);
    setAdminPassword('');
    setShowAdminPassword(false);
    setDeleteClassError(null);
  };

  const handleConfirmDeleteWithPassword = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!deleteStep || deleteStep.stage !== 'password' || deleteBusy) return;
    setDeleteClassError(null);
    setDeleteBusy(true);
    try {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) {
        setDeleteClassError(check.error ?? 'Mot de passe administrateur incorrect.');
        return;
      }
      const removedId = deleteStep.cls.id;
      const removedName = deleteStep.cls.name;
      await deleteClassFromDb(removedId);
      setDeleteStep(null);
      setAdminPassword('');
      setShowAdminPassword(false);
      if (selectedClassId === removedId) {
        setSelectedTrack(null);
        onSelectClass(null);
      }
      setDeleteClassSuccess(`La classe « ${removedName} » a été supprimée.`);
      onClassesChanged();
    } catch {
      setDeleteClassError('La classe n’a pas pu être supprimée. Réessayez.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleDeleteStudent = async (): Promise<void> => {
    if (!studentToDelete) return;
    setDeleteBusy(true);
    try {
      await deleteSchoolAccount(studentToDelete.id);
      setStudentToDelete(null);
      onDeleted();
    } finally {
      setDeleteBusy(false);
    }
  };

  const targetClassStudentCount = deleteStep
    ? students.filter((s) => s.class_id === deleteStep.cls.id).length
    : 0;

  return (
    <>
      {!activeClass ? (
        <>
          <PageHeader
            title="Classes"
            subtitle="Sélectionnez une classe pour gérer ses voies, ses matières et sa liste A4."
            action={
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  setClassError(null);
                  setDeleteClassSuccess(null);
                  setNewClassName('');
                  setCreateClassPassword('');
                  setShowCreateClassPassword(false);
                  setCreatingClass(true);
                }}
              >
                <Plus size={15} /> Nouvelle classe
              </button>
            }
          />

          {deleteClassSuccess && (
            <div className="form-success" role="status" style={{ maxWidth: 820, marginBottom: 14 }}>
              {deleteClassSuccess}
            </div>
          )}

          {classes.length === 0 ? (
            <EmptyState icon={<IconOpenBook size={24} />} title="Aucune classe" />
          ) : (
            <div
              ref={menuListRef}
              className="settings-menu-list classes-menu-list"
              role="navigation"
              aria-label="Liste des classes"
            >
              {classes.map((cls) => {
                const clsStudents = students.filter((s) => s.class_id === cls.id);
                const cCount = clsStudents.filter((s) => s.track !== 'renforcement').length;
                const rCount = clsStudents.filter((s) => s.track === 'renforcement').length;
                const total = clsStudents.length;
                const teachersLabel = (teacherMap[cls.id]?.length ?? 0) > 0
                  ? `Prof. : ${teacherMap[cls.id].join(', ')}`
                  : 'Aucun professeur';
                const menuOpen = openMenuClassId === cls.id;
                return (
                  <div className="class-row-card" key={cls.id}>
                    <button
                      type="button"
                      className="class-row-main"
                      onClick={() => {
                        setOpenMenuClassId(null);
                        setDeleteClassSuccess(null);
                        onSelectClass(cls.id);
                      }}
                    >
                      <span className="settings-menu-icon" aria-hidden="true">
                        <IconOpenBook size={18} />
                      </span>
                      <span className="settings-menu-body">
                        <strong>{cls.name}</strong>
                        <span>
                          {levelLabelOf(cls.level, cls.name)} · {total} {total > 1 ? 'élèves' : 'élève'} ({cCount} cours, {rCount} avancé) · {teachersLabel}
                        </span>
                      </span>
                      <ChevronRight size={17} className="settings-menu-arrow" aria-hidden="true" />
                    </button>
                    <div className="teacher-menu-anchor class-row-menu">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Actions pour ${cls.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => setOpenMenuClassId((cur) => (cur === cls.id ? null : cls.id))}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menuOpen && (
                        <div className="action-menu" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuClassId(null);
                              setDeleteClassSuccess(null);
                              onSelectClass(cls.id);
                            }}
                          >
                            Ouvrir la classe
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => openSubjectsModalForClass(cls)}
                          >
                            Sélectionner les matières
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuClassId(null);
                              setA4Modal({ cls, initialTrack: 'all' });
                            }}
                          >
                            Tableau A4 des élèves
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setOpenMenuClassId(null);
                              downloadClassRosterPdf(cls.name, clsStudents);
                            }}
                          >
                            Exporter en PDF
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="danger"
                            onClick={() => openClassDeleteStep(cls)}
                          >
                            Supprimer
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : !selectedTrack ? (
        <>
          <button
            type="button"
            className="class-back-link"
            onClick={() => onSelectClass(null)}
          >
            <ChevronLeft size={15} /> Toutes les classes
          </button>

          <PageHeader
            title={activeClass.name}
            subtitle={`${levelLabelOf(activeClass.level, activeClass.name)} · ${activeStudents.length} ${activeStudents.length > 1 ? 'élèves' : 'élève'} · ${(classSubjectsMap[activeClass.id]?.length ?? 0)} matière${(classSubjectsMap[activeClass.id]?.length ?? 0) > 1 ? 's' : ''} · ${
              (teacherMap[activeClass.id]?.length ?? 0) > 0
                ? `Prof. : ${teacherMap[activeClass.id].join(', ')}`
                : 'Aucun professeur attribué'
            }`}
            action={
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => openSubjectsModalForClass(activeClass)}
                >
                  <BookOpen size={14} /> Matières
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => setA4Modal({ cls: activeClass, initialTrack: 'all' })}
                >
                  <FileText size={14} /> Tableau A4
                </button>
              </div>
            }
          />

          <div className="class-track-panel-grid" role="region" aria-label={`Choix de la voie pour ${activeClass.name}`}>
            <button
              type="button"
              className="class-track-card"
              onClick={() => setSelectedTrack('ecole')}
            >
              <div className="class-track-card-top">
                <span className="class-track-icon is-course" aria-hidden="true">
                  <BookOpen size={22} />
                </span>
                <ChevronRight size={18} className="settings-menu-arrow" aria-hidden="true" />
              </div>
              <div className="class-track-card-body">
                <strong>Cours</strong>
                <span>Classes régulières de {activeClass.name}</span>
              </div>
              <div className="class-track-card-foot">
                <span>{courseRoster.length} {courseRoster.length > 1 ? 'élèves' : 'élève'}</span>
                <Badge tone="blue">Cours</Badge>
              </div>
            </button>

            <button
              type="button"
              className="class-track-card"
              onClick={() => setSelectedTrack('renforcement')}
            >
              <div className="class-track-card-top">
                <span className="class-track-icon is-advanced" aria-hidden="true">
                  <Sparkles size={22} />
                </span>
                <ChevronRight size={18} className="settings-menu-arrow" aria-hidden="true" />
              </div>
              <div className="class-track-card-body">
                <strong>Avancé</strong>
                <span>Renforcement scolaire de {activeClass.name}</span>
              </div>
              <div className="class-track-card-foot">
                <span>{advancedRoster.length} {advancedRoster.length > 1 ? 'élèves' : 'élève'}</span>
                <Badge tone="amber">Avancé</Badge>
              </div>
            </button>
          </div>

          <section className="panel" style={{ marginTop: 14 }}>
            <div className="panel-head">
              <div>
                <h2>Matières</h2>
                <p className="muted" style={{ fontSize: 13 }}>
                  {(classSubjectsMap[activeClass.id]?.length ?? 0) > 0
                    ? classSubjectsMap[activeClass.id].join(' · ')
                    : 'Aucune matière sélectionnée pour cette classe.'}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => openSubjectsModalForClass(activeClass)}
              >
                Sélectionner
              </button>
            </div>

            {teachers.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                <strong style={{ fontSize: 13 }}>Changer l’affiliation d’un professeur</strong>
                <div className="program-chip-row" style={{ marginTop: 8 }}>
                  {teachers.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className="btn btn-small"
                      onClick={() => onAssignTeacher(t)}
                    >
                      <ArrowLeftRight size={13} /> {t.full_name}{t.subject ? ` (${t.subject})` : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <button
            type="button"
            className="class-back-link"
            onClick={() => setSelectedTrack(null)}
          >
            <ChevronLeft size={15} /> {activeClass.name}
          </button>

          <PageHeader
            title={`${activeClass.name} · ${activeTrackLabel}`}
            subtitle={`${levelLabelOf(activeClass.level, activeClass.name)} · ${trackRoster.length} ${trackRoster.length > 1 ? 'élèves' : 'élève'} · ${
              (teacherMap[activeClass.id]?.length ?? 0) > 0
                ? `Prof. : ${teacherMap[activeClass.id].join(', ')}`
                : 'Aucun professeur attribué'
            }`}
            action={
              <div className="table-actions">
                <button
                  className="btn btn-small"
                  type="button"
                  onClick={() =>
                    setA4Modal({
                      cls: activeClass,
                      initialTrack: selectedTrack === 'renforcement' ? 'renforcement' : 'ecole',
                    })
                  }
                  title={`Ouvrir le tableau A4 (${activeTrackLabel}) de ${activeClass.name}`}
                >
                  <FileText size={14} /> Tableau A4
                </button>
                <button
                  className="btn btn-small"
                  type="button"
                  onClick={() =>
                    downloadClassRosterPdf(`${activeClass.name} - ${activeTrackLabel}`, trackRoster)
                  }
                  title={`Télécharger la liste PDF (${activeTrackLabel}) de ${activeClass.name}`}
                >
                  <Download size={14} /> Télécharger PDF
                </button>
                <button
                  className="btn btn-primary btn-small"
                  type="button"
                  onClick={() => onNewStudentInClass(activeClass.id, selectedTrack)}
                >
                  <Plus size={14} /> Ajouter un élève
                </button>
              </div>
            }
          />

          <div className="panel" ref={rosterWrapRef} style={{ padding: 0 }}>
            <div className="table-header">
              <h2>Élèves · {activeTrackLabel}</h2>
              <span>{trackRoster.length}</span>
            </div>

            {trackRoster.length === 0 ? (
              <EmptyState
                icon={<IconUsers size={24} />}
                title={`Aucun élève en ${activeTrackLabel} en ${activeClass.name}`}
              />
            ) : (
              <div className="teacher-raw-list">
                {trackRoster.map((item) => {
                  const menuOpen = rosterMenuId === item.id;
                  return (
                    <div className="teacher-raw-row" key={item.id}>
                      <div className="member-cell" style={{ minWidth: 0, flex: 1 }}>
                        <UserAvatar profile={item} size={32} radius={8} />
                        <div className="teacher-raw-info">
                          <span className="teacher-raw-name">{item.full_name}</span>
                          <MetaLine
                            items={[
                              item.identifiant ?? identifierOf(item.email),
                              item.track === 'renforcement' ? 'Avancé' : 'Cours',
                            ]}
                          />
                        </div>
                      </div>
                      <div className="teacher-menu-anchor">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Actions pour ${item.full_name}`}
                          aria-haspopup="menu"
                          aria-expanded={menuOpen}
                          onClick={() => setRosterMenuId((cur) => (cur === item.id ? null : item.id))}
                        >
                          <MoreHorizontal size={18} />
                        </button>
                        {menuOpen && (
                          <div className="action-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => { setRosterMenuId(null); onEditPlacement(item); }}>
                              Classe / Voie
                            </button>
                            <button type="button" role="menuitem" onClick={() => { setRosterMenuId(null); onRename(item); }}>
                              Renommer
                            </button>
                            <button type="button" role="menuitem" onClick={() => { setRosterMenuId(null); onChangePassword(item); }}>
                              Voir mot de passe
                            </button>
                            <button type="button" role="menuitem" className="danger" onClick={() => { setRosterMenuId(null); setStudentToDelete(item); }}>
                              Supprimer
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {creatingClass && (
        <Modal
          title="Nouvelle classe"
          onClose={() => {
            if (classBusy) return;
            setCreatingClass(false);
            setCreateClassPassword('');
          }}
        >
          <form onSubmit={handleCreateClass}>
            <Field label="Nom de la classe">
              <input
                required
                value={newClassName}
                onChange={(event) => setNewClassName(event.target.value)}
                placeholder="Ex. 6e A, 3e B, Seconde S, Terminale S2"
                autoFocus
              />
            </Field>
            <Field label="Mot de passe administrateur">
              <div className="password-input-wrap">
                <input
                  required
                  type={showCreateClassPassword ? 'text' : 'password'}
                  value={createClassPassword}
                  onChange={(event) => setCreateClassPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showCreateClassPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowCreateClassPassword((v) => !v)}
                >
                  {showCreateClassPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
            {classError && <div className="form-error" role="alert">{classError}</div>}
            <div className="modal-actions">
              <button
                className="btn"
                type="button"
                onClick={() => {
                  setCreatingClass(false);
                  setCreateClassPassword('');
                }}
                disabled={classBusy}
              >
                Annuler
              </button>
              <button className="btn btn-primary" type="submit" disabled={classBusy}>
                {classBusy ? 'Vérification…' : 'Confirmer et créer'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={deleteStep?.stage === 'confirm'}
        title="Voulez-vous supprimer ?"
        message={
          deleteStep
            ? targetClassStudentCount > 0
              ? `La classe « ${deleteStep.cls.name} » contient ${targetClassStudentCount} ${targetClassStudentCount > 1 ? 'élèves' : 'élève'}. En continuant, vous devrez confirmer avec votre mot de passe administrateur.`
              : `La classe « ${deleteStep.cls.name} » sera supprimée de toute la plateforme. En continuant, vous devrez confirmer avec votre mot de passe administrateur.`
            : ''
        }
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        danger
        onConfirm={() => {
          if (!deleteStep) return;
          setDeleteClassError(null);
          setAdminPassword('');
          setShowAdminPassword(false);
          setDeleteStep({ cls: deleteStep.cls, stage: 'password' });
        }}
        onClose={closeClassDeleteStep}
      />

      {deleteStep?.stage === 'password' && (
        <Modal title="Confirmation requise" onClose={closeClassDeleteStep}>
          <form onSubmit={(event) => void handleConfirmDeleteWithPassword(event)}>
            <div className="class-delete-intro">
              <span className="class-delete-intro-icon" aria-hidden="true">
                <Lock size={16} />
              </span>
              <p>
                Saisissez votre mot de passe administrateur pour supprimer définitivement la classe{' '}
                <strong>{deleteStep.cls.name}</strong>.
              </p>
            </div>
            <Field label="Mot de passe administrateur">
              <div className="password-input-wrap">
                <input
                  required
                  type={showAdminPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(event) => setAdminPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  autoFocus
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showAdminPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowAdminPassword((v) => !v)}
                >
                  {showAdminPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
            {deleteClassError && <div className="form-error" role="alert">{deleteClassError}</div>}
            <div className="modal-actions">
              <button className="btn" type="button" onClick={closeClassDeleteStep} disabled={deleteBusy}>
                Annuler
              </button>
              <button className="btn btn-danger" type="submit" disabled={deleteBusy}>
                {deleteBusy ? 'Vérification…' : 'Supprimer'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={studentToDelete !== null}
        title="Supprimer cet élève ?"
        message={studentToDelete ? `Le compte de ${studentToDelete.full_name} sera supprimé définitivement.` : ''}
        confirmLabel="Supprimer"
        danger
        busy={deleteBusy}
        onConfirm={() => void handleDeleteStudent()}
        onClose={() => setStudentToDelete(null)}
      />

      {subjectsModalClass && (
        <Modal
          title={`Matières · ${subjectsModalClass.name}`}
          onClose={() => {
            if (!subjSaveBusy) setSubjectsModalClass(null);
          }}
        >
          {subjects.length === 0 ? (
            <div>
              <EmptyState
                icon={<IconBookStack size={22} />}
                title="Aucune matière créée"
                hint="Ajoutez d’abord vos matières depuis l’onglet Matières."
              />
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-small"
                  onClick={() => {
                    setSubjectsModalClass(null);
                    onOpenSubjectsStudio();
                  }}
                >
                  Ouvrir Matières
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="subjects-modal-head">
                <span className="muted" style={{ fontSize: 13 }}>
                  {draftSubjects.size} sélectionnée{draftSubjects.size > 1 ? 's' : ''}
                </span>
                <div className="subjects-modal-links">
                  <button
                    type="button"
                    className="link"
                    disabled={subjSaveBusy}
                    onClick={() => setDraftSubjects(new Set(subjects.map((s) => s.name)))}
                  >
                    Tout cocher
                  </button>
                  {draftSubjects.size > 0 && (
                    <button
                      type="button"
                      className="link"
                      disabled={subjSaveBusy}
                      onClick={() => setDraftSubjects(new Set())}
                    >
                      Aucune
                    </button>
                  )}
                </div>
              </div>
              <div className="course-class-grid" style={{ marginTop: 10 }}>
                {subjects.map((subj) => {
                  const selected = draftSubjects.has(subj.name);
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      disabled={subjSaveBusy}
                      className={selected ? 'course-class-tile is-selected' : 'course-class-tile'}
                      onClick={() =>
                        setDraftSubjects((cur) => {
                          const next = new Set(cur);
                          if (next.has(subj.name)) next.delete(subj.name);
                          else next.add(subj.name);
                          return next;
                        })
                      }
                    >
                      <span className="course-class-check" aria-hidden="true">
                        {selected && <Check size={12} />}
                      </span>
                      <span>{subj.name}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {subjSaveErr && <div className="form-error" style={{ marginTop: 10 }}>{subjSaveErr}</div>}

          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              disabled={subjSaveBusy}
              onClick={() => setSubjectsModalClass(null)}
            >
              Fermer
            </button>
            {subjects.length > 0 && (
              <button
                className="btn btn-primary"
                type="button"
                disabled={subjSaveBusy}
                onClick={() => void handleSaveClassSubjectsModal()}
              >
                {subjSaveBusy ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            )}
          </div>
        </Modal>
      )}

      {a4Modal && (
        <ClassRosterA4Modal
          cls={a4Modal.cls}
          students={students}
          initialTrack={a4Modal.initialTrack}
          onClose={() => setA4Modal(null)}
        />
      )}
    </>
  );
}

/* =============== Matières =============== */

function SubjectsStudioScreen({
  subjects,
  classes,
  classSubjectsMap,
  onSubjectAdded,
  onUpdated,
}: {
  subjects: Subject[];
  classes: ClassInfo[];
  classSubjectsMap: ClassSubjectsMap;
  onSubjectAdded: (subject: Subject) => void;
  onUpdated: () => void;
}) {
  const [modalStep, setModalStep] = useState<'closed' | 'name' | 'password'>('closed');
  const [name, setName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Subject | null>(null);
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuId]);

  const openAddModal = (): void => {
    setName('');
    setAdminPassword('');
    setShowAdminPassword(false);
    setError(null);
    setModalStep('name');
  };

  const closeAddModal = (): void => {
    if (busy) return;
    setModalStep('closed');
    setName('');
    setAdminPassword('');
    setShowAdminPassword(false);
    setError(null);
  };

  const handleNameNext = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setError('Indiquez le nom de la matière (2 caractères min).');
      return;
    }
    if (subjects.some((s) => s.name.trim().toLowerCase() === clean.toLowerCase())) {
      setError(`La matière « ${clean} » existe déjà.`);
      return;
    }
    setError(null);
    setAdminPassword('');
    setShowAdminPassword(false);
    setModalStep('password');
  };

  const handleConfirmAdd = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!adminPassword) {
      setError('Saisissez votre mot de passe administrateur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const check = await verifyAdminPassword(adminPassword);
      if (!check.ok) {
        setError(check.error ?? 'Mot de passe administrateur incorrect.');
        return;
      }
      const created = await createSubjectInDb(clean);
      onSubjectAdded(created);
      setModalStep('closed');
      setName('');
      setAdminPassword('');
      setShowAdminPassword(false);
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter la matière.');
    } finally {
      setBusy(false);
    }
  };

  const closeDeleteModal = (): void => {
    if (deleteBusy) return;
    setToDelete(null);
    setDeletePassword('');
    setShowDeletePassword(false);
    setDeleteError(null);
  };

  const confirmDelete = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!toDelete || deleteBusy) return;
    if (!deletePassword) {
      setDeleteError('Saisissez votre mot de passe administrateur.');
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const check = await verifyAdminPassword(deletePassword);
      if (!check.ok) {
        setDeleteError(check.error ?? 'Mot de passe administrateur incorrect.');
        return;
      }
      await deleteSubjectInDb(toDelete.id, toDelete.name);
      setToDelete(null);
      setDeletePassword('');
      setShowDeletePassword(false);
      setDeleteError(null);
      onUpdated();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Impossible de supprimer cette matière.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Matières"
        action={
          <button className="btn btn-primary" type="button" onClick={openAddModal}>
            <Plus size={15} /> Ajouter
          </button>
        }
      />

      <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
        <div className="table-header">
          <h2>Liste des matières</h2>
          <span>{subjects.length}</span>
        </div>

        {subjects.length === 0 ? (
          <EmptyState
            icon={<IconBookStack size={24} />}
            title="Aucune matière"
            hint="Cliquez sur Ajouter pour enregistrer votre première matière."
          />
        ) : (
          <div className="teacher-raw-list">
            {subjects.map((subj) => {
              const linkedCount = classes.filter((cls) => (classSubjectsMap[cls.id] ?? []).includes(subj.name)).length;
              const menuOpen = openMenuId === subj.id;
              return (
                <div className="teacher-raw-row" key={subj.id}>
                  <div className="teacher-raw-info">
                    <span className="teacher-raw-name">{subj.name}</span>
                    {linkedCount > 0 && (
                      <MetaLine
                        items={[`${linkedCount} classe${linkedCount > 1 ? 's' : ''}`]}
                      />
                    )}
                  </div>
                  <div className="teacher-menu-anchor">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Actions pour ${subj.name}`}
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      onClick={() => setOpenMenuId((cur) => (cur === subj.id ? null : subj.id))}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpen && (
                      <div className="action-menu" role="menu">
                        <button
                          type="button"
                          role="menuitem"
                          className="danger"
                          onClick={() => {
                            setOpenMenuId(null);
                            setDeletePassword('');
                            setShowDeletePassword(false);
                            setDeleteError(null);
                            setToDelete(subj);
                          }}
                        >
                          Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {modalStep === 'name' && (
        <Modal title="Ajouter une matière" onClose={closeAddModal}>
          <form onSubmit={handleNameNext}>
            <Field label="Nom de la matière">
              <input
                required
                autoFocus
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                }}
                placeholder="Ex. Mathématiques"
              />
            </Field>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button className="btn" type="button" onClick={closeAddModal}>
                Annuler
              </button>
              <button className="btn btn-primary" type="submit" disabled={name.trim().length < 2}>
                Ajouter
              </button>
            </div>
          </form>
        </Modal>
      )}

      {modalStep === 'password' && (
        <Modal title="Confirmer l’ajout" onClose={closeAddModal}>
          <form onSubmit={handleConfirmAdd}>
            <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>
              Confirmez l’ajout de <strong>{name.trim().replace(/\s+/g, ' ')}</strong> avec votre mot de passe administrateur.
            </p>
            <Field label="Mot de passe administrateur">
              <div className="password-input-wrap">
                <input
                  required
                  autoFocus
                  type={showAdminPassword ? 'text' : 'password'}
                  value={adminPassword}
                  disabled={busy}
                  onChange={(event) => {
                    setAdminPassword(event.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showAdminPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowAdminPassword((v) => !v)}
                >
                  {showAdminPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
            {error && <div className="form-error" role="alert">{error}</div>}
            <div className="modal-actions">
              <button
                className="btn"
                type="button"
                disabled={busy}
                onClick={() => {
                  setError(null);
                  setAdminPassword('');
                  setModalStep('name');
                }}
              >
                Retour
              </button>
              <button className="btn btn-primary" type="submit" disabled={busy || !adminPassword}>
                {busy ? 'Vérification…' : 'Confirmer'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {toDelete && (
        <Modal title="Confirmer la suppression" onClose={closeDeleteModal}>
          <form onSubmit={(event) => void confirmDelete(event)}>
            <div className="class-delete-intro">
              <span className="class-delete-intro-icon" aria-hidden="true">
                <Lock size={16} />
              </span>
              <p>
                Confirmez la suppression de <strong>{toDelete.name}</strong> avec votre mot de passe administrateur. Elle sera retirée de toutes les classes.
              </p>
            </div>
            <Field label="Mot de passe administrateur">
              <div className="password-input-wrap">
                <input
                  required
                  autoFocus
                  type={showDeletePassword ? 'text' : 'password'}
                  value={deletePassword}
                  disabled={deleteBusy}
                  onChange={(event) => {
                    setDeletePassword(event.target.value);
                    setDeleteError(null);
                  }}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  aria-label={showDeletePassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowDeletePassword((v) => !v)}
                >
                  {showDeletePassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
            {deleteError && <div className="form-error" role="alert">{deleteError}</div>}
            <div className="modal-actions">
              <button className="btn" type="button" disabled={deleteBusy} onClick={closeDeleteModal}>
                Annuler
              </button>
              <button className="btn btn-danger" type="submit" disabled={deleteBusy || !deletePassword}>
                {deleteBusy ? 'Vérification…' : 'Supprimer'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function RequestsScreen({ requests, nextStudentSeq, classNameOf, onApproved, onReload }: {
  requests: StudentRequest[];
  nextStudentSeq: number;
  classNameOf: (id: string | null) => string;
  onApproved: (identifiant: string, password: string, fullName: string) => void;
  onReload: () => void;
}) {
  const [confirming, setConfirming] = useState<{ mode: 'approve' | 'reject'; request: StudentRequest } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const approve = async (request: StudentRequest): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const account = await provisionSchoolAccount({
        role: 'student',
        fullName: request.full_name,
        classId: request.class_id,
        track: request.track,
        startSeq: nextStudentSeq,
      });
      await deleteDoc(doc(db, 'student_requests', request.id));
      setConfirming(null);
      onApproved(account.identifiant, account.password, request.full_name);
    } catch {
      setConfirming(null);
      setError('Le compte n’a pas pu être créé. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  const reject = async (request: StudentRequest): Promise<void> => {
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'student_requests', request.id));
      setConfirming(null);
      onReload();
    } catch {
      setConfirming(null);
      setError('La demande n’a pas pu être retirée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Demandes" />
      {requests.length === 0 ? (
        <EmptyState icon={<IconInbox size={24} />} title="Aucune demande" />
      ) : (
        <div className="panel" style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Demandes d’inscription</h2>
            <span>{requests.length}</span>
          </div>
          <div className="teacher-raw-list">
            {requests.map((item) => (
              <div className="teacher-raw-row" key={item.id}>
                <div className="teacher-raw-info">
                  <span className="teacher-raw-name">{item.full_name}</span>
                  <MetaLine
                    items={[
                      classNameOf(item.class_id),
                      item.track === 'renforcement' ? 'Avancé' : 'Cours',
                      formatDate(item.created_at),
                    ]}
                  />
                </div>
                <div className="teacher-row-actions-group">
                  <button className="btn btn-primary btn-small" type="button" disabled={busy} onClick={() => setConfirming({ mode: 'approve', request: item })}>
                    Accepter
                  </button>
                  <button className="btn btn-danger btn-small" type="button" disabled={busy} onClick={() => setConfirming({ mode: 'reject', request: item })}>
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      <ConfirmDialog
        open={confirming !== null && confirming.mode === 'approve'}
        title="Accepter la demande ?"
        message={confirming !== null && confirming.mode === 'approve' ? `Un compte sera créé pour ${confirming.request.full_name}.` : ''}
        confirmLabel="Accepter"
        busy={busy}
        onConfirm={() => { if (confirming !== null && confirming.mode === 'approve') void approve(confirming.request); }}
        onClose={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming !== null && confirming.mode === 'reject'}
        title="Refuser la demande ?"
        message="La demande sera supprimée définitivement."
        confirmLabel="Refuser"
        danger
        busy={busy}
        onConfirm={() => { if (confirming !== null && confirming.mode === 'reject') void reject(confirming.request); }}
        onClose={() => setConfirming(null)}
      />
    </>
  );
}

function ClassGridPicker({
  classes,
  students,
  selectedIds,
  onToggle,
  disabled = false,
  trackFilter,
}: {
  classes: ClassInfo[];
  students: Profile[];
  selectedIds: string[];
  onToggle: (classId: string) => void;
  disabled?: boolean;
  trackFilter?: Track;
}) {
  const groups = useMemo(() => {
    const map = new Map<number, ClassInfo[]>();
    for (const cls of classes) {
      const list = map.get(cls.level) ?? [];
      list.push(cls);
      map.set(cls.level, list);
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [classes]);

  if (classes.length === 0) {
    return <EmptyState icon={<IconOpenBook size={24} />} title="Aucune classe disponible" />;
  }

  return (
    <div className="class-picker-groups">
      {groups.map(([level, list]) => (
        <div className="class-level-group" key={level}>
          <div className="class-level-heading">
            <span>{levelLabelOf(level, list[0]?.name ?? '')}</span>
            <span>{list.length} classe{list.length > 1 ? 's' : ''}</span>
          </div>
          <div className="class-picker-grid">
            {list.map((cls) => {
              const isSelected = selectedIds.includes(cls.id);
              const clsStudents = students.filter((s) => s.class_id === cls.id);
              const cCount = clsStudents.filter((s) => s.track !== 'renforcement').length;
              const rCount = clsStudents.filter((s) => s.track === 'renforcement').length;
              const subtitle = trackFilter === 'ecole'
                ? `${cCount} élève${cCount > 1 ? 's' : ''} en cours`
                : trackFilter === 'renforcement'
                  ? `${rCount} élève${rCount > 1 ? 's' : ''} en renforcement`
                  : clsStudents.length === 0
                    ? 'Aucun élève'
                    : `${cCount} en cours · ${rCount} renf.`;
              return (
                <button
                  key={cls.id}
                  type="button"
                  disabled={disabled}
                  className={isSelected ? 'class-tile on' : 'class-tile'}
                  onClick={() => onToggle(cls.id)}
                >
                  <div className="class-tile-head">
                    <strong>{cls.name}</strong>
                    {isSelected && <Check size={15} />}
                  </div>
                  <small>{subtitle}</small>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function TrackChoiceCards({
  value,
  onChange,
}: {
  value: Track;
  onChange: (next: Track) => void;
}) {
  return (
    <div className="track-choice-grid" role="radiogroup" aria-label="Voie">
      <button
        type="button"
        role="radio"
        aria-checked={value === 'ecole'}
        className={value === 'ecole' ? 'track-choice-card on' : 'track-choice-card'}
        onClick={() => onChange('ecole')}
      >
        <div className="track-choice-top">
          <strong>En cours</strong>
          {value === 'ecole' && <Check size={15} />}
        </div>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={value === 'renforcement'}
        className={value === 'renforcement' ? 'track-choice-card on' : 'track-choice-card'}
        onClick={() => onChange('renforcement')}
      >
        <div className="track-choice-top">
          <strong>En renforcement</strong>
          {value === 'renforcement' && <Check size={15} />}
        </div>
      </button>
    </div>
  );
}

function SubjectPicker({
  subjects,
  value,
  onChange,
  onSubjectAdded,
  disabled = false,
}: {
  subjects: Subject[];
  value: string;
  onChange: (subjectName: string) => void;
  onSubjectAdded: (subject: Subject) => void;
  disabled?: boolean;
}) {
  const [adding, setAdding] = useState(subjects.length === 0);
  const [draft, setDraft] = useState('');
  const [adminPwd, setAdminPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (): Promise<void> => {
    const clean = draft.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setError('Nom trop court.');
      return;
    }
    if (!adminPwd) {
      setError('Saisissez votre mot de passe administrateur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const check = await verifyAdminPassword(adminPwd);
      if (!check.ok) {
        setError(check.error ?? 'Mot de passe administrateur incorrect.');
        return;
      }
      const saved = await createSubjectInDb(clean);
      onSubjectAdded(saved);
      onChange(saved.name);
      setDraft('');
      setAdminPwd('');
      setShowPwd(false);
      setAdding(false);
    } catch {
      setError('Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="subject-picker">
      <div className="subject-grid">
        {subjects.map((item) => {
          const active = value === item.name;
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled || busy}
              className={active ? 'subject-tile on' : 'subject-tile'}
              onClick={() => onChange(active ? '' : item.name)}
            >
              <span>{item.name}</span>
              {active && <Check size={14} />}
            </button>
          );
        })}
        <button
          type="button"
          disabled={disabled || busy}
          className="subject-tile subject-add-tile"
          onClick={() => {
            setError(null);
            setAdminPwd('');
            setAdding((cur) => !cur);
          }}
        >
          <Plus size={14} />
          <span>Ajouter une matière</span>
        </button>
      </div>

      {adding && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
          <div className="subject-inline-create" style={{ marginTop: 0 }}>
            <input
              value={draft}
              disabled={busy}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ex. Mathématiques, Physique-Chimie…"
              aria-label="Nouvelle matière"
            />
          </div>
          <div className="subject-inline-create" style={{ marginTop: 0 }}>
            <div className="password-input-wrap" style={{ flex: '1 1 180px' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                value={adminPwd}
                disabled={busy}
                onChange={(event) => setAdminPwd(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void create();
                  }
                }}
                placeholder="Mot de passe administrateur"
                aria-label="Mot de passe administrateur"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="password-toggle-btn"
                aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-small"
              disabled={busy || draft.trim().length < 2 || !adminPwd}
              onClick={() => void create()}
            >
              {busy ? '…' : 'Confirmer'}
            </button>
          </div>
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
    </div>
  );
}

function AccountForm({
  classes,
  students,
  subjects,
  onSubjectAdded,
  nextStudentSeq,
  nextTeacherSeq,
  open,
  defaultRole,
  defaultClassId,
  defaultTrack,
  onClose,
  onCreated,
}: {
  classes: ClassInfo[];
  students: Profile[];
  subjects: Subject[];
  onSubjectAdded: (subject: Subject) => void;
  nextStudentSeq: number;
  nextTeacherSeq: number;
  open: boolean;
  defaultRole?: 'student' | 'teacher';
  defaultClassId?: string;
  defaultTrack?: Track;
  onClose: () => void;
  onCreated: (identifiant: string, password: string, fullName: string) => void;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [fullName, setFullName] = useState('');
  const [initialPassword, setInitialPassword] = useState(() => generateUniquePassword());
  const [role, setRole] = useState<'student' | 'teacher'>(defaultRole ?? 'student');
  const [track, setTrack] = useState<Track>('ecole');
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(defaultRole ? 2 : 1);
      setFirstName('');
      setLastName('');
      setFullName('');
      setInitialPassword(generateUniquePassword());
      setRole(defaultRole ?? 'student');
      setTrack(defaultTrack ?? 'ecole');
      setClassId(defaultClassId ?? '');
      setSubject('');
      setError(null);
    }
  }, [open, defaultRole, defaultClassId, defaultTrack]);

  if (!open) return null;

  const effectiveFullName = role === 'student'
    ? `${firstName.trim()} ${lastName.trim()}`.replace(/\s+/g, ' ').trim()
    : fullName.trim();
  const effectiveInitialPassword = role === 'student' ? DEFAULT_STUDENT_PASSWORD : initialPassword.trim();

  const submit = async (): Promise<void> => {
    if (effectiveInitialPassword.length < 4) {
      setError('4 caractères minimum.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const account = await provisionSchoolAccount({
        role,
        fullName: effectiveFullName,
        password: effectiveInitialPassword,
        classId: role === 'student' ? classId : null,
        track: role === 'student' ? track : null,
        subject: role === 'teacher' ? (subject.trim() || null) : null,
        startSeq: role === 'student' ? nextStudentSeq : nextTeacherSeq,
      });
      onCreated(account.identifiant, account.password, effectiveFullName);
    } catch {
      setError('Création impossible.');
    } finally {
      setBusy(false);
    }
  };

  const totalSteps = role === 'student' ? 3 : 2;
  const isFinalStep = step === totalSteps;
  const nameValid = role === 'student'
    ? firstName.trim().length >= 1 && lastName.trim().length >= 1
    : fullName.trim().length >= 2;
  const canNext =
    step === 1 ||
    (step === 2 && nameValid && effectiveInitialPassword.length >= 4) ||
    (step === 3 && (role !== 'student' || classId !== ''));

  const selectedClassName = classes.find((c) => c.id === classId)?.name ?? '';

  return (
    <Modal title="Nouveau compte" wide={step >= 2} onClose={onClose}>
      <div className="steps">
        {(role === 'student' ? [1, 2, 3] : [1, 2]).map((n) => (
          <span key={n} className={`step-dot${step >= n ? ' on' : ''}${step === n ? ' now' : ''}`} />
        ))}
        <span className="step-label">
          {step === 1 ? 'Rôle' : step === 2 ? (role === 'student' ? 'Élève' : 'Professeur') : 'Classe'}
        </span>
      </div>

      {step === 1 && (
        <div className="track-choice-grid">
          <button
            type="button"
            className={role === 'student' ? 'track-choice-card on' : 'track-choice-card'}
            onClick={() => setRole('student')}
          >
            <div className="track-choice-top">
              <strong>Élève</strong>
              {role === 'student' && <Check size={15} />}
            </div>
          </button>
          <button
            type="button"
            className={role === 'teacher' ? 'track-choice-card on' : 'track-choice-card'}
            onClick={() => setRole('teacher')}
          >
            <div className="track-choice-top">
              <strong>Professeur</strong>
              {role === 'teacher' && <Check size={15} />}
            </div>
          </button>
        </div>
      )}

      {step === 2 && (
        <>
          {role === 'student' ? (
            <>
              <div className="form-grid">
                <Field label="Prénom">
                  <input
                    required
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    placeholder="Ex. Awa"
                    autoFocus
                  />
                </Field>
                <Field label="Nom">
                  <input
                    required
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    placeholder="Ex. Sow"
                  />
                </Field>
              </div>
              <Field label="Mot de passe initial" hint="par défaut · modifiable par l’élève">
                <input
                  readOnly
                  value={DEFAULT_STUDENT_PASSWORD}
                  spellCheck={false}
                  style={{ opacity: 0.9 }}
                />
              </Field>
            </>
          ) : (
            <div className="form-grid">
              <Field label="Nom complet">
                <input required value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Prénom et nom" autoFocus />
              </Field>
              <Field label="Mot de passe initial" hint="unique par compte">
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    required
                    value={initialPassword}
                    onChange={(event) => setInitialPassword(event.target.value)}
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => setInitialPassword(generateUniquePassword())}
                    aria-label="Générer un mot de passe"
                    title="Générer un mot de passe"
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
              </Field>
            </div>
          )}
          {role === 'student' ? (
            <Field label="Voie">
              <TrackChoiceCards value={track} onChange={setTrack} />
            </Field>
          ) : (
            <Field label="Matière">
              <SubjectPicker
                subjects={subjects}
                value={subject}
                onChange={setSubject}
                onSubjectAdded={onSubjectAdded}
                disabled={busy}
              />
            </Field>
          )}
        </>
      )}

      {step === 3 && role === 'student' && (
        <>
          <ClassGridPicker
            classes={classes}
            students={students}
            selectedIds={classId ? [classId] : []}
            onToggle={(id) => setClassId(id)}
          />
          <div className="selection-summary">
            <span>{effectiveFullName} · {track === 'renforcement' ? 'En renforcement' : 'En cours'}</span>
            <strong>{selectedClassName || 'Sélectionnez une classe'}</strong>
          </div>
        </>
      )}

      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        {step > 1 && <button className="btn" type="button" onClick={() => setStep((n) => (n - 1) as 1 | 2 | 3)} disabled={busy}>Retour</button>}
        {!isFinalStep ? (
          <button className="btn btn-primary" type="button" disabled={!canNext} onClick={() => setStep((n) => (n + 1) as 1 | 2 | 3)}>Continuer</button>
        ) : (
          <button className="btn btn-primary" type="button" disabled={!canNext || busy} onClick={() => void submit()}>{busy ? 'Création…' : 'Créer'}</button>
        )}
      </div>
    </Modal>
  );
}

function EditTeacherSubjectModal({
  teacher,
  subjects,
  onSubjectAdded,
  onClose,
  onSaved,
}: {
  teacher: Profile;
  subjects: Subject[];
  onSubjectAdded: (subject: Subject) => void;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [subject, setSubject] = useState(teacher.subject ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await updateDoc(doc(db, 'profiles', teacher.id), {
        subject: subject.trim() || null,
        updated_at: serverTimestamp(),
      });
      onSaved();
    } catch {
      setError('Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Matière · ${teacher.full_name}`} wide onClose={onClose}>
      <SubjectPicker
        subjects={subjects}
        value={subject}
        onChange={setSubject}
        onSubjectAdded={onSubjectAdded}
        disabled={busy}
      />
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void save()}>
          {busy ? '…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  );
}

function EditStudentPlacementModal({
  profile,
  classes,
  students,
  onClose,
  onSaved,
}: {
  profile: Profile;
  classes: ClassInfo[];
  students: Profile[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [classId, setClassId] = useState(profile.class_id ?? '');
  const [track, setTrack] = useState<Track>(profile.track === 'renforcement' ? 'renforcement' : 'ecole');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (): Promise<void> => {
    if (!classId) {
      setError('Sélectionnez une classe.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateDoc(doc(db, 'profiles', profile.id), {
        class_id: classId,
        track,
        updated_at: serverTimestamp(),
      });
      onSaved();
    } catch {
      setError('Modification impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`${profile.full_name}`} wide onClose={onClose}>
      <Field label="Voie">
        <TrackChoiceCards value={track} onChange={setTrack} />
      </Field>
      <Field label="Classe">
        <ClassGridPicker
          classes={classes}
          students={students}
          selectedIds={classId ? [classId] : []}
          onToggle={(id) => setClassId(id)}
          disabled={busy}
        />
      </Field>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
        <button className="btn btn-primary" type="button" disabled={busy || !classId} onClick={() => void save()}>
          {busy ? '…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  );
}

function AssignClassesModal({ classes, students, teacher, onClose, onSaved }: {
  classes: ClassInfo[];
  students: Profile[];
  teacher: Profile;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [activeTrack, setActiveTrack] = useState<Track>('ecole');
  const [selectedEcole, setSelectedEcole] = useState<Set<string>>(new Set());
  const [selectedReinf, setSelectedReinf] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const details = await fetchTeacherAssignmentDetails(teacher.id);
      const ecoleSet = new Set<string>();
      const reinfSet = new Set<string>();
      for (const item of details) {
        if (item.track === 'renforcement') reinfSet.add(item.class_id);
        else ecoleSet.add(item.class_id);
      }
      setSelectedEcole(ecoleSet);
      setSelectedReinf(reinfSet);
      if (ecoleSet.size === 0 && reinfSet.size > 0) {
        setActiveTrack('renforcement');
      }
      setLoaded(true);
    })();
  }, [teacher.id]);

  const toggle = (classId: string): void => {
    if (busy) return;
    const updateSet = activeTrack === 'ecole' ? setSelectedEcole : setSelectedReinf;
    updateSet((current) => {
      const next = new Set(current);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const selectedEcoleNames = classes
    .filter((c) => selectedEcole.has(c.id))
    .map((c) => c.name);
  const selectedReinfNames = classes
    .filter((c) => selectedReinf.has(c.id))
    .map((c) => c.name);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const existing = await fetchTeacherAssignmentDetails(teacher.id);
      const existingById = new Map(existing.map((item) => [item.id, item]));

      const desired: Array<{ docId: string; classId: string; track: Track }> = [
        ...[...selectedEcole].map((classId) => ({
          docId: `${teacher.id}_${classId}`,
          classId,
          track: 'ecole' as const,
        })),
        ...[...selectedReinf].map((classId) => ({
          docId: `${teacher.id}_${classId}_renforcement`,
          classId,
          track: 'renforcement' as const,
        })),
      ];
      const desiredIds = new Set(desired.map((d) => d.docId));

      const toDelete = existing.filter((item) => !desiredIds.has(item.id));
      const toWrite = desired.filter((item) => {
        const prev = existingById.get(item.docId);
        return !prev || !prev.hasExplicitTrack || prev.track !== item.track;
      });

      await Promise.all([
        ...toWrite.map((item) =>
          setDoc(doc(db, 'teacher_class_assignments', item.docId), {
            teacher_id: teacher.id,
            class_id: item.classId,
            track: item.track,
            created_at: serverTimestamp(),
          }),
        ),
        ...toDelete.map((item) =>
          deleteDoc(doc(db, 'teacher_class_assignments', item.id)),
        ),
      ]);
      onSaved();
    } catch {
      setError('Enregistrement impossible.');
    } finally {
      setBusy(false);
    }
  };

  const activeIds = activeTrack === 'ecole' ? [...selectedEcole] : [...selectedReinf];

  return (
    <Modal title={`Affilier une classe · ${teacher.full_name}`} wide onClose={onClose}>
      {!loaded ? (
        <p className="muted">Chargement…</p>
      ) : (
        <>
          <Field label="Type d’affiliation">
            <div className="track-choice-grid" role="tablist" aria-label="Type d’affiliation">
              <button
                type="button"
                role="tab"
                aria-selected={activeTrack === 'ecole'}
                className={activeTrack === 'ecole' ? 'track-choice-card on' : 'track-choice-card'}
                onClick={() => setActiveTrack('ecole')}
                disabled={busy}
              >
                <div className="track-choice-top">
                  <strong>Cours</strong>
                  {activeTrack === 'ecole' && <Check size={15} />}
                </div>
                <small>
                  {selectedEcoleNames.length === 0
                    ? 'Aucune classe'
                    : `${selectedEcoleNames.length} classe${selectedEcoleNames.length > 1 ? 's' : ''}`}
                </small>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTrack === 'renforcement'}
                className={activeTrack === 'renforcement' ? 'track-choice-card on' : 'track-choice-card'}
                onClick={() => setActiveTrack('renforcement')}
                disabled={busy}
              >
                <div className="track-choice-top">
                  <strong>Renforcement</strong>
                  {activeTrack === 'renforcement' && <Check size={15} />}
                </div>
                <small>
                  {selectedReinfNames.length === 0
                    ? 'Aucune classe'
                    : `${selectedReinfNames.length} classe${selectedReinfNames.length > 1 ? 's' : ''}`}
                </small>
              </button>
            </div>
          </Field>

          <Field label={activeTrack === 'ecole' ? 'Classes · Cours' : 'Classes · Renforcement'}>
            <ClassGridPicker
              classes={classes}
              students={students}
              selectedIds={activeIds}
              onToggle={toggle}
              disabled={busy}
              trackFilter={activeTrack}
            />
          </Field>

          <div className="selection-summary selection-summary-stack">
            {selectedEcoleNames.length === 0 && selectedReinfNames.length === 0 ? (
              <span>Aucune classe affiliée à {teacher.full_name}</span>
            ) : (
              <>
                {selectedEcoleNames.length > 0 && (
                  <div className="selection-summary-line">
                    <span>Cours :</span>
                    <strong>{selectedEcoleNames.join(', ')}</strong>
                  </div>
                )}
                {selectedReinfNames.length > 0 && (
                  <div className="selection-summary-line">
                    <span>Renforcement :</span>
                    <strong>{selectedReinfNames.join(', ')}</strong>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions">
        <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
        <button
          className="btn btn-primary"
          type="button"
          disabled={busy || !loaded}
          onClick={() => void save()}
        >
          {busy ? '…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  );
}

function AdminAnnouncements({ announcements, authorId, onCreated, onDelete }: {
  announcements: Announcement[];
  authorId: string;
  onCreated: (item: Announcement) => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const docRef = await addDoc(collection(db, 'announcements'), {
        author_id: authorId,
        title: title.trim(),
        body: body.trim(),
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        author_id: authorId,
        title: title.trim(),
        body: body.trim(),
        created_at: new Date().toISOString(),
      });
      setTitle('');
      setBody('');
      setCreating(false);
    } catch {
      setError('L’annonce n’a pas pu être publiée.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Annonces"
        action={
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              setTitle('');
              setBody('');
              setError(null);
              setCreating(true);
            }}
          >
            <Plus size={15} /> Nouvelle annonce
          </button>
        }
      />
      {announcements.length === 0 ? (
        <EmptyState icon={<IconMegaphone size={24} />} title="Aucune annonce" />
      ) : (
        <div className="cards">
          {announcements.map((item) => (
            <article className="card" key={item.id}>
              <MetaLine items={[formatDate(item.created_at)]} />
              <h3>{item.title}</h3>
              <p>{item.body}</p>
              <div className="card-actions">
                <span />
                {item.author_id === authorId && (
                  <button className="btn btn-danger btn-small" type="button" onClick={() => setToDelete(item)}>Supprimer</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {creating && (
        <Modal title="Nouvelle annonce" onClose={() => { if (!busy) setCreating(false); }}>
          <form onSubmit={submit}>
            <Field label="Titre">
              <input required autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Objet de l’annonce…" />
            </Field>
            <Field label="Message">
              <textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Contenu de l’annonce…" />
            </Field>
            {error && <div className="form-error">{error}</div>}
            <div className="modal-actions">
              <button className="btn" type="button" disabled={busy} onClick={() => setCreating(false)}>Annuler</button>
              <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
            </div>
          </form>
        </Modal>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer cette annonce ?"
        message="L’annonce ira en corbeille et pourra être restaurée."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { const item = toDelete; setToDelete(null); if (item) void onDelete(item.id); }}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}

/* =============== Renommage & Mot de passe =============== */

function RenameModal({ profile, onClose, onSaved }: {
  profile: Profile;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [fullName, setFullName] = useState(profile.full_name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    const value = fullName.trim();
    if (value.length < 2) {
      setError('Nom trop court.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateDoc(doc(db, 'profiles', profile.id), {
        full_name: value,
        updated_at: serverTimestamp(),
      });
      onSaved();
    } catch {
      setError('Modification impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Renommer · ${profile.identifiant ?? identifierOf(profile.email)}`} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Field label="Nom complet">
          <input value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Prénom et nom" autoFocus />
        </Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function StudentPasswordViewModal({ profile, onClose }: {
  profile: Profile;
  onClose: () => void;
}) {
  const displayId = profile.identifiant ?? identifierOf(profile.email);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    getStudentPassword(profile.id).then((res) => {
      if (!alive) return;
      setPassword(res.password);
      setError(res.error);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [profile.id]);

  return (
    <Modal title={`Mot de passe · ${displayId}`} onClose={onClose}>
      <p className="modal-sub">{profile.full_name}</p>
      {loading ? (
        <p className="modal-sub" style={{ marginTop: 12 }}>Chargement…</p>
      ) : error ? (
        <div className="form-error" style={{ marginTop: 12 }}>{error}</div>
      ) : password ? (
        <>
          <div className="cred-box" style={{ marginTop: 12 }}>
            <div><small>IDENTIFIANT</small><strong>{displayId}</strong></div>
            <div>
              <small>MOT DE PASSE ACTUEL</small>
              <strong>{revealed ? password : '••••••••'}</strong>
            </div>
          </div>
          <p className="modal-sub" style={{ marginTop: 10 }}>
            Consultation uniquement : seul l’élève peut modifier son mot de passe depuis ses paramètres.
          </p>
        </>
      ) : (
        <div className="form-notice" style={{ marginTop: 12 }}>
          Mot de passe personnalisé enregistré avant l’activation de l’affichage. Il deviendra visible dès que l’élève le modifiera depuis ses paramètres.
        </div>
      )}
      <div className="modal-actions">
        {password && (
          <>
            <button
              className="btn"
              type="button"
              onClick={() => setRevealed((v) => !v)}
            >
              {revealed ? <EyeOff size={15} /> : <Eye size={15} />}
              {revealed ? 'Masquer' : 'Afficher'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`Identifiant : ${displayId}\nMot de passe : ${password}`).catch(() => undefined);
                setCopied(true);
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </>
        )}
        <button className="btn btn-primary" type="button" onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}

function ChangeAccountPasswordModal({ profile, onClose }: {
  profile: Profile;
  onClose: () => void;
}) {
  if (profile.role === 'student') {
    return <StudentPasswordViewModal profile={profile} onClose={onClose} />;
  }
  return <ResetTeacherPasswordModal profile={profile} onClose={onClose} />;
}

function ResetTeacherPasswordModal({ profile, onClose }: {
  profile: Profile;
  onClose: () => void;
}) {
  const displayId = profile.identifiant ?? identifierOf(profile.email);
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedPassword, setSavedPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (): Promise<void> => {
    setError(null);
    const clean = newPassword.trim();
    if (clean.length < 4) {
      setError('4 caractères minimum.');
      return;
    }
    setBusy(true);
    const message = await setAccountPassword(profile, clean);
    setBusy(false);
    if (message) {
      setError(message);
      return;
    }
    setCopied(false);
    setSavedPassword(clean);
  };

  return (
    <Modal title={`Mot de passe · ${displayId}`} onClose={onClose}>
      <p className="modal-sub">{profile.full_name}</p>
      {savedPassword ? (
        <>
          <div className="form-success" role="status">Nouveau mot de passe enregistré.</div>
          <div className="cred-box" style={{ marginTop: 12 }}>
            <div><small>IDENTIFIANT</small><strong>{displayId}</strong></div>
            <div><small>NOUVEAU MOT DE PASSE</small><strong>{savedPassword}</strong></div>
          </div>
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(`Identifiant : ${displayId}\nMot de passe : ${savedPassword}`).catch(() => undefined);
                setCopied(true);
              }}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Copié' : 'Copier'}
            </button>
            <button className="btn btn-primary" type="button" onClick={onClose}>Terminé</button>
          </div>
        </>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <p className="modal-sub" style={{ marginBottom: 12 }}>
            L’ancien mot de passe reste chiffré et illisible. Définissez un nouveau mot de passe en cas d’oubli.
          </p>
          <Field label="Nouveau mot de passe">
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  spellCheck={false}
                  autoFocus
                  style={{ width: '100%', paddingRight: 38 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  style={{
                    position: 'absolute',
                    right: 4,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 28,
                    height: 28,
                    display: 'inline-grid',
                    placeItems: 'center',
                    color: 'var(--muted)',
                  }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => {
                  setNewPassword(generateUniquePassword());
                  setShowPassword(true);
                }}
              >
                <RefreshCw size={14} /> Générer
              </button>
            </div>
          </Field>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? '…' : 'Enregistrer'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
