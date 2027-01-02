import { Suspense, lazy, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ArrowLeftRight, BookOpen, Check, ChevronLeft, ChevronRight, Copy, Download, Eye, EyeOff, Lock, MoreHorizontal, Pencil, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import AppShell, { type NavEntry } from '@/AppShell';

const SettingsScreen = lazy(() => import('@/SettingsScreen'));
const Messenger = lazy(() => import('@/Messenger'));
const Mailbox = lazy(() => import('@/Mailbox'));
import UserAvatar from '@/components/UserAvatar';
import { GalleryImage } from '@/components/GalleryImage';
import { Badge, ConfirmDialog, EmptyState, Field, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';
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
  deleteWithTrash,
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
  subscribeClasses,
  type ContactChannel,
  type ContactRequest,
  type GalleryItem,
  type TrashEntry,
} from '@/lib/school';
import { formatDate, formatDateTime, identifierOf, type Announcement, type ClassInfo, type Profile, type StudentRequest, type Subject } from '@/types';
import {
  IconAccountId,
  IconChat,
  IconContactBook,
  IconGauge,
  IconGallery,
  IconInbox,
  IconMail,
  IconMegaphone,
  IconOpenBook,
  IconTrashRestore,
} from '@/icons';

export type Track = 'ecole' | 'renforcement';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue générale', icon: <IconGauge /> },
  { id: 'messenger', label: 'Messagerie', icon: <IconChat /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'accounts', label: 'Comptes', icon: <IconAccountId /> },
  { id: 'classes', label: 'Classes', icon: <IconOpenBook /> },
  { id: 'requests', label: 'Demandes', icon: <IconInbox /> },
  { id: 'announcements', label: 'Annonces', icon: <IconMegaphone /> },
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
  defaultClassId?: string;
  defaultTrack?: Track;
} | null;
type AssignState = { teacher: Profile } | null;
type SubjectState = { teacher: Profile } | null;
type RenameState = { profile: Profile } | null;
type PasswordResetState = { profile: Profile } | null;
type PlacementState = { profile: Profile } | null;

function levelLabelOf(level: number): string {
  if (level === 2) return 'Seconde';
  if (level === 1) return 'Première';
  if (level === 0) return 'Terminale';
  return `Niveau ${level}`;
}

