import { h, replaceContent } from '../core/dom.js';
import { extractFriendlyError } from '../core/errors.js';
import {
  Check,
  ChevronLeft,
  Copy,
  Download,
  HelpCircle,
  IconAccountId,
  IconBell,
  IconChat,
  IconContactBook,
  IconDashboardSquares,
  IconGallery,
  IconMail,
  IconMegaphone,
  IconTrashRestore,
  IconUsers,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserPlus,
} from '../core/icons.js';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  FIRESTORE_EPOCH,
  getDocs,
  handleFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  timestampToIso,
  updateDoc,
  where,
  writeBatch,
} from '../lib/firebase.js';
import {
  createSchoolAccountInDb,
  DEFAULT_STUDENT_PASSWORD,
  generateUniquePassword,
  getStudentPassword,
  setAccountPassword,
} from '../lib/auth.js';
import { downloadClassRosterPdf } from '../lib/classPdf.js';
import { fetchMailStatsForUser } from '../lib/mail.js';
import {
  createClassInDb,
  createSubjectInDb,
  deleteClassFromDb,
  deleteSchoolAccount,
  deleteWithTrash,
  fetchContactChannels,
  fetchContactRequests,
  fetchGalleryAdmin,
  fetchSubjects,
  fetchTrash,
  purgeObsoleteAccounts,
  purgeTrashEntry,
  restoreFromTrash,
} from '../lib/school.js';
import { getSettingsState, subscribeSettings } from '../lib/settings.js';
import { isSafeHttpUrl, isSafeMediaUrl, uploadSchoolFile } from '../lib/storage.js';
import { displayIdentifier, formatDate, formatDateTime, identifierOf, roleLabel } from '../lib/types.js';
import {
  Badge,
  EmptyState,
  Field,
  FilterTabs,
  KpiStrip,
  MetaLine,
  openConfirmDialog,
  openModal,
  PageHeader,
  SearchBar,
  UserAvatar,
} from '../components/ui.js';
import { AppShell } from './appShell.js';
import { createMailboxView } from './mailboxView.js';
import { createMessengerView } from './messengerView.js';
import { createSettingsView } from './settingsView.js';

function nextAccountSequence(list, prefix) {
  const taken = new Set(list.map((u) => (u.identifiant ?? identifierOf(u.email)).toUpperCase()));
  let n = 1;
  while (taken.has(`${prefix}-${String(n).padStart(3, '0')}`)) n += 1;
  return `${prefix}-${String(n).padStart(3, '0')}`;
}

function levelLabelOf(level) {
  switch (level) {
    case 2:
      return 'Seconde';
    case 1:
      return 'Première';
    default:
      return 'Terminale';
  }
}

const CHANNEL_KINDS = [
  { id: 'telephone', label: 'Téléphone' },
  { id: 'email', label: 'E-mail' },
  { id: 'adresse', label: 'Adresse' },
  { id: 'horaires', label: 'Horaires' },
  { id: 'autre', label: 'Autre information' },
];

function copyTextFallback(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).catch(() => {});
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    /* ignore */
  }
  ta.remove();
  return Promise.resolve();
}

function renderTrackChoiceCards({ value, onChange }) {
  const options = [
    { id: 'course', title: 'En cours', desc: 'Suivi classique des séances de cours.' },
    { id: 'reinforcement', title: 'En renforcement', desc: 'Séances de soutien et de remise à niveau.' },
  ];
  return h(
    'div',
    { className: 'track-choice-grid', role: 'radiogroup', 'aria-label': 'Voie de l’élève' },
    ...options.map((opt) => {
      const selected = value === opt.id;
      return h(
        'button',
        {
          type: 'button',
          role: 'radio',
          'aria-checked': selected ? 'true' : 'false',
          className: selected ? 'track-choice-card on' : 'track-choice-card',
          onClick: () => onChange(opt.id),
        },
        h(
          'div',
          { className: 'track-choice-top' },
          h('strong', null, opt.title),
          selected ? Check({ size: 15 }) : null,
        ),
        h('small', null, opt.desc),
      );
    }),
  );
}

function renderClassGridPicker({ classes, countByClass, multiple = false, selectedId = null, selectedIds = [], onToggle }) {
  const levels = [2, 1, 0];
  const groups = levels
    .map((lvl) => ({
      level: lvl,
      label: levelLabelOf(lvl),
      items: classes.filter((c) => c.level === lvl),
    }))
    .filter((g) => g.items.length > 0);

  return h(
    'div',
    { className: 'class-picker-groups' },
    ...groups.map((g) =>
      h(
        'div',
        { className: 'class-level-group' },
        h(
          'div',
          { className: 'class-level-heading' },
          h('span', null, g.label),
          h('span', null, `${g.items.length} classe${g.items.length > 1 ? 's' : ''}`),
        ),
        h(
          'div',
          { className: 'class-picker-grid' },
          ...g.items.map((c) => {
            const on = multiple ? selectedIds.includes(c.id) : selectedId === c.id;
            const total = countByClass.get(c.id) ?? 0;
            return h(
              'button',
              {
                type: 'button',
                className: on ? 'class-tile on' : 'class-tile',
                'aria-pressed': on ? 'true' : 'false',
                onClick: () => onToggle(c.id),
              },
              h(
                'div',
                { className: 'class-tile-head' },
                h('strong', null, c.name),
                on ? Check({ size: 15 }) : null,
              ),
              h('small', null, `${total} élève${total > 1 ? 's' : ''}`),
            );
          }),
        ),
      ),
    ),
  );
}

function createSubjectPicker({ subjects, value, onSelect, onCreatedSubject }) {
  const container = h('div', { className: 'subject-picker' });
  let adding = false;
  let newName = '';
  let busy = false;
  let err = null;

  const render = () => {
    const tiles = subjects.map((sub) => {
      const selected = value.trim().toLowerCase() === sub.name.trim().toLowerCase();
      return h(
        'button',
        {
          type: 'button',
          className: selected ? 'subject-tile on' : 'subject-tile',
          onClick: () => {
            err = null;
            onSelect(sub.name);
            render();
          },
        },
        selected ? Check({ size: 14 }) : null,
        h('span', null, sub.name),
      );
    });

    const addBtn = h(
      'button',
      {
        type: 'button',
        className: 'subject-tile subject-add-tile',
        onClick: () => {
          adding = true;
          err = null;
          render();
        },
      },
      Plus({ size: 14 }),
      h('span', null, 'Ajouter une matière'),
    );

    const inlineWrap = adding
      ? h(
          'div',
          { className: 'subject-inline-create' },
          h('input', {
            value: newName,
            placeholder: 'Ex. Informatique, Anglais…',
            maxLength: 60,
            onInput: (e) => {
              newName = e.currentTarget.value;
            },
            onKeyDown: async (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                await doCreate();
              }
            },
          }),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary btn-small',
              disabled: busy,
              onClick: doCreate,
            },
            busy ? '…' : 'Ajouter',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-small',
              onClick: () => {
                adding = false;
                newName = '';
                err = null;
                render();
              },
            },
            'Annuler',
          ),
        )
      : null;

    replaceContent(
      container,
      h('div', { className: 'subject-grid' }, ...tiles, !adding ? addBtn : null),
      inlineWrap,
      err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
    );
  };

  async function doCreate() {
    const clean = newName.trim();
    if (!clean) {
      err = 'Indiquez le nom de la matière.';
      render();
      return;
    }
    busy = true;
    err = null;
    render();
    try {
      const created = await createSubjectInDb(clean);
      onCreatedSubject(created);
      onSelect(created.name);
      adding = false;
      newName = '';
    } catch {
      err = 'La matière n’a pas pu être créée.';
    } finally {
      busy = false;
      render();
    }
  }

  render();
  return container;
}

export function createAdminView({ profile }) {
  let currentProfile = profile;
  let activeTab = 'overview';
  let subPage = null;

  let classes = [];
  let teachers = [];
  let students = [];
  let subjects = [];
  let announcements = [];
  let requests = [];
  let gallery = [];
  let channels = [];
  let contactRequests = [];
  let trash = [];
  let assignments = new Map();
  let mailStats = { received: 0, sent: 0, unread: 0 };

  let loading = true;
  let refreshNonce = 0;

  let accountsRole = 'student';
  let accountsClassFilter = 'all';
  let accountsQuery = '';
  let accountsOpenMenuId = null;

  let selectedClassId = '';
  let classSearchQuery = '';
  let classDownloadMenuOpen = false;
  let multiExportClassIds = new Set();

  let mailResetToken = 0;
  let activeCtrl = null;
  let activeCtrlKind = null;
  let activeCtrlKey = '';

  const root = h('div');

  let settingsState = getSettingsState();
  const unsubSettings = subscribeSettings((next) => {
    settingsState = next;
    if (activeTab === 'announcements') render();
  });

  const handleGlobalMouseDown = (e) => {
    if (accountsOpenMenuId) {
      const t = e.target;
      if (!(t instanceof Element) || !t.closest('.teacher-menu-anchor')) {
        accountsOpenMenuId = null;
        render();
      }
    }
    if (classDownloadMenuOpen) {
      const t = e.target;
      if (!(t instanceof Element) || !t.closest('.class-download-anchor')) {
        classDownloadMenuOpen = false;
        render();
      }
    }
  };
  const handleGlobalKeyDown = (e) => {
    if (e.key === 'Escape') {
      let changed = false;
      if (accountsOpenMenuId) {
        accountsOpenMenuId = null;
        changed = true;
      }
      if (classDownloadMenuOpen) {
        classDownloadMenuOpen = false;
        changed = true;
      }
      if (changed) render();
    }
  };
  document.addEventListener('mousedown', handleGlobalMouseDown);
  document.addEventListener('keydown', handleGlobalKeyDown);

  let unsubClasses = null;
  let unsubStudents = null;
  let unsubTeachers = null;

  const stopRealtime = () => {
    unsubClasses?.();
    unsubStudents?.();
    unsubTeachers?.();
    unsubClasses = null;
    unsubStudents = null;
    unsubTeachers = null;
  };

  function setupRealtimeListeners() {
    stopRealtime();
    unsubClasses = onSnapshot(
      query(collection(db, 'classes'), where('level', '>=', 0), limit(50)),
      (snap) => {
        classes = snap.docs
          .map((d) => ({
            id: d.id,
            name: String(d.data().name ?? ''),
            level: Number(d.data().level ?? 0),
          }))
          .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr'));
        render();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'classes');
      },
    );

    unsubStudents = onSnapshot(
      query(collection(db, 'profiles'), where('role', '==', 'student'), limit(300)),
      (snap) => {
        students = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              full_name: String(data.full_name ?? ''),
              email: String(data.email ?? ''),
              identifiant: typeof data.identifiant === 'string' ? data.identifiant : undefined,
              role: 'student',
              class_id: data.class_id ?? null,
              track: data.track ?? null,
              can_add_reinforcement: data.can_add_reinforcement === true,
              avatar: typeof data.avatar === 'string' ? data.avatar : null,
            };
          })
          .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
        render();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'profiles');
      },
    );

    unsubTeachers = onSnapshot(
      query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(200)),
      (snap) => {
        teachers = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              full_name: String(data.full_name ?? ''),
              email: String(data.email ?? ''),
              identifiant: typeof data.identifiant === 'string' ? data.identifiant : undefined,
              role: 'teacher',
              class_id: null,
              track: null,
              can_add_reinforcement: false,
              avatar: typeof data.avatar === 'string' ? data.avatar : null,
              subject: typeof data.subject === 'string' ? data.subject : null,
            };
          })
          .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
        render();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'profiles');
      },
    );
  }

  async function loadAll() {
    try {
      await purgeObsoleteAccounts();
      const [
        classesSnap,
        profilesSnap,
        assignSnap,
        annSnap,
        reqSnap,
        galRows,
        chanRows,
        creqRows,
        trashRows,
        subjectRows,
        stats,
      ] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        getDocs(query(collection(db, 'profiles'), where('role', 'in', ['teacher', 'student']), limit(300))),
        getDocs(query(collection(db, 'teacher_class_assignments'), where('teacher_id', '!=', ''), limit(300))),
        getDocs(
          query(
            collection(db, 'announcements'),
            where('created_at', '>=', FIRESTORE_EPOCH),
            orderBy('created_at', 'desc'),
            limit(100),
          ),
        ),
        getDocs(
          query(
            collection(db, 'student_requests'),
            where('created_at', '>=', FIRESTORE_EPOCH),
            orderBy('created_at', 'desc'),
            limit(100),
          ),
        ),
        fetchGalleryAdmin(),
        fetchContactChannels(),
        fetchContactRequests(),
        fetchTrash(),
        fetchSubjects(),
        fetchMailStatsForUser(currentProfile),
      ]);

      classes = classesSnap.docs
        .map((d) => ({
          id: d.id,
          name: String(d.data().name ?? ''),
          level: Number(d.data().level ?? 0),
        }))
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr'));

      const allUsers = profilesSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          full_name: String(data.full_name ?? ''),
          email: String(data.email ?? ''),
          identifiant: typeof data.identifiant === 'string' ? data.identifiant : undefined,
          role: data.role,
          class_id: data.class_id ?? null,
          track: data.track ?? null,
          can_add_reinforcement: data.can_add_reinforcement === true,
          avatar: typeof data.avatar === 'string' ? data.avatar : null,
          subject: typeof data.subject === 'string' ? data.subject : null,
        };
      });

      teachers = allUsers
        .filter((u) => u.role === 'teacher')
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
      students = allUsers
        .filter((u) => u.role === 'student')
        .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));

      const nextMap = new Map();
      for (const d of assignSnap.docs) {
        const tid = String(d.data().teacher_id ?? '');
        const cid = String(d.data().class_id ?? '');
        if (!tid || !cid) continue;
        nextMap.set(tid, [...(nextMap.get(tid) ?? []), cid]);
      }
      assignments = nextMap;

      announcements = annSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          class_id: data.class_id ?? null,
          target_role: data.target_role ?? null,
          created_at: timestampToIso(data.created_at),
        };
      });

      requests = reqSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          full_name: String(data.full_name ?? ''),
          class_id: String(data.class_id ?? ''),
          track: data.track === 'reinforcement' ? 'reinforcement' : 'course',
          created_at: timestampToIso(data.created_at),
        };
      });

      gallery = galRows;
      channels = chanRows;
      contactRequests = creqRows;
      trash = trashRows;
      subjects = subjectRows;
      mailStats = stats;
    } finally {
      loading = false;
      refreshNonce += 1;
      render();
    }
  }

  function showCredentialsModal({ fullName, identifiant, password, role }) {
    let copiedId = false;
    let copiedPw = false;
    openModal({
      title: 'Compte créé',
      render: (close) => {
        const box = h('div');
        const paint = () => {
          replaceContent(
            box,
            h(
              'p',
              { className: 'modal-sub' },
              'Communiquez ces deux informations à ',
              h('strong', null, fullName),
              '.',
            ),
            h(
              'div',
              { className: 'cred-box' },
              h('div', null, h('small', null, 'Identifiant'), h('strong', null, identifiant)),
              h('div', null, h('small', null, 'Mot de passe'), h('strong', null, password)),
            ),
            h(
              'p',
              { className: 'modal-sub', style: { fontSize: '12px', marginTop: '8px' } },
              role === 'student'
                ? `Mot de passe standard : ${DEFAULT_STUDENT_PASSWORD}. L’élève peut le modifier depuis Paramètres → Sécurité.`
                : 'Le professeur pourra changer ce mot de passe dans Paramètres.',
            ),
            h(
              'div',
              { className: 'modal-actions', style: { flexWrap: 'wrap', gap: '8px' } },
              h(
                'button',
                {
                  type: 'button',
                  className: 'btn',
                  onClick: () => {
                    void copyTextFallback(identifiant).then(() => {
                      copiedId = true;
                      paint();
                      setTimeout(() => {
                        copiedId = false;
                        if (box.isConnected) paint();
                      }, 1800);
                    });
                  },
                },
                copiedId ? Check({ size: 14 }) : Copy({ size: 14 }),
                copiedId ? ' Identifiant copié' : ' Copier l’identifiant',
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'btn',
                  onClick: () => {
                    void copyTextFallback(password).then(() => {
                      copiedPw = true;
                      paint();
                      setTimeout(() => {
                        copiedPw = false;
                        if (box.isConnected) paint();
                      }, 1800);
                    });
                  },
                },
                copiedPw ? Check({ size: 14 }) : Copy({ size: 14 }),
                copiedPw ? ' Mot de passe copié' : ' Copier le mot de passe',
              ),
              h('button', { type: 'button', className: 'btn btn-primary', onClick: close }, 'Terminer'),
            ),
          );
        };
        paint();
        return box;
      },
    });
  }

  function openCreateAccountModal({ initialRole = 'student', defaultClassId = null, defaultTrack = 'course' } = {}) {
    openModal({
      title: initialRole === 'teacher' ? 'Nouveau professeur' : 'Nouveau compte',
      wide: true,
      render: (close) => {
        let role = initialRole;
        let step = 0;
        let fullName = '';
        let classId = defaultClassId ?? classes[0]?.id ?? '';
        let track = defaultTrack ?? 'course';
        let assigned = [];
        let subject = '';
        let manualId = '';
        let manualPw = generateUniquePassword(8);
        let busy = false;
        let err = null;

        const countByClass = new Map();
        for (const s of students) {
          if (s.class_id) countByClass.set(s.class_id, (countByClass.get(s.class_id) ?? 0) + 1);
        }

        const stepLabels = () =>
          role === 'teacher'
            ? ['Rôle', 'Nom & identifiants', 'Matière & classes']
            : ['Rôle', 'Nom', 'Classe et voie'];

        const wrap = h('div');

        const draw = () => {
          const labels = stepLabels();
          const suggested = nextAccountSequence(role === 'teacher' ? teachers : students, role === 'teacher' ? 'PROF' : 'ETU');
          const effectiveId = role === 'teacher' ? (manualId.trim().toUpperCase() || suggested) : suggested;

          const dots = h(
            'div',
            { className: 'steps' },
            ...labels.map((lbl, i) =>
              h('span', {
                className: `step-dot ${i < step ? 'on' : ''} ${i === step ? 'now' : ''}`,
                title: lbl,
              }),
            ),
            h('span', { className: 'step-label' }, labels[step]),
          );

          let bodyNode = null;
          if (step === 0) {
            bodyNode = h(
              'div',
              null,
              h('p', { className: 'modal-sub' }, 'Quel type de compte voulez-vous créer ?'),
              h(
                'div',
                { className: 'option-list' },
                ...[
                  ['student', 'Élève', 'Accède aux exercices, cours, rendus, vidéos et annonces de sa classe.'],
                  ['teacher', 'Professeur', 'Publie exercices, cours, vidéos et corrige les rendus de ses classes.'],
                ].map(([r, lbl, desc]) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      className: role === r ? 'option-row on' : 'option-row',
                      onClick: () => {
                        role = r;
                        if (r === 'teacher' && !manualPw) manualPw = generateUniquePassword(8);
                        draw();
                      },
                    },
                    h('div', null, h('strong', null, lbl), h('small', null, desc)),
                    role === r ? Check({ size: 16 }) : null,
                  ),
                ),
              ),
              h(
                'div',
                { className: 'modal-actions' },
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-primary',
                    onClick: () => {
                      err = null;
                      step = 1;
                      draw();
                    },
                  },
                  'Continuer',
                ),
              ),
            );
          } else if (step === 1) {
            const nameInput = h('input', {
              required: true,
              value: fullName,
              maxLength: 120,
              placeholder: role === 'teacher' ? 'Nom du professeur…' : 'Prénom et nom de l’élève…',
              onInput: (e) => {
                fullName = e.currentTarget.value;
              },
            });

            bodyNode = h(
              'form',
              {
                onSubmit: (e) => {
                  e.preventDefault();
                  if (!fullName.trim()) {
                    err = 'Indiquez le nom complet.';
                    draw();
                    return;
                  }
                  if (role === 'teacher' && manualPw.trim().length < 4) {
                    err = 'Le mot de passe doit comporter au moins 4 caractères.';
                    draw();
                    return;
                  }
                  err = null;
                  step = 2;
                  draw();
                },
              },
              Field({ label: 'Nom complet', control: nameInput }),
              role === 'teacher'
                ? h(
                    'div',
                    { className: 'form-grid' },
                    Field({
                      label: 'Identifiant',
                      hint: `laisser vide = ${suggested}`,
                      control: h('input', {
                        value: manualId,
                        maxLength: 32,
                        placeholder: suggested,
                        onInput: (e) => {
                          manualId = e.currentTarget.value.toUpperCase();
                        },
                      }),
                    }),
                    Field({
                      label: 'Mot de passe',
                      hint: 'unique généré',
                      control: h(
                        'div',
                        { style: { display: 'flex', gap: '6px' } },
                        h('input', {
                          required: true,
                          minLength: 4,
                          maxLength: 40,
                          value: manualPw,
                          onInput: (e) => {
                            manualPw = e.currentTarget.value;
                          },
                        }),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn',
                            title: 'Générer un nouveau mot de passe unique',
                            onClick: () => {
                              manualPw = generateUniquePassword(8);
                              draw();
                            },
                          },
                          RefreshCw({ size: 14 }),
                        ),
                      ),
                    }),
                  )
                : null,
              h(
                'div',
                { className: 'note-box' },
                role === 'student'
                  ? h(
                      'span',
                      null,
                      'Identifiant attribué : ',
                      h('strong', { className: 'mono-id' }, suggested),
                      ' · Mot de passe standard : ',
                      h('strong', { className: 'mono-id' }, DEFAULT_STUDENT_PASSWORD),
                    )
                  : h(
                      'span',
                      null,
                      'Identifiant retenu : ',
                      h('strong', { className: 'mono-id' }, effectiveId),
                      ' · Mot de passe unique à communiquer au professeur.',
                    ),
              ),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn',
                    onClick: () => {
                      err = null;
                      step = 0;
                      draw();
                    },
                  },
                  'Retour',
                ),
                h('button', { type: 'submit', className: 'btn btn-primary' }, 'Continuer'),
              ),
            );
          } else {
            const handleCreate = async (e) => {
              e.preventDefault();
              if (role === 'student' && !classId) {
                err = 'Choisissez une classe pour cet élève.';
                draw();
                return;
              }
              busy = true;
              err = null;
              draw();
              const identifiant = role === 'teacher' ? (manualId.trim().toUpperCase() || suggested) : suggested;
              const password = role === 'student' ? DEFAULT_STUDENT_PASSWORD : (manualPw.trim() || generateUniquePassword(8));
              try {
                await createSchoolAccountInDb({
                  fullName: fullName.trim(),
                  identifiant,
                  password,
                  role,
                  classId: role === 'student' ? classId : null,
                  track: role === 'student' ? track : null,
                  subject: role === 'teacher' ? (subject.trim() || null) : null,
                });
                if (role === 'teacher' && assigned.length > 0) {
                  const cleanTid = identifiant.toLowerCase();
                  const batch = writeBatch(db);
                  for (const cid of assigned) {
                    const ref = doc(collection(db, 'teacher_class_assignments'));
                    batch.set(ref, { teacher_id: cleanTid, class_id: cid });
                  }
                  await batch.commit();
                }
                close();
                await loadAll();
                showCredentialsModal({ fullName: fullName.trim(), identifiant, password, role });
              } catch (ex) {
                err = extractFriendlyError(ex, 'Le compte n’a pas pu être créé.');
                busy = false;
                draw();
              }
            };

            const selectedCls = classes.find((c) => c.id === classId);

            bodyNode = h(
              'form',
              { onSubmit: handleCreate },
              role === 'student'
                ? h(
                    'div',
                    null,
                    Field({
                      label: 'Classe de l’élève',
                      control: renderClassGridPicker({
                        classes,
                        countByClass,
                        multiple: false,
                        selectedId: classId,
                        onToggle: (cid) => {
                          classId = cid;
                          draw();
                        },
                      }),
                    }),
                    Field({
                      label: 'Voie',
                      control: renderTrackChoiceCards({
                        value: track,
                        onChange: (nextTrack) => {
                          track = nextTrack;
                          draw();
                        },
                      }),
                    }),
                    selectedCls
                      ? h(
                          'div',
                          { className: 'selection-summary', style: { marginBottom: '12px' } },
                          h('span', null, 'Inscription prévue :'),
                          h('strong', null, `${selectedCls.name} · ${track === 'reinforcement' ? 'En renforcement' : 'En cours'}`),
                        )
                      : null,
                  )
                : h(
                    'div',
                    null,
                    Field({
                      label: 'Matière enseignée',
                      hint: 'facultatif · sélectionnez ou créez',
                      control: createSubjectPicker({
                        subjects,
                        value: subject,
                        onSelect: (name) => {
                          subject = name;
                        },
                        onCreatedSubject: (created) => {
                          if (!subjects.some((s) => s.id === created.id)) {
                            subjects = [...subjects, created].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
                          }
                        },
                      }),
                    }),
                    h('p', { className: 'modal-sub' }, 'Sélectionnez les classes suivies par ce professeur :'),
                    renderClassGridPicker({
                      classes,
                      countByClass,
                      multiple: true,
                      selectedIds: assigned,
                      onToggle: (cid) => {
                        assigned = assigned.includes(cid) ? assigned.filter((x) => x !== cid) : [...assigned, cid];
                        draw();
                      },
                    }),
                  ),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn',
                    onClick: () => {
                      err = null;
                      step = 1;
                      draw();
                    },
                  },
                  'Retour',
                ),
                h(
                  'button',
                  { type: 'submit', className: 'btn btn-primary', disabled: busy },
                  busy ? 'Création…' : 'Créer le compte',
                ),
              ),
            );
          }

          replaceContent(wrap, dots, bodyNode);
        };

        draw();
        return wrap;
      },
    });
  }

  function openAssignClassesModal(teacher) {
    openModal({
      title: `Classes · ${teacher.full_name}`,
      render: (close) => {
        let picked = new Set(assignments.get(teacher.id) ?? []);
        let busy = false;
        let err = null;
        const countByClass = new Map();
        for (const s of students) {
          if (s.class_id) countByClass.set(s.class_id, (countByClass.get(s.class_id) ?? 0) + 1);
        }
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            h(
              'form',
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  busy = true;
                  err = null;
                  paint();
                  try {
                    const existing = await getDocs(
                      query(collection(db, 'teacher_class_assignments'), where('teacher_id', '==', teacher.id), limit(50)),
                    );
                    const batch = writeBatch(db);
                    for (const d of existing.docs) batch.delete(d.ref);
                    for (const cid of picked) {
                      batch.set(doc(collection(db, 'teacher_class_assignments')), {
                        teacher_id: teacher.id,
                        class_id: cid,
                      });
                    }
                    await batch.commit();
                    close();
                    await loadAll();
                  } catch {
                    err = 'Les affectations n’ont pas pu être enregistrées.';
                    busy = false;
                    paint();
                  }
                },
              },
              h('p', { className: 'modal-sub' }, 'Sélectionnez les classes que ce professeur suit.'),
              renderClassGridPicker({
                classes,
                countByClass,
                multiple: true,
                selectedIds: Array.from(picked),
                onToggle: (cid) => {
                  if (picked.has(cid)) picked.delete(cid);
                  else picked.add(cid);
                  paint();
                },
              }),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Enregistrer'),
              ),
            ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function openEditTeacherSubjectModal(teacher) {
    openModal({
      title: `Matière · ${teacher.full_name}`,
      render: (close) => {
        let subject = teacher.subject ?? '';
        let busy = false;
        let err = null;
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            h(
              'form',
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  busy = true;
                  err = null;
                  paint();
                  try {
                    await updateDoc(doc(db, 'profiles', teacher.id), {
                      subject: subject.trim() || null,
                      updated_at: serverTimestamp(),
                    });
                    close();
                    await loadAll();
                  } catch {
                    err = 'La matière n’a pas pu être enregistrée.';
                    busy = false;
                    paint();
                  }
                },
              },
              Field({
                label: 'Matière enseignée',
                hint: 'sélectionnez ou créez',
                control: createSubjectPicker({
                  subjects,
                  value: subject,
                  onSelect: (name) => {
                    subject = name;
                  },
                  onCreatedSubject: (created) => {
                    if (!subjects.some((s) => s.id === created.id)) {
                      subjects = [...subjects, created].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
                    }
                  },
                }),
              }),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                subject.trim()
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'btn btn-ghost',
                        disabled: busy,
                        onClick: async () => {
                          busy = true;
                          await updateDoc(doc(db, 'profiles', teacher.id), {
                            subject: null,
                            updated_at: serverTimestamp(),
                          });
                          close();
                          await loadAll();
                        },
                      },
                      'Retirer',
                    )
                  : null,
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Enregistrer'),
              ),
            ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function openEditStudentPlacementModal(student) {
    openModal({
      title: `Classe & voie · ${student.full_name}`,
      render: (close) => {
        let classId = student.class_id ?? classes[0]?.id ?? '';
        let track = student.track ?? 'course';
        let busy = false;
        let err = null;
        const countByClass = new Map();
        for (const s of students) {
          if (s.class_id) countByClass.set(s.class_id, (countByClass.get(s.class_id) ?? 0) + 1);
        }
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            h(
              'form',
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  if (!classId) {
                    err = 'Choisissez une classe.';
                    paint();
                    return;
                  }
                  busy = true;
                  err = null;
                  paint();
                  try {
                    await updateDoc(doc(db, 'profiles', student.id), {
                      class_id: classId,
                      track,
                      updated_at: serverTimestamp(),
                    });
                    close();
                    await loadAll();
                  } catch {
                    err = 'La mise à jour a échoué.';
                    busy = false;
                    paint();
                  }
                },
              },
              Field({
                label: 'Classe',
                control: renderClassGridPicker({
                  classes,
                  countByClass,
                  multiple: false,
                  selectedId: classId,
                  onToggle: (cid) => {
                    classId = cid;
                    paint();
                  },
                }),
              }),
              Field({
                label: 'Voie',
                control: renderTrackChoiceCards({
                  value: track,
                  onChange: (nextTrack) => {
                    track = nextTrack;
                    paint();
                  },
                }),
              }),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Enregistrer'),
              ),
            ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function openRenameModal(target) {
    openModal({
      title: `Renommer · ${displayIdentifier(target)}`,
      render: (close) => {
        let name = target.full_name;
        let busy = false;
        let err = null;
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            h(
              'form',
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  const clean = name.trim();
                  if (!clean) {
                    err = 'Indiquez un nom.';
                    paint();
                    return;
                  }
                  busy = true;
                  err = null;
                  paint();
                  try {
                    await updateDoc(doc(db, 'profiles', target.id), {
                      full_name: clean,
                      updated_at: serverTimestamp(),
                    });
                    close();
                    await loadAll();
                  } catch {
                    err = 'Le nom n’a pas pu être modifié.';
                    busy = false;
                    paint();
                  }
                },
              },
              Field({
                label: 'Nom complet',
                control: h('input', {
                  required: true,
                  maxLength: 120,
                  value: name,
                  onInput: (e) => {
                    name = e.currentTarget.value;
                  },
                }),
              }),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Enregistrer'),
              ),
            ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function openStudentPasswordModal(student) {
    openModal({
      title: `Mot de passe · ${student.full_name}`,
      render: (close) => {
        let busy = true;
        let password = null;
        let err = null;
        let copied = false;
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            busy
              ? h('p', { className: 'modal-sub', role: 'status' }, 'Chargement du mot de passe…')
              : err
                ? h('div', { className: 'form-error', role: 'alert' }, err)
                : password
                  ? h(
                      'div',
                      null,
                      h(
                        'div',
                        { className: 'cred-box' },
                        h('div', null, h('small', null, 'Identifiant'), h('strong', null, displayIdentifier(student))),
                        h('div', null, h('small', null, 'Mot de passe actuel'), h('strong', null, password)),
                      ),
                      h(
                        'p',
                        { className: 'modal-sub', style: { fontSize: '12px' } },
                        'Lecture seule — seul l’élève peut modifier son mot de passe depuis son espace.',
                      ),
                    )
                  : h(
                      'div',
                      { className: 'note-box' },
                      'Cet élève a personnalisé son mot de passe avant l’activation de l’aperçu sécurisé. Il peut le changer depuis son espace.',
                    ),
            h(
              'div',
              { className: 'modal-actions' },
              !busy && password
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'btn',
                      onClick: () => {
                        void copyTextFallback(password).then(() => {
                          copied = true;
                          paint();
                          setTimeout(() => {
                            copied = false;
                            if (wrap.isConnected) paint();
                          }, 1800);
                        });
                      },
                    },
                    copied ? Check({ size: 14 }) : Copy({ size: 14 }),
                    copied ? ' Copié' : ' Copier',
                  )
                : null,
              h('button', { type: 'button', className: 'btn btn-primary', onClick: close }, 'Fermer'),
            ),
          );
        };
        paint();
        void getStudentPassword(student.id).then((res) => {
          if (!wrap.isConnected) return;
          password = res.password;
          err = res.error;
          busy = false;
          paint();
        });
        return wrap;
      },
    });
  }

  function openResetTeacherPasswordModal(teacher) {
    openModal({
      title: `Nouveau mot de passe · ${teacher.full_name}`,
      render: (close) => {
        let nextPw = generateUniquePassword(8);
        let busy = false;
        let err = null;
        let done = false;
        let copied = false;
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            done
              ? h(
                  'div',
                  null,
                  h(
                    'div',
                    { className: 'cred-box' },
                    h('div', null, h('small', null, 'Identifiant'), h('strong', null, displayIdentifier(teacher))),
                    h('div', null, h('small', null, 'Nouveau mot de passe'), h('strong', null, nextPw)),
                  ),
                  h('p', { className: 'modal-sub', style: { fontSize: '12px' } }, 'Communiquez ce nouveau mot de passe au professeur.'),
                  h(
                    'div',
                    { className: 'modal-actions' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'btn',
                        onClick: () => {
                          void copyTextFallback(nextPw).then(() => {
                            copied = true;
                            paint();
                            setTimeout(() => {
                              copied = false;
                              if (wrap.isConnected) paint();
                            }, 1800);
                          });
                        },
                      },
                      copied ? Check({ size: 14 }) : Copy({ size: 14 }),
                      copied ? ' Copié' : ' Copier',
                    ),
                    h('button', { type: 'button', className: 'btn btn-primary', onClick: close }, 'Fermer'),
                  ),
                )
              : h(
                  'form',
                  {
                    onSubmit: async (e) => {
                      e.preventDefault();
                      if (nextPw.trim().length < 4) {
                        err = '4 caractères minimum.';
                        paint();
                        return;
                      }
                      busy = true;
                      err = null;
                      paint();
                      const saveErr = await setAccountPassword(teacher, nextPw.trim());
                      busy = false;
                      if (saveErr) {
                        err = saveErr;
                      } else {
                        done = true;
                      }
                      paint();
                    },
                  },
                  Field({
                    label: 'Nouveau mot de passe',
                    hint: '4 caractères minimum',
                    control: h(
                      'div',
                      { style: { display: 'flex', gap: '6px' } },
                      h('input', {
                        required: true,
                        minLength: 4,
                        maxLength: 40,
                        value: nextPw,
                        onInput: (e) => {
                          nextPw = e.currentTarget.value;
                        },
                      }),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'btn',
                          title: 'Générer',
                          onClick: () => {
                            nextPw = generateUniquePassword(8);
                            paint();
                          },
                        },
                        RefreshCw({ size: 14 }),
                      ),
                    ),
                  }),
                  err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
                  h(
                    'div',
                    { className: 'modal-actions' },
                    h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                    h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Enregistrer'),
                  ),
                ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function confirmDeleteAccount(target) {
    openConfirmDialog({
      title: `Supprimer ${target.full_name} ?`,
      message: 'Le profil et ses identifiants de connexion seront définitivement supprimés.',
      confirmLabel: 'Supprimer',
      danger: true,
      onConfirm: async () => {
        const delErr = await deleteSchoolAccount(target.id);
        if (!delErr) await loadAll();
      },
    });
  }

  function renderOverview() {
    const classCounts = classes.map((c) => {
      const members = students.filter((s) => s.class_id === c.id);
      const reinf = members.filter((s) => s.track === 'reinforcement').length;
      return { cls: c, total: members.length, reinf, course: members.length - reinf };
    });

    return h(
      'div',
      null,
      PageHeader({
        title: 'Vue d’ensemble',
        subtitle: 'Pilotage de l’établissement, comptes, demandes et publications.',
        action: h(
          'button',
          { type: 'button', className: 'btn btn-primary', onClick: () => openCreateAccountModal({ initialRole: 'student' }) },
          UserPlus({ size: 15 }),
          ' Créer un compte',
        ),
      }),
      KpiStrip({
        items: [
          { label: 'Élèves', value: students.length, note: `${classes.length} classes actives` },
          { label: 'Professeurs', value: teachers.length, note: 'équipe pédagogique' },
          { label: 'Demandes', value: requests.length, note: requests.length > 0 ? 'en attente' : 'aucune en attente' },
          { label: 'Boîte mail', value: mailStats.received, note: mailStats.unread > 0 ? `${mailStats.unread} non lu(s)` : 'tout est lu' },
        ],
      }),
      h(
        'div',
        { className: 'workspace-grid' },
        h(
          'div',
          { className: 'panel' },
          h(
            'div',
            { className: 'panel-head' },
            h('h2', null, 'Répartition par classe'),
            h(
              'button',
              {
                type: 'button',
                className: 'link',
                onClick: () => {
                  activeTab = 'classes';
                  selectedClassId = '';
                  subPage = null;
                  render();
                },
              },
              'Gérer les classes',
            ),
          ),
          ...classCounts.map(({ cls, total, reinf }) =>
            h(
              'button',
              {
                type: 'button',
                className: 'row overview-class-row',
                onClick: () => {
                  activeTab = 'classes';
                  selectedClassId = cls.id;
                  subPage = cls.name;
                  render();
                },
              },
              h(
                'div',
                null,
                h('strong', null, cls.name),
                h('small', null, `${total} élève${total > 1 ? 's' : ''}${reinf > 0 ? ` · ${reinf} en renforcement` : ''}`),
              ),
              h(
                'div',
                { className: 'overview-class-right' },
                total > 0
                  ? h(
                      'div',
                      { className: 'track-split-bar overview-mini-bar' },
                      h('div', {
                        className: 'track-split-course',
                        style: { width: `${Math.round(((total - reinf) / total) * 100)}%` },
                      }),
                      h('div', {
                        className: 'track-split-reinf',
                        style: { width: `${Math.round((reinf / total) * 100)}%` },
                      }),
                    )
                  : null,
                Badge({ tone: total > 0 ? 'green' : 'gray', children: String(total) }),
              ),
            ),
          ),
        ),
        h(
          'div',
          { className: 'panel' },
          h(
            'div',
            { className: 'panel-head' },
            h('h2', null, 'Activité récente'),
            h(
              'button',
              {
                type: 'button',
                className: 'link',
                onClick: () => {
                  activeTab = 'announcements';
                  render();
                },
              },
              'Annonces',
            ),
          ),
          requests.length > 0
            ? h(
                'div',
                { className: 'row' },
                h(
                  'div',
                  null,
                  h('strong', null, `${requests.length} demande${requests.length > 1 ? 's' : ''} d’inscription`),
                  h('small', null, 'À valider ou refuser'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-small btn-primary',
                    onClick: () => {
                      activeTab = 'requests';
                      render();
                    },
                  },
                  'Traiter',
                ),
              )
            : null,
          contactRequests.length > 0
            ? h(
                'div',
                { className: 'row' },
                h(
                  'div',
                  null,
                  h('strong', null, `${contactRequests.length} message${contactRequests.length > 1 ? 's' : ''} visiteur`),
                  h('small', null, 'Depuis la page Contact'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'btn btn-small',
                    onClick: () => {
                      activeTab = 'contact';
                      render();
                    },
                  },
                  'Voir',
                ),
              )
            : null,
          announcements.length === 0 && requests.length === 0 && contactRequests.length === 0
            ? EmptyState({ icon: IconBell({ size: 22 }), title: 'Tout est à jour' })
            : null,
          ...announcements.slice(0, 4).map((a) =>
            h(
              'div',
              { className: 'row' },
              h(
                'div',
                null,
                h('strong', null, a.title),
                h('small', null, `${a.body.slice(0, 90)}${a.body.length > 90 ? '…' : ''}`),
              ),
              Badge({ tone: 'blue', children: formatDate(a.created_at) }),
            ),
          ),
        ),
      ),
    );
  }

  function renderAccounts() {
    const classNameOf = (id) => classes.find((c) => c.id === id)?.name ?? '—';
    const q = accountsQuery.trim().toLowerCase();
    const list = (accountsRole === 'student' ? students : teachers).filter((u) => {
      if (accountsRole === 'student' && accountsClassFilter !== 'all' && u.class_id !== accountsClassFilter) {
        return false;
      }
      if (!q) return true;
      const ident = displayIdentifier(u).toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        ident.includes(q) ||
        String(u.subject ?? '').toLowerCase().includes(q)
      );
    });

    return h(
      'div',
      null,
      PageHeader({
        title: 'Comptes',
        subtitle: 'Élèves et professeurs inscrits sur l’établissement.',
        action: h(
          'button',
          {
            type: 'button',
            className: 'btn btn-primary',
            onClick: () => openCreateAccountModal({ initialRole: accountsRole }),
          },
          UserPlus({ size: 15 }),
          ' Créer un compte',
        ),
      }),
      h(
        'div',
        { className: 'toolbar' },
        FilterTabs({
          label: 'Type de compte',
          options: [
            { id: 'student', label: 'Élèves', count: students.length },
            { id: 'teacher', label: 'Professeurs', count: teachers.length },
          ],
          value: accountsRole,
          onChange: (next) => {
            accountsRole = next;
            accountsOpenMenuId = null;
            render();
          },
        }),
        accountsRole === 'student'
          ? h(
              'select',
              {
                className: 'filter-select',
                'aria-label': 'Filtrer par classe',
                value: accountsClassFilter,
                onChange: (e) => {
                  accountsClassFilter = e.currentTarget.value;
                  render();
                },
              },
              h('option', { value: 'all' }, `Toutes les classes (${students.length})`),
              ...classes.map((c) => h('option', { value: c.id }, c.name)),
            )
          : null,
        SearchBar({
          value: accountsQuery,
          onChange: (val) => {
            accountsQuery = val;
            render();
          },
          placeholder: 'Nom ou identifiant…',
        }),
      ),
      list.length === 0
        ? EmptyState({ icon: IconAccountId({ size: 26 }), title: 'Aucun compte correspondant' })
        : accountsRole === 'teacher'
          ? h(
              'div',
              { className: 'panel', style: { padding: 0 } },
              h(
                'div',
                { className: 'teacher-raw-list' },
                ...list.map((t) => {
                  const menuOpen = accountsOpenMenuId === t.id;
                  const clsNames = (assignments.get(t.id) ?? []).map(classNameOf).join(', ');
                  return h(
                    'div',
                    { className: 'teacher-raw-row' },
                    h(
                      'div',
                      { className: 'member-cell', style: { minWidth: 0, flex: 1 } },
                      UserAvatar({ profile: t, size: 34, radius: 8 }),
                      h(
                        'div',
                        { style: { minWidth: 0 } },
                        h('span', { className: 'teacher-raw-name', style: { display: 'block' } }, t.full_name),
                        h(
                          'small',
                          { className: 'muted', style: { display: 'block' } },
                          `${displayIdentifier(t)}${t.subject ? ` · ${t.subject}` : ''}${clsNames ? ` · ${clsNames}` : ''}`,
                        ),
                      ),
                    ),
                    h(
                      'div',
                      { className: 'teacher-menu-anchor' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'icon-btn',
                          'aria-label': `Actions pour ${t.full_name}`,
                          'aria-expanded': menuOpen ? 'true' : 'false',
                          onClick: () => {
                            accountsOpenMenuId = menuOpen ? null : t.id;
                            render();
                          },
                        },
                        MoreVertical({ size: 17 }),
                      ),
                      menuOpen
                        ? h(
                            'div',
                            { className: 'action-menu', role: 'menu' },
                            h(
                              'button',
                              {
                                type: 'button',
                                role: 'menuitem',
                                onClick: () => {
                                  accountsOpenMenuId = null;
                                  openEditTeacherSubjectModal(t);
                                },
                              },
                              'Matière enseignée',
                            ),
                            h(
                              'button',
                              {
                                type: 'button',
                                role: 'menuitem',
                                onClick: () => {
                                  accountsOpenMenuId = null;
                                  openAssignClassesModal(t);
                                },
                              },
                              'Classes attribuées',
                            ),
                            h(
                              'button',
                              {
                                type: 'button',
                                role: 'menuitem',
                                onClick: () => {
                                  accountsOpenMenuId = null;
                                  openRenameModal(t);
                                },
                              },
                              'Renommer',
                            ),
                            h(
                              'button',
                              {
                                type: 'button',
                                role: 'menuitem',
                                onClick: () => {
                                  accountsOpenMenuId = null;
                                  openResetTeacherPasswordModal(t);
                                },
                              },
                              'Réinitialiser le mot de passe',
                            ),
                            h(
                              'button',
                              {
                                type: 'button',
                                role: 'menuitem',
                                className: 'danger',
                                onClick: () => {
                                  accountsOpenMenuId = null;
                                  confirmDeleteAccount(t);
                                },
                              },
                              'Supprimer le compte',
                            ),
                          )
                        : null,
                    ),
                  );
                }),
              ),
            )
          : h(
              'div',
              { className: 'panel table-wrap' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h('th', null, 'Élève'),
                    h('th', null, 'Identifiant'),
                    h('th', null, 'Classe'),
                    h('th', null, 'Voie'),
                    h('th', { className: 'table-actions-col' }, 'Actions'),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  ...list.map((u) => {
                    const cls = classNameOf(u.class_id);
                    const trk = u.track === 'reinforcement' ? 'En renforcement' : 'En cours';
                    return h(
                      'tr',
                      null,
                      h(
                        'td',
                        null,
                        h(
                          'div',
                          { className: 'member-cell' },
                          UserAvatar({ profile: u, size: 30, radius: 6 }),
                          h('strong', null, u.full_name),
                        ),
                      ),
                      h('td', { className: 'mono-id' }, displayIdentifier(u)),
                      h('td', null, cls),
                      h('td', null, Badge({ tone: u.track === 'reinforcement' ? 'amber' : 'green', children: trk })),
                      h(
                        'td',
                        { className: 'table-actions' },
                        h(
                          'button',
                          { type: 'button', className: 'btn btn-small', onClick: () => openEditStudentPlacementModal(u) },
                          'Classe & voie',
                        ),
                        h(
                          'button',
                          { type: 'button', className: 'btn btn-small', onClick: () => openStudentPasswordModal(u) },
                          'Mot de passe',
                        ),
                        h(
                          'button',
                          { type: 'button', className: 'btn btn-small', onClick: () => openRenameModal(u) },
                          Pencil({ size: 13 }),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-small btn-danger',
                            onClick: () => confirmDeleteAccount(u),
                          },
                          Trash2({ size: 13 }),
                        ),
                      ),
                    );
                  }),
                ),
              ),
            ),
    );
  }

  function renderRequests() {
    const classNameOf = (id) => classes.find((c) => c.id === id)?.name ?? id;

    async function approve(req) {
      const ident = nextAccountSequence(students, 'ETU');
      try {
        await createSchoolAccountInDb({
          fullName: req.full_name,
          identifiant: ident,
          password: DEFAULT_STUDENT_PASSWORD,
          role: 'student',
          classId: req.class_id,
          track: req.track,
        });
        await deleteDoc(doc(db, 'student_requests', req.id));
        await loadAll();
        showCredentialsModal({
          fullName: req.full_name,
          identifiant: ident,
          password: DEFAULT_STUDENT_PASSWORD,
          role: 'student',
        });
      } catch (err) {
        openModal({
          title: 'Validation impossible',
          render: (close) =>
            h(
              'div',
              null,
              h('div', { className: 'form-error', role: 'alert' }, extractFriendlyError(err)),
              h('div', { className: 'modal-actions' }, h('button', { type: 'button', className: 'btn btn-primary', onClick: close }, 'Fermer')),
            ),
        });
      }
    }

    function reject(req) {
      openConfirmDialog({
        title: `Refuser la demande de ${req.full_name} ?`,
        message: 'La demande sera retirée de la liste.',
        confirmLabel: 'Refuser',
        danger: true,
        onConfirm: async () => {
          await deleteDoc(doc(db, 'student_requests', req.id));
          await loadAll();
        },
      });
    }

    return h(
      'div',
      null,
      PageHeader({
        title: 'Demandes d’inscription',
        subtitle: 'Validez les élèves proposés par l’équipe pédagogique.',
      }),
      requests.length === 0
        ? EmptyState({ icon: UserPlus({ size: 26 }), title: 'Aucune demande en attente' })
        : h(
            'div',
            { className: 'panel table-wrap' },
            h(
              'table',
              null,
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, 'Élève'),
                  h('th', null, 'Classe'),
                  h('th', null, 'Voie'),
                  h('th', null, 'Reçue le'),
                  h('th', null, 'Actions'),
                ),
              ),
              h(
                'tbody',
                null,
                ...requests.map((r) =>
                  h(
                    'tr',
                    null,
                    h('td', null, h('strong', null, r.full_name)),
                    h('td', null, classNameOf(r.class_id)),
                    h(
                      'td',
                      null,
                      Badge({
                        tone: r.track === 'reinforcement' ? 'amber' : 'green',
                        children: r.track === 'reinforcement' ? 'En renforcement' : 'En cours',
                      }),
                    ),
                    h('td', null, formatDate(r.created_at)),
                    h(
                      'td',
                      { className: 'table-actions' },
                      h(
                        'button',
                        { type: 'button', className: 'btn btn-small btn-primary', onClick: () => void approve(r) },
                        Check({ size: 13 }),
                        ' Valider',
                      ),
                      h(
                        'button',
                        { type: 'button', className: 'btn btn-small btn-danger', onClick: () => reject(r) },
                        'Refuser',
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
    );
  }

  function openNewClassModal() {
    openModal({
      title: 'Nouvelle classe',
      render: (close) => {
        let name = '';
        let level = 2;
        let busy = false;
        let err = null;
        const wrap = h('div');
        const paint = () => {
          replaceContent(
            wrap,
            h(
              'form',
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  const clean = name.trim();
                  if (!clean) {
                    err = 'Indiquez un nom pour la classe.';
                    paint();
                    return;
                  }
                  busy = true;
                  err = null;
                  paint();
                  try {
                    const created = await createClassInDb(clean, level);
                    close();
                    await loadAll();
                    selectedClassId = created.id;
                    subPage = created.name;
                    render();
                  } catch {
                    err = 'La classe n’a pas pu être créée.';
                    busy = false;
                    paint();
                  }
                },
              },
              Field({
                label: 'Nom de la classe',
                control: h('input', {
                  required: true,
                  maxLength: 50,
                  value: name,
                  placeholder: 'Ex. Terminale S3…',
                  onInput: (e) => {
                    name = e.currentTarget.value;
                  },
                }),
              }),
              Field({
                label: 'Niveau',
                control: h(
                  'select',
                  {
                    value: String(level),
                    onChange: (e) => {
                      level = Number(e.currentTarget.value);
                    },
                  },
                  h('option', { value: '2' }, 'Seconde'),
                  h('option', { value: '1' }, 'Première'),
                  h('option', { value: '0' }, 'Terminale'),
                ),
              }),
              err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
              h(
                'div',
                { className: 'modal-actions' },
                h('button', { type: 'button', className: 'btn', onClick: close }, 'Annuler'),
                h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Création…' : 'Créer la classe'),
              ),
            ),
          );
        };
        paint();
        return wrap;
      },
    });
  }

  function renderClasses() {
    const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;

    if (!selectedClass) {
      return h(
        'div',
        null,
        PageHeader({
          title: 'Classes',
          subtitle: 'Sélectionnez une classe pour afficher sa liste d’élèves et ses statistiques.',
          action: h(
            'div',
            { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
            classes.length > 0
              ? h(
                  'div',
                  { className: 'teacher-menu-anchor class-download-anchor' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'btn',
                      onClick: () => {
                        classDownloadMenuOpen = !classDownloadMenuOpen;
                        render();
                      },
                    },
                    Download({ size: 15 }),
                    ' Télécharger la liste',
                  ),
                  classDownloadMenuOpen
                    ? h(
                        'div',
                        {
                          className: 'action-menu',
                          style: { width: '270px', padding: '10px', right: 0 },
                        },
                        h(
                          'div',
                          { style: { fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '6px' } },
                          'Choisir une ou plusieurs classes',
                        ),
                        ...classes.map((c) => {
                          const checked = multiExportClassIds.has(c.id);
                          return h(
                            'label',
                            {
                              style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '5px 4px',
                                fontSize: '13px',
                                cursor: 'pointer',
                              },
                            },
                            h('input', {
                              type: 'checkbox',
                              checked,
                              onChange: () => {
                                if (multiExportClassIds.has(c.id)) multiExportClassIds.delete(c.id);
                                else multiExportClassIds.add(c.id);
                                render();
                              },
                            }),
                            h('span', { style: { flex: 1 } }, c.name),
                            h('small', { className: 'muted' }, String(students.filter((s) => s.class_id === c.id).length)),
                          );
                        }),
                        h(
                          'div',
                          { style: { display: 'flex', gap: '6px', marginTop: '8px' } },
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'btn btn-small btn-primary',
                              style: { flex: 1 },
                              disabled: multiExportClassIds.size === 0,
                              onClick: () => {
                                for (const cid of multiExportClassIds) {
                                  const cls = classes.find((x) => x.id === cid);
                                  if (!cls) continue;
                                  const members = students.filter((s) => s.class_id === cid);
                                  downloadClassRosterPdf(cls.name, members);
                                }
                                classDownloadMenuOpen = false;
                                multiExportClassIds.clear();
                                render();
                              },
                            },
                            `Télécharger (${multiExportClassIds.size})`,
                          ),
                        ),
                      )
                    : null,
                )
              : null,
            h(
              'button',
              { type: 'button', className: 'btn btn-primary', onClick: openNewClassModal },
              Plus({ size: 15 }),
              ' Nouvelle classe',
            ),
          ),
        }),
        classes.length === 0
          ? EmptyState({ icon: IconUsers({ size: 26 }), title: 'Aucune classe créée' })
          : h(
              'div',
              { className: 'classes-menu-list' },
              ...classes.map((c) => {
                const count = students.filter((s) => s.class_id === c.id).length;
                const reinf = students.filter((s) => s.class_id === c.id && s.track === 'reinforcement').length;
                const assignedTeachers = teachers.filter((t) => (assignments.get(t.id) ?? []).includes(c.id));
                return h(
                  'button',
                  {
                    type: 'button',
                    className: 'settings-menu-card',
                    onClick: () => {
                      selectedClassId = c.id;
                      subPage = c.name;
                      classSearchQuery = '';
                      render();
                    },
                  },
                  h('span', { className: 'settings-menu-icon' }, IconUsers({ size: 18 })),
                  h(
                    'span',
                    { className: 'settings-menu-body' },
                    h('strong', null, c.name),
                    h(
                      'span',
                      null,
                      `${levelLabelOf(c.level)} · ${count} élève${count > 1 ? 's' : ''}` +
                        (reinf > 0 ? ` (${reinf} renf.)` : '') +
                        (assignedTeachers.length > 0 ? ` · ${assignedTeachers.length} prof.` : ''),
                    ),
                  ),
                );
              }),
            ),
      );
    }

    const classStudents = students.filter((s) => s.class_id === selectedClass.id);
    const reinfCount = classStudents.filter((s) => s.track === 'reinforcement').length;
    const courseCount = classStudents.length - reinfCount;
    const classTeachers = teachers.filter((t) => (assignments.get(t.id) ?? []).includes(selectedClass.id));
    const q = classSearchQuery.trim().toLowerCase();
    const filtered = q
      ? classStudents.filter(
          (s) => s.full_name.toLowerCase().includes(q) || displayIdentifier(s).toLowerCase().includes(q),
        )
      : classStudents;

    return h(
      'div',
      null,
      h(
        'button',
        {
          type: 'button',
          className: 'class-back-link',
          onClick: () => {
            selectedClassId = '';
            subPage = null;
            render();
          },
        },
        ChevronLeft({ size: 15 }),
        ' Toutes les classes',
      ),
      PageHeader({
        title: selectedClass.name,
        subtitle: `${levelLabelOf(selectedClass.level)} · ${classStudents.length} élève${classStudents.length > 1 ? 's' : ''}`,
        action: h(
          'div',
          { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
          h(
            'button',
            {
              type: 'button',
              className: 'btn',
              onClick: () => downloadClassRosterPdf(selectedClass.name, classStudents),
            },
            Download({ size: 15 }),
            ' PDF de la classe',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary',
              onClick: () =>
                openCreateAccountModal({
                  initialRole: 'student',
                  defaultClassId: selectedClass.id,
                  defaultTrack: 'course',
                }),
            },
            UserPlus({ size: 15 }),
            ' Ajouter un élève',
          ),
        ),
      }),
      KpiStrip({
        items: [
          { label: 'Total élèves', value: classStudents.length },
          { label: 'En cours', value: courseCount },
          { label: 'En renforcement', value: reinfCount },
          { label: 'Professeurs', value: classTeachers.length },
        ],
      }),
      h(
        'div',
        { className: 'toolbar' },
        SearchBar({
          value: classSearchQuery,
          onChange: (val) => {
            classSearchQuery = val;
            render();
          },
          placeholder: 'Rechercher un élève dans cette classe…',
        }),
      ),
      filtered.length === 0
        ? EmptyState({
            icon: IconUsers({ size: 24 }),
            title: classStudents.length === 0 ? 'Aucun élève dans cette classe' : 'Aucun résultat',
          })
        : h(
            'div',
            { className: 'panel table-wrap' },
            h(
              'table',
              null,
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, 'Élève'),
                  h('th', null, 'Identifiant'),
                  h('th', null, 'Voie'),
                  h('th', null, 'Actions'),
                ),
              ),
              h(
                'tbody',
                null,
                ...filtered.map((s) =>
                  h(
                    'tr',
                    null,
                    h(
                      'td',
                      null,
                      h(
                        'div',
                        { className: 'member-cell' },
                        UserAvatar({ profile: s, size: 30, radius: 6 }),
                        h('strong', null, s.full_name),
                      ),
                    ),
                    h('td', { className: 'mono-id' }, displayIdentifier(s)),
                    h(
                      'td',
                      null,
                      Badge({
                        tone: s.track === 'reinforcement' ? 'amber' : 'green',
                        children: s.track === 'reinforcement' ? 'En renforcement' : 'En cours',
                      }),
                    ),
                    h(
                      'td',
                      { className: 'table-actions' },
                      h(
                        'button',
                        { type: 'button', className: 'btn btn-small', onClick: () => openEditStudentPlacementModal(s) },
                        'Classe & voie',
                      ),
                      h(
                        'button',
                        { type: 'button', className: 'btn btn-small', onClick: () => openStudentPasswordModal(s) },
                        'Mot de passe',
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      classStudents.length === 0
        ? h(
            'div',
            { className: 'danger-zone' },
            h(
              'div',
              null,
              h('strong', null, 'Supprimer cette classe vide'),
              h('p', { className: 'muted', style: { fontSize: '12.5px' } }, 'Action définitive — aucun élève n’est inscrit.'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'btn btn-danger',
                onClick: () => {
                  openConfirmDialog({
                    title: `Supprimer ${selectedClass.name} ?`,
                    message: 'Cette classe vide sera définitivement supprimée.',
                    confirmLabel: 'Supprimer la classe',
                    danger: true,
                    onConfirm: async () => {
                      await deleteClassFromDb(selectedClass.id);
                      selectedClassId = '';
                      subPage = null;
                      await loadAll();
                    },
                  });
                },
              },
              Trash2({ size: 15 }),
              ' Supprimer la classe',
            ),
          )
        : null,
    );
  }

  function renderGallery() {
    let title = '';
    let imageUrl = '';
    let file = null;
    let previewUrl = '';
    let busy = false;
    let err = null;

    const container = h('div');
    const paint = () => {
      const formEl = h(
        'form',
        {
          onSubmit: async (e) => {
            e.preventDefault();
            busy = true;
            err = null;
            paint();
            let finalUrl = imageUrl.trim();
            if (file) {
              const { path, error } = await uploadSchoolFile('gallery', currentProfile.id, file);
              if (error || !path) {
                err = error ?? 'Téléversement impossible.';
                busy = false;
                paint();
                return;
              }
              finalUrl = path;
            }
            if (!finalUrl || !isSafeHttpUrl(finalUrl)) {
              err = 'Ajoutez une image ou une adresse HTTPS valide.';
              busy = false;
              paint();
              return;
            }
            await addDoc(collection(db, 'gallery_items'), {
              title: title.trim() || 'Sans titre',
              image_url: finalUrl,
              position: gallery.length + 1,
              active: true,
              created_at: serverTimestamp(),
            });
            title = '';
            imageUrl = '';
            file = null;
            previewUrl = '';
            busy = false;
            await loadAll();
          },
        },
        h(
          'div',
          { className: 'form-grid' },
          Field({
            label: 'Légende',
            control: h('input', {
              required: true,
              value: title,
              maxLength: 140,
              placeholder: 'Ex. Travaux pratiques de chimie…',
              onInput: (e) => {
                title = e.currentTarget.value;
              },
            }),
          }),
          Field({
            label: 'Fichier image',
            control: h('input', {
              type: 'file',
              accept: 'image/*',
              onChange: (e) => {
                file = e.currentTarget.files?.[0] ?? null;
                previewUrl = file ? URL.createObjectURL(file) : '';
                paint();
              },
            }),
          }),
        ),
        Field({
          label: 'Ou adresse de l’image',
          hint: 'https://…',
          control: h('input', {
            type: 'url',
            value: imageUrl,
            placeholder: 'https://…',
            onInput: (e) => {
              imageUrl = e.currentTarget.value;
            },
          }),
        }),
        previewUrl || isSafeMediaUrl(imageUrl)
          ? h(
              'figure',
              { className: 'gallery-preview-figure' },
              h('img', { src: previewUrl || imageUrl, alt: 'Aperçu', referrerPolicy: 'no-referrer' }),
            )
          : null,
        err ? h('div', { className: 'form-error', role: 'alert' }, err) : null,
        h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Enregistrement…' : 'Ajouter à la galerie'),
      );

      replaceContent(
        container,
        PageHeader({ title: 'Galerie', subtitle: 'Images visibles sur le site public de l’école.' }),
        h('div', { className: 'panel' }, h('h2', null, 'Ajouter une image'), formEl),
        gallery.length === 0
          ? EmptyState({ icon: IconGallery({ size: 26 }), title: 'Galerie vide' })
          : h(
              'div',
              { className: 'panel table-wrap' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    h('th', null, 'Aperçu'),
                    h('th', null, 'Légende'),
                    h('th', null, 'Statut'),
                    h('th', null, 'Actions'),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  ...gallery.map((g) =>
                    h(
                      'tr',
                      null,
                      h(
                        'td',
                        null,
                        isSafeMediaUrl(g.image_url)
                          ? h('img', {
                              src: g.image_url,
                              alt: g.title,
                              className: 'gallery-thumb',
                              referrerPolicy: 'no-referrer',
                            })
                          : h('span', { className: 'muted' }, '—'),
                      ),
                      h('td', null, h('strong', null, g.title)),
                      h('td', null, Badge({ tone: g.active ? 'green' : 'gray', children: g.active ? 'Visible' : 'Masquée' })),
                      h(
                        'td',
                        { className: 'table-actions' },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-small',
                            onClick: async () => {
                              await updateDoc(doc(db, 'gallery_items', g.id), { active: !g.active });
                              await loadAll();
                            },
                          },
                          g.active ? 'Masquer' : 'Afficher',
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-small btn-danger',
                            onClick: () => {
                              openConfirmDialog({
                                title: `Supprimer « ${g.title} » ?`,
                                message: 'L’image ira dans la corbeille.',
                                confirmLabel: 'Supprimer',
                                danger: true,
                                onConfirm: async () => {
                                  await deleteWithTrash('gallery_items', g.id);
                                  await loadAll();
                                },
                              });
                            },
                          },
                          Trash2({ size: 13 }),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
      );
    };
    paint();
    return container;
  }

  function renderContact() {
    let kind = 'telephone';
    let label = '';
    let value = '';
    let busy = false;
    const container = h('div');

    const paint = () => {
      replaceContent(
        container,
        PageHeader({
          title: 'Contact & messages visiteurs',
          subtitle: 'Moyens de contact publics et messages reçus via le site.',
        }),
        h(
          'div',
          { className: 'panel' },
          h('h2', null, 'Ajouter un moyen de contact'),
          h(
            'form',
            {
              className: 'inline-form',
              onSubmit: async (e) => {
                e.preventDefault();
                if (!label.trim() || !value.trim()) return;
                busy = true;
                paint();
                await addDoc(collection(db, 'contact_channels'), {
                  kind,
                  label: label.trim(),
                  value: value.trim(),
                  position: channels.length + 1,
                });
                label = '';
                value = '';
                busy = false;
                await loadAll();
              },
            },
            Field({
              label: 'Type',
              control: h(
                'select',
                {
                  value: kind,
                  onChange: (e) => {
                    kind = e.currentTarget.value;
                  },
                },
                ...CHANNEL_KINDS.map((k) => h('option', { value: k.id }, k.label)),
              ),
            }),
            Field({
              label: 'Libellé',
              control: h('input', {
                required: true,
                maxLength: 80,
                value: label,
                placeholder: 'Ex. Accueil Mbour…',
                onInput: (e) => {
                  label = e.currentTarget.value;
                },
              }),
            }),
            Field({
              label: 'Valeur',
              control: h('input', {
                required: true,
                maxLength: 160,
                value: value,
                placeholder: '+221 33 000 00 00…',
                onInput: (e) => {
                  value = e.currentTarget.value;
                },
              }),
            }),
            h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? '…' : 'Ajouter'),
          ),
        ),
        channels.length === 0
          ? EmptyState({ icon: IconContactBook({ size: 26 }), title: 'Aucun moyen de contact' })
          : h(
              'div',
              { className: 'panel table-wrap' },
              h('div', { className: 'table-header' }, h('h2', null, 'Canaux affichés'), h('span', null, String(channels.length))),
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h('tr', null, h('th', null, 'Type'), h('th', null, 'Libellé'), h('th', null, 'Valeur'), h('th', null, 'Actions')),
                ),
                h(
                  'tbody',
                  null,
                  ...channels.map((ch) =>
                    h(
                      'tr',
                      null,
                      h('td', null, CHANNEL_KINDS.find((k) => k.id === ch.kind)?.label ?? ch.kind),
                      h('td', null, h('strong', null, ch.label)),
                      h('td', null, ch.value),
                      h(
                        'td',
                        { className: 'table-actions' },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'btn btn-small btn-danger',
                            onClick: () => {
                              openConfirmDialog({
                                title: `Supprimer « ${ch.label} » ?`,
                                message: 'Le canal ira dans la corbeille.',
                                confirmLabel: 'Supprimer',
                                danger: true,
                                onConfirm: async () => {
                                  await deleteWithTrash('contact_channels', ch.id);
                                  await loadAll();
                                },
                              });
                            },
                          },
                          Trash2({ size: 13 }),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        h(
          'div',
          { className: 'panel' },
          h(
            'div',
            { className: 'panel-head' },
            h('h2', null, `Messages des visiteurs (${contactRequests.length})`),
          ),
          contactRequests.length === 0
            ? EmptyState({ icon: IconMail({ size: 24 }), title: 'Aucun message visiteur' })
            : h(
                'div',
                null,
                ...contactRequests.map((msg) =>
                  h(
                    'div',
                    { className: 'row', style: { alignItems: 'flex-start' } },
                    h(
                      'div',
                      { style: { flex: 1 } },
                      h('strong', null, msg.name),
                      MetaLine({
                        items: [msg.email, msg.phone, formatDateTime(msg.created_at)],
                      }),
                      h('p', { style: { marginTop: '6px', fontSize: '13.5px', lineHeight: 1.5 } }, msg.message),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'btn btn-small btn-danger',
                        onClick: () => {
                          openConfirmDialog({
                            title: `Supprimer le message de ${msg.name} ?`,
                            message: 'Suppression définitive.',
                            confirmLabel: 'Supprimer',
                            danger: true,
                            onConfirm: async () => {
                              await deleteDoc(doc(db, 'contact_requests', msg.id));
                              await loadAll();
                            },
                          });
                        },
                      },
                      Trash2({ size: 13 }),
                    ),
                  ),
                ),
              ),
        ),
      );
    };

    paint();
    return container;
  }

  function renderAnnouncements() {
    let title = '';
    let body = '';
    let targetClass = '';
    let busy = false;
    const container = h('div');

    const paint = () => {
      const limitChars = settingsState.announcementMax;
      replaceContent(
        container,
        PageHeader({ title: 'Annonces officielles', subtitle: 'Communiqués adressés aux élèves et professeurs.' }),
        h(
          'div',
          { className: 'panel' },
          h('h2', null, 'Publier une annonce'),
          h(
            'form',
            {
              onSubmit: async (e) => {
                e.preventDefault();
                if (!title.trim() || !body.trim()) return;
                busy = true;
                paint();
                await addDoc(collection(db, 'announcements'), {
                  title: title.trim(),
                  body: body.trim(),
                  class_id: targetClass || null,
                  target_role: null,
                  created_by: currentProfile.id,
                  created_at: serverTimestamp(),
                });
                title = '';
                body = '';
                targetClass = '';
                busy = false;
                await loadAll();
              },
            },
            h(
              'div',
              { className: 'form-grid' },
              Field({
                label: 'Titre',
                control: h('input', {
                  required: true,
                  maxLength: 140,
                  value: title,
                  placeholder: 'Ex. Calendrier des compositions…',
                  onInput: (e) => {
                    title = e.currentTarget.value;
                  },
                }),
              }),
              Field({
                label: 'Destinataires',
                control: h(
                  'select',
                  {
                    value: targetClass,
                    onChange: (e) => {
                      targetClass = e.currentTarget.value;
                    },
                  },
                  h('option', { value: '' }, 'Tout l’établissement'),
                  ...classes.map((c) => h('option', { value: c.id }, c.name)),
                ),
              }),
            ),
            Field({
              label: 'Message',
              hint: `${limitChars} caractères max`,
              control: h('textarea', {
                required: true,
                rows: 4,
                maxLength: limitChars,
                value: body,
                placeholder: 'Texte officiel de l’annonce…',
                onInput: (e) => {
                  body = e.currentTarget.value;
                },
              }),
            }),
            h('button', { type: 'submit', className: 'btn btn-primary', disabled: busy }, busy ? 'Publication…' : 'Publier l’annonce'),
          ),
        ),
        announcements.length === 0
          ? EmptyState({ icon: IconMegaphone({ size: 26 }), title: 'Aucune annonce publiée' })
          : h(
              'div',
              { className: 'cards' },
              ...announcements.map((a) => {
                const targetName = a.class_id ? (classes.find((c) => c.id === a.class_id)?.name ?? a.class_id) : 'Tout l’établissement';
                return h(
                  'article',
                  { className: 'card' },
                  h(
                    'div',
                    { className: 'card-top' },
                    Badge({ tone: a.class_id ? 'blue' : 'green', children: targetName }),
                    h('small', null, formatDate(a.created_at)),
                  ),
                  h('h3', null, a.title),
                  h('p', null, a.body),
                  h(
                    'div',
                    { className: 'card-actions' },
                    h('span', { className: 'muted', style: { fontSize: '12px' } }, 'Administration'),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'btn btn-small btn-danger',
                        onClick: () => {
                          openConfirmDialog({
                            title: `Supprimer « ${a.title} » ?`,
                            message: 'L’annonce ira dans la corbeille.',
                            confirmLabel: 'Supprimer',
                            danger: true,
                            onConfirm: async () => {
                              await deleteWithTrash('announcements', a.id);
                              await loadAll();
                            },
                          });
                        },
                      },
                      Trash2({ size: 13 }),
                      ' Supprimer',
                    ),
                  ),
                );
              }),
            ),
      );
    };

    paint();
    return container;
  }

  function renderTrash() {
    const TABLE_LABEL = {
      announcements: 'Annonce',
      gallery_items: 'Image galerie',
      contact_channels: 'Canal de contact',
    };

    return h(
      'div',
      null,
      PageHeader({ title: 'Corbeille', subtitle: 'Éléments supprimés pouvant être restaurés ou purgés.' }),
      trash.length === 0
        ? EmptyState({ icon: IconTrashRestore({ size: 26 }), title: 'Corbeille vide' })
        : h(
            'div',
            { className: 'panel table-wrap' },
            h(
              'table',
              null,
              h(
                'thead',
                null,
                h(
                  'tr',
                  null,
                  h('th', null, 'Type'),
                  h('th', null, 'Élément'),
                  h('th', null, 'Supprimé le'),
                  h('th', null, 'Actions'),
                ),
              ),
              h(
                'tbody',
                null,
                ...trash.map((t) => {
                  const title = String(t.payload?.title ?? t.payload?.label ?? t.row_id);
                  return h(
                    'tr',
                    null,
                    h('td', null, Badge({ tone: 'gray', children: TABLE_LABEL[t.table_name] ?? t.table_name })),
                    h('td', null, h('strong', null, title)),
                    h('td', null, formatDateTime(t.deleted_at)),
                    h(
                      'td',
                      { className: 'table-actions' },
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'btn btn-small btn-primary',
                          onClick: async () => {
                            await restoreFromTrash(t);
                            await loadAll();
                          },
                        },
                        'Restaurer',
                      ),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'btn btn-small btn-danger',
                          onClick: () => {
                            openConfirmDialog({
                              title: 'Purger définitivement ?',
                              message: 'Cet élément ne pourra plus être restauré.',
                              confirmLabel: 'Purger',
                              danger: true,
                              onConfirm: async () => {
                                await purgeTrashEntry(t);
                                await loadAll();
                              },
                            });
                          },
                        },
                        Trash2({ size: 13 }),
                      ),
                    ),
                  );
                }),
              ),
            ),
          ),
    );
  }

  function disposeSubCtrls() {
    if (activeCtrl) {
      activeCtrl.cleanup?.();
      activeCtrl = null;
      activeCtrlKind = null;
      activeCtrlKey = '';
    }
  }

  function render() {
    const nav = [
      { id: 'overview', label: 'Vue d’ensemble', icon: IconDashboardSquares({ size: 18 }) },
      { id: 'accounts', label: 'Comptes', icon: IconAccountId({ size: 18 }) },
      { id: 'requests', label: `Demandes${requests.length > 0 ? ` (${requests.length})` : ''}`, icon: UserPlus({ size: 18 }) },
      { id: 'classes', label: 'Classes', icon: IconUsers({ size: 18 }) },
      { id: 'messenger', label: 'Messagerie', icon: IconChat({ size: 18 }) },
      { id: 'mail', label: `Boîte mail${mailStats.unread > 0 ? ` (${mailStats.unread})` : ''}`, icon: IconMail({ size: 18 }) },
      { id: 'gallery', label: 'Galerie', icon: IconGallery({ size: 18 }) },
      { id: 'contact', label: 'Contact', icon: IconContactBook({ size: 18 }) },
      { id: 'announcements', label: 'Annonces', icon: IconMegaphone({ size: 18 }) },
      { id: 'trash', label: `Corbeille${trash.length > 0 ? ` (${trash.length})` : ''}`, icon: IconTrashRestore({ size: 18 }) },
    ];

    let bodyEl;
    if (loading) {
      disposeSubCtrls();
      bodyEl = h('p', { className: 'muted', role: 'status' }, 'Chargement de l’espace administration…');
    } else if (activeTab === 'messenger') {
      const key = `${currentProfile.id}:${teachers.length}:${refreshNonce}`;
      if (activeCtrlKind !== 'messenger' || activeCtrlKey !== key) {
        disposeSubCtrls();
        activeCtrl = createMessengerView({
          profile: currentProfile,
          staffList: teachers,
          onConversationChange: (label) => {
            if (subPage !== label) {
              subPage = label;
              render();
            }
          },
        });
        activeCtrlKind = 'messenger';
        activeCtrlKey = key;
      }
      bodyEl = activeCtrl.el;
    } else if (activeTab === 'mail') {
      const key = `${currentProfile.id}:${teachers.length}:${students.length}:${mailResetToken}`;
      if (activeCtrlKind !== 'mail' || activeCtrlKey !== key) {
        disposeSubCtrls();
        activeCtrl = createMailboxView({
          profile: currentProfile,
          recipients: [...teachers, ...students],
          classes,
          subtitle: 'Échanges directs avec les professeurs et les élèves de l’établissement.',
          emptyRecipientsText: 'Aucun compte disponible pour le moment.',
          onDetailChange: (label) => {
            if (subPage !== label) {
              subPage = label;
              render();
            }
          },
        });
        activeCtrlKind = 'mail';
        activeCtrlKey = key;
      }
      bodyEl = activeCtrl.el;
    } else if (activeTab === 'settings') {
      const key = `${currentProfile.id}:${currentProfile.full_name}:${currentProfile.avatar ?? ''}`;
      if (activeCtrlKind !== 'settings' || activeCtrlKey !== key) {
        disposeSubCtrls();
        activeCtrl = createSettingsView({
          profile: currentProfile,
          onSectionChange: (label) => {
            if (subPage !== label) {
              subPage = label;
              render();
            }
          },
        });
        activeCtrlKind = 'settings';
        activeCtrlKey = key;
      }
      bodyEl = activeCtrl.el;
    } else {
      disposeSubCtrls();
      if (activeTab === 'overview') bodyEl = renderOverview();
      else if (activeTab === 'accounts') bodyEl = renderAccounts();
      else if (activeTab === 'requests') bodyEl = renderRequests();
      else if (activeTab === 'classes') bodyEl = renderClasses();
      else if (activeTab === 'gallery') bodyEl = renderGallery();
      else if (activeTab === 'contact') bodyEl = renderContact();
      else if (activeTab === 'announcements') bodyEl = renderAnnouncements();
      else if (activeTab === 'trash') bodyEl = renderTrash();
      else bodyEl = renderOverview();
    }

    replaceContent(
      root,
      AppShell({
        profile: currentProfile,
        nav,
        active: activeTab,
        subPage,
        fullBleed: activeTab === 'messenger',
        onNavigate: (next) => {
          accountsOpenMenuId = null;
          classDownloadMenuOpen = false;
          if (next === activeTab) {
            if (next === 'settings' && activeCtrlKind === 'settings') activeCtrl.reset?.();
            if (next === 'mail' && activeCtrlKind === 'mail') activeCtrl.reset?.();
            if (next === 'messenger' && activeCtrlKind === 'messenger') activeCtrl.reset?.();
            if (next === 'classes') selectedClassId = '';
            subPage = null;
            render();
            return;
          }
          activeTab = next;
          selectedClassId = '';
          subPage = null;
          if (next === 'mail') mailResetToken += 1;
          render();
        },
        children: bodyEl,
      }),
    );
  }

  setupRealtimeListeners();
  void loadAll();
  render();

  return {
    el: root,
    updateProfile(nextProfile) {
      currentProfile = nextProfile;
      render();
    },
    cleanup() {
      disposeSubCtrls();
      unsubSettings();
      stopRealtime();
      document.removeEventListener('mousedown', handleGlobalMouseDown);
      document.removeEventListener('keydown', handleGlobalKeyDown);
    },
  };
}