export default function AdminApp({ profile }: { profile: Profile }) {
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const [focusedClassId, setFocusedClassId] = useState<string | null>(null);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    if (id === 'classes') setFocusedClassId(null);
    setNavTick((n) => n + 1);
  };
  const [students, setStudents] = useState<Profile[]>([]);
  const [teachers, setTeachers] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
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

      const [sts, tcsSnap, clsSnap, subList, annSnap, reqsSnap] = await Promise.all([
        fetchProfilesOfStudents(null),
        getDocs(query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(200))),
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchSubjects(),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'student_requests'), where('status', '==', 'pending'), limit(100))),
      ]);

      setStudents(sts);
      setSubjects(subList);
      setTeachers(
        tcsSnap.docs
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
          .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr')),
      );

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

  const screens: Record<string, ReactNode> = {
    overview: (
      <AdminOverview
        students={students}
        teachers={teachers}
        classes={classes}
        requests={requests}
        announcements={announcements}
        classNameOf={classNameOf}
        onNavigate={handleNavigate}
        onOpenClass={(classId) => {
          setFocusedClassId(classId);
          handleNavigate('classes');
        }}
        onNewAccount={() => setCreated({ identifiant: '', password: '', fullName: '' })}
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
    accounts: (
      <AccountsScreen
        students={students}
        teachers={teachers}
        classes={classes}
        classNameOf={classNameOf}
        onNew={() => setCreated({ identifiant: '', password: '', fullName: '' })}
        onAssign={(teacher) => setAssigning({ teacher })}
        onEditSubject={(teacher) => setEditingSubject({ teacher })}
        onEditPlacement={(student) => setEditingPlacement({ profile: student })}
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
        selectedClassId={focusedClassId}
        onSelectClass={setFocusedClassId}
        onClassLabelChange={setSubPage}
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

  if (active === 'settings') {
    return (
      <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
        <div key="settings" className="view-stage">
          <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
            <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
          </Suspense>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate} fullBleed={active === 'messenger'}>
      <div key={active} className={active === 'messenger' ? 'view-stage is-full' : 'view-stage'}>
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
  students,
  teachers,
  classes,
  requests,
  announcements,
  classNameOf,
  onNavigate,
  onOpenClass,
  onNewAccount,
}: {
  students: Profile[];
  teachers: Profile[];
  classes: ClassInfo[];
  requests: StudentRequest[];
  announcements: Announcement[];
  classNameOf: (id: string | null) => string;
  onNavigate: (tab: string) => void;
  onOpenClass: (classId: string) => void;
  onNewAccount: () => void;
}) {
  const courseStudentsCount = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementStudentsCount = students.filter((s) => s.track === 'renforcement').length;

  return (
    <>
      <PageHeader
        title="Vue générale"
        action={
          <button className="btn btn-primary" type="button" onClick={onNewAccount}>
            <Plus size={15} /> Nouveau compte
          </button>
        }
      />

      <KpiStrip
        items={[
          { label: 'Élèves en cours', value: courseStudentsCount },
          { label: 'Élèves en renforcement', value: reinforcementStudentsCount },
          { label: 'Professeurs', value: teachers.length },
          { label: 'Classes', value: classes.length },
          { label: 'Demandes', value: requests.length },
        ]}
      />

      <div className="workspace-grid">
        <div>
          <section className="panel">
            <div className="panel-head">
              <h2>Classes</h2>
              <button className="link" type="button" onClick={() => onNavigate('classes')}>
                Gérer
              </button>
            </div>
            {classes.length === 0 ? (
              <EmptyState icon={<IconAccountId size={24} />} title="Aucune classe" />
            ) : (
              classes.map((cls) => {
                const classStudents = students.filter((s) => s.class_id === cls.id);
                const courseCount = classStudents.filter((s) => s.track !== 'renforcement').length;
                const reinfCount = classStudents.filter((s) => s.track === 'renforcement').length;
                const total = classStudents.length;
                const coursePct = total > 0 ? (courseCount / total) * 100 : 0;
                const reinfPct = total > 0 ? (reinfCount / total) * 100 : 0;
                return (
                  <button
                    type="button"
                    className="row overview-class-row"
                    key={cls.id}
                    onClick={() => onOpenClass(cls.id)}
                  >
                    <div>
                      <strong>{cls.name}</strong>
                      <small>
                        {total === 0
                          ? 'Aucun élève'
                          : `${courseCount} en cours · ${reinfCount} en renforcement`}
                      </small>
                    </div>
                    <div className="overview-class-right">
                      {total > 0 && (
                        <div className="track-split-bar overview-mini-bar" aria-hidden="true">
                          <span className="track-split-course" style={{ width: `${coursePct}%` }} />
                          <span className="track-split-reinf" style={{ width: `${reinfPct}%` }} />
                        </div>
                      )}
                      <span className="mono-id">{total}</span>
                    </div>
                  </button>
                );
              })
            )}
          </section>

          {requests.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <h2>Demandes</h2>
                <button className="link" type="button" onClick={() => onNavigate('requests')}>
                  Traiter ({requests.length})
                </button>
              </div>
              {requests.slice(0, 4).map((req) => (
                <div className="row" key={req.id}>
                  <div>
                    <strong>{req.full_name}</strong>
                    <MetaLine items={[classNameOf(req.class_id), req.track === 'renforcement' ? 'Renforcement' : 'En cours', formatDate(req.created_at)]} />
                  </div>
                  <Badge tone="amber">En attente</Badge>
                </div>
              ))}
            </section>
          )}
        </div>

        <div>
          <section className="panel">
            <div className="panel-head">
              <h2>Annonces</h2>
              <button className="link" type="button" onClick={() => onNavigate('announcements')}>
                Gérer
              </button>
            </div>
            {announcements.length === 0 ? (
              <EmptyState icon={<IconMegaphone size={24} />} title="Aucune annonce" />
            ) : (
              announcements.slice(0, 4).map((item) => (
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
      </div>
    </>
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
        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Aperçu</th><th>Titre</th><th>Source</th><th>Position</th><th>État</th><th className="table-actions-col">Actions</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    {isMediaOrHttpUrl(item.image_url) ? (
                      <GalleryImage className="gallery-thumb" src={item.image_url} alt={item.title || 'Aperçu'} />
                    ) : (
                      <span className="muted">URL invalide</span>
                    )}
                  </td>
                  <td><strong>{item.title || '—'}</strong></td>
                  <td>
                    <Badge tone={item.image_url.startsWith('media:') ? 'blue' : 'gray'}>
                      {item.image_url.startsWith('media:') ? 'Interne' : 'Lien'}
                    </Badge>
                  </td>
                  <td><span className="mono-id">{item.position}</span></td>
                  <td>{item.active ? <Badge tone="green">Visible</Badge> : <Badge tone="gray">Masquée</Badge>}</td>
                  <td className="table-actions">
                    <button className="btn btn-small" type="button" onClick={() => openEdit(item)}>Modifier</button>
                    <button className="btn btn-small" type="button" onClick={() => toggleActive(item)}>{item.active ? 'Masquer' : 'Afficher'}</button>
                    {canDelete && (
                      <button className="btn btn-danger btn-small" type="button" onClick={() => setToTrash(item)}>Corbeille</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
  const [editing, setEditing] = useState<ContactChannel | null>(null);
  const [channelToTrash, setChannelToTrash] = useState<ContactChannel | null>(null);
  const [requestToDelete, setRequestToDelete] = useState<ContactRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (): Promise<void> => {
    const [ch, rq] = await Promise.all([fetchContactChannels(), fetchContactRequests()]);
    setChannels(ch);
    setRequestsList(rq);
  };

  useEffect(() => {
    void load();
  }, []);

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
      <PageHeader title="Contact" />
      <section className="panel">
        <h2>{editing ? 'Modifier le canal' : 'Ajouter un canal de contact'}</h2>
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
        <div className="table-actions">
          <button className="btn btn-primary" type="button" disabled={busy} onClick={save}>{busy ? '…' : editing ? 'Enregistrer' : 'Ajouter'}</button>
          {editing && <button className="btn" type="button" onClick={() => { setEditing(null); setLabel(''); setValue(''); }}>Annuler</button>}
        </div>
      </section>

      <div className="panel table-wrap">
        <div className="table-header">
          <h2>Canaux publiés</h2>
          <span>{channels?.length ?? 0}</span>
        </div>
        {channels === null ? <p className="muted" style={{ padding: 20 }}>Chargement…</p> : channels.length === 0 ? (
          <EmptyState icon={<IconContactBook size={24} />} title="Aucun canal" />
        ) : (
          <table>
            <thead><tr><th>Type</th><th>Libellé</th><th>Valeur</th><th>Ordre</th><th className="table-actions-col">Actions</th></tr></thead>
            <tbody>
              {channels.map((channel) => (
                <tr key={channel.id}>
                  <td>{KINDS.find((item) => item.value === channel.kind)?.label ?? 'Information'}</td>
                  <td><strong>{channel.label}</strong></td>
                  <td>{channel.value}</td>
                  <td><span className="mono-id">{channel.position}</span></td>
                  <td className="table-actions">
                    <button className="btn btn-small" type="button" onClick={() => {
                      setEditing(channel);
                      setKind(channel.kind);
                      setLabel(channel.label);
                      setValue(channel.value);
                      setPosition(String(channel.position));
                    }}>Modifier</button>
                    <button className="btn btn-danger btn-small" type="button" onClick={() => setChannelToTrash(channel)}>Corbeille</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel table-wrap">
        <div className="table-header">
          <h2>Messages reçus</h2>
          <span>{requestsList?.length ?? 0}</span>
        </div>
        {requestsList === null ? <p className="muted" style={{ padding: 20 }}>Chargement…</p> : requestsList.length === 0 ? (
          <EmptyState icon={<IconInbox size={24} />} title="Aucun message" />
        ) : (
          <table>
            <thead><tr><th>Expéditeur</th><th>Coordonnées</th><th>Message</th><th>Reçu le</th><th className="table-actions-col">Actions</th></tr></thead>
            <tbody>
              {requestsList.map((request) => (
                <tr key={request.id}>
                  <td><strong>{request.name}</strong></td>
                  <td><small>{request.email}{request.phone ? ` · ${request.phone}` : ''}</small></td>
                  <td className="message-cell">{request.message}</td>
                  <td>{formatDateTime(request.created_at)}</td>
                  <td className="table-actions">
                    <button className="btn btn-danger btn-small" type="button" onClick={() => setRequestToDelete(request)}>Supprimer</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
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
        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Élément</th><th>Type</th><th>Supprimé le</th><th className="table-actions-col">Actions</th></tr></thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={entry.id}>
                  <td><strong>{describe(entry)}</strong></td>
                  <td>{TABLE_LABEL[entry.table_name] ?? entry.table_name}</td>
                  <td>{formatDateTime(entry.deleted_at)}</td>
                  <td className="table-actions">
                    <button className="btn btn-primary btn-small" type="button" disabled={busy} onClick={() => restore(entry)}>Restaurer</button>
                    <button className="btn btn-danger btn-small" type="button" disabled={busy} onClick={() => setToPurge(entry)}>Purger</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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

/* =============== Comptes =============== */

function AccountsScreen({
  students,
  teachers,
  classes,
  classNameOf,
  onNew,
  onAssign,
  onEditSubject,
  onEditPlacement,
  onRename,
  onChangePassword,
  onUpdated,
}: {
  students: Profile[];
  teachers: Profile[];
  classes: ClassInfo[];
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onAssign: (teacher: Profile) => void;
  onEditSubject: (teacher: Profile) => void;
  onEditPlacement: (student: Profile) => void;
  onRename: (profile: Profile) => void;
  onChangePassword: (profile: Profile) => void;
  onUpdated: () => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [viewFilter, setViewFilter] = useState<'all' | 'ecole' | 'renforcement' | 'teachers'>('all');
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
        if (viewFilter === 'ecole' && itemTrack !== 'ecole') return false;
        if (viewFilter === 'renforcement' && itemTrack !== 'renforcement') return false;
        if (classFilter !== 'all' && item.class_id !== classFilter) return false;
        if (!q) return true;
        const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
        return item.full_name.toLowerCase().includes(q) || idCode.includes(q);
      }),
    [students, viewFilter, classFilter, q],
  );
  const filteredTeachers = useMemo(
    () =>
      teachers.filter((item) => {
        if (!q) return true;
        const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
        return item.full_name.toLowerCase().includes(q) || idCode.includes(q);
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

  const showStudents = viewFilter !== 'teachers';
  const showTeachers = viewFilter === 'all' || viewFilter === 'teachers';

  return (
    <>
      <PageHeader
        title="Comptes"
        action={
          <button className="btn btn-primary" type="button" onClick={onNew}>
            <Plus size={15} /> Nouveau compte
          </button>
        }
      />

      <div className="toolbar">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Rechercher…"
          label="Rechercher un compte"
        />
        <FilterTabs
          label="Filtrer les comptes"
          value={viewFilter}
          onChange={setViewFilter}
          options={[
            { id: 'all', label: 'Tous', count: students.length + teachers.length },
            { id: 'ecole', label: 'En cours', count: courseStudentsCount },
            { id: 'renforcement', label: 'Renforcement', count: reinforcementStudentsCount },
            { id: 'teachers', label: 'Professeurs', count: teachers.length },
          ]}
        />
        {showStudents && classes.length > 0 && (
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

      {showTeachers && (
        <div className="panel" ref={menuWrapRef} style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Professeurs</h2>
            <span>{filteredTeachers.length}</span>
          </div>
          {filteredTeachers.length === 0 ? (
            <EmptyState icon={<IconAccountId size={24} />} title="Aucun professeur" />
          ) : (
            <div className="teacher-raw-list">
              {filteredTeachers.map((item) => {
                const menuOpen = openMenuId === item.id;
                return (
                  <div className="teacher-raw-row" key={item.id}>
                    <span className="teacher-raw-name">{item.full_name}</span>
                    <div className="teacher-menu-anchor">
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Actions pour ${item.full_name}`}
                        aria-expanded={menuOpen}
                        onClick={() => setOpenMenuId((cur) => (cur === item.id ? null : item.id))}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menuOpen && (
                        <div className="action-menu" role="menu">
                          <button type="button" role="menuitem" onClick={() => { setOpenMenuId(null); onAssign(item); }}>
                            Affilier une classe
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {showStudents && (
        <div className="panel table-wrap">
          <div className="table-header">
            <h2>
              {viewFilter === 'renforcement'
                ? 'Élèves en renforcement'
                : viewFilter === 'ecole'
                  ? 'Élèves en cours'
                  : 'Élèves'}
            </h2>
            <span>{filteredStudents.length}</span>
          </div>
          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={<IconAccountId size={24} />}
              title={viewFilter === 'renforcement' ? 'Aucun élève en renforcement' : 'Aucun élève'}
            />
          ) : (
            <table>
              <thead><tr><th>Nom</th><th>Identifiant</th><th>Classe</th><th>Voie</th><th className="table-actions-col">Actions</th></tr></thead>
              <tbody>
                {filteredStudents.map((item) => (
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
                    <td className="table-actions">
                      <button className="btn btn-small" type="button" onClick={() => onEditPlacement(item)}>
                        <ArrowLeftRight size={13} /> Classe / Voie
                      </button>
                      <button className="btn btn-small" type="button" onClick={() => onRename(item)}><Pencil size={13} /> Nom</button>
                      <button className="btn btn-small" type="button" onClick={() => onChangePassword(item)}><Eye size={13} /> Voir mot de passe</button>
                      <button className="btn btn-danger btn-small" type="button" onClick={() => setToDelete(item)} aria-label={`Supprimer ${item.full_name}`}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer ce compte ?"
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
  selectedClassId,
  onSelectClass,
  onClassLabelChange,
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
  selectedClassId: string | null;
  onSelectClass: (id: string | null) => void;
  onClassLabelChange?: (label: string | null) => void;
  onNewStudentInClass: (classId: string, track: Track) => void;
  onEditPlacement: (student: Profile) => void;
  onRename: (profile: Profile) => void;
  onChangePassword: (profile: Profile) => void;
  onDeleted: () => void;
  onClassesChanged: () => void;
}) {
  const [selectedTrack, setSelectedTrack] = useState<Track | null>(null);
  const [openMenuClassId, setOpenMenuClassId] = useState<string | null>(null);
  const [creatingClass, setCreatingClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<number>(2);
  const [classError, setClassError] = useState<string | null>(null);
  const [classBusy, setClassBusy] = useState(false);
  const [deleteStep, setDeleteStep] = useState<{ cls: ClassInfo; stage: 'confirm' | 'password' } | null>(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [deleteClassError, setDeleteClassError] = useState<string | null>(null);
  const [deleteClassSuccess, setDeleteClassSuccess] = useState<string | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Profile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [teacherMap, setTeacherMap] = useState<Record<string, string[]>>({});
  const menuListRef = useRef<HTMLDivElement | null>(null);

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
    if (!openMenuClassId) return;
    const onPointer = (event: MouseEvent): void => {
      if (menuListRef.current && !menuListRef.current.contains(event.target as Node)) {
        setOpenMenuClassId(null);
      }
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenuClassId(null);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenuClassId]);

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
    setClassBusy(true);
    setClassError(null);
    setDeleteClassSuccess(null);
    try {
      const created = await createClassInDb(clean, newClassLevel);
      setCreatingClass(false);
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
            subtitle="Sélectionnez une classe pour ouvrir les voies Cours et Avancé."
            action={
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  setClassError(null);
                  setDeleteClassSuccess(null);
                  setNewClassName('');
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
                          {levelLabelOf(cls.level)} · {total} {total > 1 ? 'élèves' : 'élève'} ({cCount} cours, {rCount} avancé) · {teachersLabel}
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
            subtitle={`${levelLabelOf(activeClass.level)} · ${activeStudents.length} ${activeStudents.length > 1 ? 'élèves' : 'élève'} · ${
              (teacherMap[activeClass.id]?.length ?? 0) > 0
                ? `Prof. : ${teacherMap[activeClass.id].join(', ')}`
                : 'Aucun professeur attribué'
            }`}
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
            subtitle={`${levelLabelOf(activeClass.level)} · ${trackRoster.length} ${trackRoster.length > 1 ? 'élèves' : 'élève'} · ${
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

          <div className="panel table-wrap">
            <div className="table-header">
              <h2>Élèves · {activeTrackLabel}</h2>
              <span>{trackRoster.length}</span>
            </div>

            {trackRoster.length === 0 ? (
              <EmptyState
                icon={<IconAccountId size={24} />}
                title={`Aucun élève en ${activeTrackLabel} en ${activeClass.name}`}
              />
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Élève</th>
                    <th>Identifiant</th>
                    <th>Type</th>
                    <th className="table-actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {trackRoster.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="member-cell">
                          <UserAvatar profile={item} size={28} radius={6} />
                          <strong>{item.full_name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className="mono-id">{item.identifiant ?? identifierOf(item.email)}</span>
                      </td>
                      <td>
                        {item.track === 'renforcement' ? (
                          <Badge tone="amber">Avancé</Badge>
                        ) : (
                          <Badge tone="blue">Cours</Badge>
                        )}
                      </td>
                      <td className="table-actions">
                        <button className="btn btn-small" type="button" onClick={() => onEditPlacement(item)}>
                          <ArrowLeftRight size={13} /> Classe / Voie
                        </button>
                        <button className="btn btn-small" type="button" onClick={() => onRename(item)}>
                          <Pencil size={13} /> Nom
                        </button>
                        <button className="btn btn-small" type="button" onClick={() => onChangePassword(item)}>
                          <Eye size={13} /> Voir mot de passe
                        </button>
                        <button
                          className="btn btn-danger btn-small"
                          type="button"
                          onClick={() => setStudentToDelete(item)}
                          aria-label={`Supprimer ${item.full_name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {creatingClass && (
        <Modal title="Nouvelle classe" onClose={() => setCreatingClass(false)}>
          <form onSubmit={handleCreateClass}>
            <Field label="Nom de la classe">
              <input
                required
                value={newClassName}
                onChange={(event) => setNewClassName(event.target.value)}
                placeholder="Ex. Terminale S3"
                autoFocus
              />
            </Field>
            <Field label="Niveau">
              <div className="segment segment-3">
                <button type="button" className={newClassLevel === 2 ? 'on' : ''} onClick={() => setNewClassLevel(2)}>Seconde</button>
                <button type="button" className={newClassLevel === 1 ? 'on' : ''} onClick={() => setNewClassLevel(1)}>Première</button>
                <button type="button" className={newClassLevel === 0 ? 'on' : ''} onClick={() => setNewClassLevel(0)}>Terminale</button>
              </div>
            </Field>
            {classError && <div className="form-error">{classError}</div>}
            <div className="modal-actions">
              <button className="btn" type="button" onClick={() => setCreatingClass(false)} disabled={classBusy}>Annuler</button>
              <button className="btn btn-primary" type="submit" disabled={classBusy}>{classBusy ? 'Création…' : 'Créer'}</button>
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
        <div className="panel table-wrap">
          <table>
            <thead><tr><th>Nom proposé</th><th>Classe</th><th>Voie</th><th>Demande du</th><th className="table-actions-col">Actions</th></tr></thead>
            <tbody>
              {requests.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.full_name}</strong></td>
                  <td>{classNameOf(item.class_id)}</td>
                  <td>{item.track === 'renforcement' ? <Badge tone="amber">Renforcement</Badge> : <Badge tone="blue">École</Badge>}</td>
                  <td>{formatDate(item.created_at)}</td>
                  <td className="table-actions">
                    <button className="btn btn-primary btn-small" type="button" disabled={busy} onClick={() => setConfirming({ mode: 'approve', request: item })}>
                      Accepter
                    </button>
                    <button className="btn btn-danger btn-small" type="button" disabled={busy} onClick={() => setConfirming({ mode: 'reject', request: item })}>
                      Refuser
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
            <span>{levelLabelOf(level)}</span>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (): Promise<void> => {
    const clean = draft.trim().replace(/\s+/g, ' ');
    if (clean.length < 2) {
      setError('Nom trop court.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await createSubjectInDb(clean);
      onSubjectAdded(saved);
      onChange(saved.name);
      setDraft('');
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
            setAdding((cur) => !cur);
          }}
        >
          <Plus size={14} />
          <span>Ajouter une matière</span>
        </button>
      </div>

      {adding && (
        <div className="subject-inline-create">
          <input
            value={draft}
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void create();
              }
            }}
            placeholder="Ex. Mathématiques, Physique-Chimie…"
            aria-label="Nouvelle matière"
          />
          <button
            type="button"
            className="btn btn-primary btn-small"
            disabled={busy || draft.trim().length < 2}
            onClick={() => void create()}
          >
            {busy ? '…' : 'Ajouter'}
          </button>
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
  const [role, setRole] = useState<'student' | 'teacher'>('student');
  const [track, setTrack] = useState<Track>('ecole');
  const [classId, setClassId] = useState('');
  const [subject, setSubject] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setFirstName('');
      setLastName('');
      setFullName('');
      setInitialPassword(generateUniquePassword());
      setRole('student');
      setTrack(defaultTrack ?? 'ecole');
      setClassId(defaultClassId ?? '');
      setSubject('');
      setError(null);
    }
  }, [open, defaultClassId, defaultTrack]);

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
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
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
    } catch {
      setError('L’annonce n’a pas pu être publiée.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Annonces" />
      <section className="panel">
        <h2>Nouvelle annonce</h2>
        <form onSubmit={submit}>
          <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Objet de l’annonce…" /></Field>
          <Field label="Message"><textarea required rows={4} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Contenu de l’annonce…" /></Field>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </form>
      </section>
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
