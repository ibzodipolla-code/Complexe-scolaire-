import { h, replaceContent } from '../core/dom.js';
import {
  ArrowRight,
  ChevronRight,
  Download,
  ExternalLink,
  IconBookCourse,
  IconFilm,
  IconMail,
  IconNotebook,
  IconOpenBook,
  IconPaperPlane,
  IconSpeaker,
  IconSunrise,
  Play,
} from '../core/icons.js';
import {
  addDoc,
  collection,
  db,
  FIRESTORE_EPOCH,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  timestampToIso,
  where,
} from '../lib/firebase.js';
import { fetchStudentMailRecipients } from '../lib/mail.js';
import { getSettingsState, loadSettingsForUser, subscribeSettings } from '../lib/settings.js';
import { createSchoolFileUrl, openSchoolFile, removeSchoolFile, uploadSchoolFile } from '../lib/storage.js';
import { formatDate, formatDateTime, identifierOf } from '../lib/types.js';
import {
  AttachmentPreview,
  Badge,
  EmptyState,
  FilterTabs,
  KpiStrip,
  MetaLine,
  openModal,
  PageHeader,
  SearchBar,
} from '../components/ui.js';
import { AppShell } from './appShell.js';
import { createMailboxView } from './mailboxView.js';
import { createSettingsView } from './settingsView.js';

const NAV = [
  { id: 'overview', label: 'Vue d’ensemble', icon: IconSunrise({ size: 18 }) },
  { id: 'mailbox', label: 'Boîte mail', icon: IconMail({ size: 18 }) },
  { id: 'courses', label: 'Cours', icon: IconBookCourse({ size: 18 }) },
  { id: 'practice', label: 'Exercices', icon: IconOpenBook({ size: 18 }) },
  { id: 'exercises', label: 'Exercices à rendre', icon: IconNotebook({ size: 18 }) },
  { id: 'submissions', label: 'Mes rendus', icon: IconPaperPlane({ size: 18 }) },
  { id: 'videos', label: 'Vidéos', icon: IconFilm({ size: 18 }) },
  { id: 'announcements', label: 'Annonces', icon: IconSpeaker({ size: 18 }) },
];

export function createStudentView({ profile }) {
  const root = h('div');
  const contentHost = h('div');
  let alive = true;
  let active = 'overview';
  let subPage = null;
  let loading = true;
  let noteMax = getSettingsState().noteMax;

  let courses = [];
  let practiceExercises = [];
  let exercises = [];
  let submissions = [];
  let videos = [];
  let announcements = [];
  let mailRecipients = [];
  let activeChildCtrl = null;

  function destroyChildCtrl() {
    if (activeChildCtrl?.cleanup) activeChildCtrl.cleanup();
    activeChildCtrl = null;
  }

  function updateBreadcrumb(label) {
    subPage = label ?? null;
    const navEl = root.querySelector('.topbar-breadcrumb');
    if (!navEl) return;
    const currentLabel = active === 'settings'
      ? 'Paramètres'
      : (NAV.find((e) => e.id === active)?.label ?? 'Vue générale');
    const nodes = [];
    const canRoot = active !== 'overview' || Boolean(subPage);
    if (canRoot) {
      nodes.push(
        h('button', { type: 'button', className: 'topbar-crumb-link', onClick: () => navigateTab('overview') }, 'Élève'),
      );
    } else {
      nodes.push(h('span', { className: 'topbar-crumb-root' }, 'Élève'));
    }
    nodes.push(ChevronRight({ size: 14, className: 'topbar-crumb-sep' }));
    if (subPage) {
      nodes.push(
        h('button', { type: 'button', className: 'topbar-crumb-link', onClick: () => navigateTab(active) }, currentLabel),
        ChevronRight({ size: 14, className: 'topbar-crumb-sep' }),
        h('span', { className: 'topbar-crumb-current' }, subPage),
      );
    } else {
      nodes.push(h('span', { className: 'topbar-crumb-current' }, currentLabel));
    }
    replaceContent(navEl, ...nodes);
  }

  function openSubmitModal(exercise) {
    let note = '';
    let file = null;
    let error = null;
    let busy = false;

    openModal({
      title: exercise.title,
      render: (close) => {
        const box = h('div');
        const noteInput = h('textarea', {
          rows: 4,
          maxLength: noteMax,
          value: note,
          placeholder: 'Précisions ou réponse rédigée…',
          onInput: (e) => { note = e.currentTarget.value; },
        });
        const fileChipSlot = h('div');
        const errSlot = h('div');
        const fileInput = h('input', {
          type: 'file',
          accept: '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx',
          onChange: (e) => {
            file = e.currentTarget.files?.[0] ?? null;
            replaceContent(fileChipSlot, file ? h('small', { className: 'file-chip' }, h('span', null, file.name)) : null);
          },
        });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const sendBtn = h('button', {
          className: 'btn btn-primary',
          type: 'button',
          onClick: async () => {
            if (busy) return;
            busy = true;
            error = null;
            fileInput.disabled = true;
            cancelBtn.disabled = true;
            sendBtn.disabled = true;
            sendBtn.textContent = 'Envoi…';
            replaceContent(errSlot);

            let filePath = null;
            if (file) {
              const uploaded = await uploadSchoolFile(file, 'submissions', profile.id);
              if (uploaded.error || !uploaded.path) {
                busy = false;
                fileInput.disabled = false;
                cancelBtn.disabled = false;
                sendBtn.disabled = false;
                sendBtn.textContent = 'Envoyer le rendu';
                error = uploaded.error ?? 'Votre fichier n’a pas pu être envoyé. Réessayez.';
                replaceContent(errSlot, h('div', { className: 'form-error' }, error));
                return;
              }
              filePath = uploaded.path;
            }
            try {
              const created = await addDoc(collection(db, 'submissions'), {
                exercise_id: exercise.id,
                student_id: profile.id,
                note: note.trim() ? note.trim() : null,
                attachment_url: filePath,
                status: 'submitted',
                created_at: serverTimestamp(),
              });
              submissions = [
                {
                  id: created.id,
                  exercise_id: exercise.id,
                  student_id: profile.id,
                  note: note.trim() ? note.trim() : null,
                  attachment_url: filePath,
                  status: 'submitted',
                  grade: null,
                  feedback: null,
                  created_at: new Date().toISOString(),
                },
                ...submissions,
              ];
              busy = false;
              close();
              renderTabContent();
            } catch {
              if (filePath) await removeSchoolFile(filePath);
              busy = false;
              fileInput.disabled = false;
              cancelBtn.disabled = false;
              sendBtn.disabled = false;
              sendBtn.textContent = 'Envoyer le rendu';
              error = 'L’envoi a échoué. Vérifiez votre connexion et réessayez.';
              replaceContent(errSlot, h('div', { className: 'form-error' }, error));
            }
          },
        }, 'Envoyer le rendu');

        box.append(
          h('p', { className: 'modal-sub' }, `Échéance : ${formatDateTime(exercise.due_at)}`),
          h('label', { className: 'field' }, h('span', { className: 'field-label' }, h('span', null, 'Note d’accompagnement'), h('em', null, `${noteMax} car. max`)), noteInput),
          h('label', { className: 'field' }, h('span', { className: 'field-label' }, h('span', null, 'Pièce jointe (PDF, image, Word)')), fileInput),
          fileChipSlot,
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, sendBtn),
        );
        return box;
      },
    });
  }

  function openVideoModal(video) {
    openModal({
      title: video.title,
      wide: true,
      render: () => {
        const frame = h('div', { className: 'video-frame' }, h('div', { className: 'boot', style: { minHeight: '100%' } }, 'Chargement de la vidéo…'));
        void createSchoolFileUrl(video.url).then((url) => {
          if (!frame.isConnected) return;
          if (url) {
            replaceContent(frame, h('video', { src: url, controls: true, autoplay: true, playsInline: true, style: { width: '100%', height: '100%', background: '#000' } }));
          } else {
            replaceContent(frame, h('div', { className: 'boot', style: { minHeight: '100%' } }, 'Vidéo indisponible.'));
          }
        });
        return h(
          'div',
          null,
          frame,
          video.description ? h('p', { className: 'modal-sub', style: { marginTop: '14px', marginBottom: '0' } }, video.description) : null,
        );
      },
    });
  }

  function renderOverview() {
    const submittedIds = new Set(submissions.map((item) => item.exercise_id));
    const pending = exercises.filter((item) => !submittedIds.has(item.id));
    const firstName = profile.full_name.split(' ')[0] || profile.full_name;
    const recentAnn = announcements.slice(0, 3);

    return h(
      'div',
      null,
      PageHeader({
        title: `Bonjour, ${firstName}`,
        subtitle: `${profile.identifiant ?? identifierOf(profile.email)} · ${profile.track === 'renforcement' ? 'En renforcement' : 'En cours'}`,
        action: h(
          'button',
          { className: 'btn btn-primary', type: 'button', onClick: () => navigateTab('exercises') },
          'Exercices à rendre ',
          ArrowRight({ size: 14 }),
        ),
      }),
      KpiStrip({
        items: [
          { label: 'Cours', value: courses.length },
          { label: 'Exercices', value: practiceExercises.length },
          { label: 'À rendre', value: pending.length },
          { label: 'Rendus', value: submissions.length },
          { label: 'Vidéos', value: videos.length },
        ],
      }),
      h(
        'div',
        { className: 'workspace-grid' },
        h(
          'section',
          { className: 'panel' },
          h(
            'div',
            { className: 'panel-head' },
            h('h2', null, 'À rendre prochainement'),
            pending.length > 0
              ? h('button', { className: 'link', type: 'button', onClick: () => navigateTab('exercises') }, 'Tout voir')
              : null,
          ),
          pending.length === 0
            ? EmptyState({ icon: IconOpenBook({ size: 24 }), title: 'Aucun devoir en attente', hint: 'Tous les exercices assignés à votre classe ont été rendus.' })
            : h(
                'div',
                null,
                ...pending.slice(0, 5).map((item) =>
                  h(
                    'div',
                    { className: 'row' },
                    h('div', null, h('strong', null, item.title), MetaLine({ items: [`Échéance : ${formatDate(item.due_at)}`] })),
                    h('button', { className: 'btn btn-small btn-primary', type: 'button', onClick: () => openSubmitModal(item) }, 'Rendre'),
                  ),
                ),
              ),
        ),
        h(
          'section',
          { className: 'panel' },
          h(
            'div',
            { className: 'panel-head' },
            h('h2', null, 'Annonces récentes'),
            recentAnn.length > 0
              ? h('button', { className: 'link', type: 'button', onClick: () => navigateTab('announcements') }, 'Toutes les annonces')
              : null,
          ),
          recentAnn.length === 0
            ? EmptyState({ icon: IconSpeaker({ size: 24 }), title: 'Aucune annonce' })
            : h(
                'div',
                null,
                ...recentAnn.map((item) =>
                  h(
                    'div',
                    { className: 'row' },
                    h(
                      'div',
                      null,
                      h('strong', null, item.title),
                      h('small', null, `${item.body.slice(0, 110)}${item.body.length > 110 ? '…' : ''}`),
                      MetaLine({ items: [formatDate(item.created_at)] }),
                    ),
                  ),
                ),
              ),
        ),
      ),
    );
  }

  function renderResourcesScreen({ title, subtitle, searchPlaceholder, emptyTitle, emptyIcon, items }) {
    let queryText = '';
    let subjectFilter = 'all';
    const subjects = [...new Set(items.map((i) => i.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const cardsHost = h('div');

    function draw() {
      const q = queryText.trim().toLowerCase();
      const filtered = items.filter((item) => {
        if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
        if (q && !item.title.toLowerCase().includes(q) && !(item.description ?? '').toLowerCase().includes(q) && !(item.subject ?? '').toLowerCase().includes(q)) return false;
        return true;
      });
      if (filtered.length === 0) {
        replaceContent(cardsHost, EmptyState({ icon: emptyIcon, title: emptyTitle }));
        return;
      }
      replaceContent(
        cardsHost,
        h(
          'div',
          { className: 'cards' },
          ...filtered.map((item) => {
            const isExternal = Boolean(item.attachment_url && item.attachment_url.startsWith('http'));
            return h(
              'article',
              { className: 'card' },
              h('div', { className: 'card-top' }, MetaLine({ items: [item.subject, formatDate(item.created_at)] })),
              h('h3', null, item.title),
              item.description ? h('p', null, item.description) : null,
              item.attachment_url
                ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: item.attachment_name ?? item.title }))
                : null,
              item.attachment_url
                ? h(
                    'div',
                    { className: 'card-actions' },
                    h('span'),
                    h(
                      'button',
                      {
                        className: 'btn btn-primary btn-small',
                        type: 'button',
                        onClick: () => void openSchoolFile(item.attachment_url, item.attachment_name ?? item.title),
                      },
                      isExternal ? ExternalLink({ size: 13 }) : Download({ size: 13 }),
                      isExternal ? ' Ouvrir' : ' Télécharger',
                    ),
                  )
                : null,
            );
          }),
        ),
      );
    }

    draw();
    return h(
      'div',
      null,
      PageHeader({ title, subtitle }),
      items.length > 0
        ? h(
            'div',
            { className: 'toolbar' },
            SearchBar({ value: queryText, onChange: (val) => { queryText = val; draw(); }, placeholder: searchPlaceholder, label: searchPlaceholder }),
            subjects.length > 1
              ? h(
                  'select',
                  {
                    className: 'filter-select',
                    'aria-label': 'Filtrer par matière',
                    onChange: (e) => { subjectFilter = e.currentTarget.value; draw(); },
                  },
                  h('option', { value: 'all' }, `Toutes les matières (${items.length})`),
                  ...subjects.map((subj) => h('option', { value: subj }, `${subj} (${items.filter((i) => i.subject === subj).length})`)),
                )
              : null,
          )
        : null,
      cardsHost,
    );
  }

  function renderExercisesScreen() {
    const submittedIds = new Set(submissions.map((item) => item.exercise_id));
    let filter = 'all';
    let queryText = '';
    const cardsHost = h('div');
    const toolbarSlot = h('div');

    const todoCount = exercises.filter((item) => !submittedIds.has(item.id)).length;
    const doneCount = exercises.length - todoCount;

    function drawToolbar() {
      replaceContent(
        toolbarSlot,
        h(
          'div',
          { className: 'toolbar' },
          SearchBar({ value: queryText, onChange: (val) => { queryText = val; drawCards(); }, placeholder: 'Rechercher un exercice à rendre…', label: 'Rechercher un exercice à rendre' }),
          FilterTabs({
            label: 'Filtrer par état',
            value: filter,
            onChange: (next) => { filter = next; drawToolbar(); drawCards(); },
            options: [
              { id: 'all', label: 'Tous', count: exercises.length },
              { id: 'todo', label: 'À faire', count: todoCount },
              { id: 'done', label: 'Rendus', count: doneCount },
            ],
          }),
        ),
      );
    }

    function drawCards() {
      const q = queryText.trim().toLowerCase();
      const filtered = exercises.filter((item) => {
        const done = submittedIds.has(item.id);
        if (filter === 'todo' && done) return false;
        if (filter === 'done' && !done) return false;
        if (q && !item.title.toLowerCase().includes(q) && !item.instruction.toLowerCase().includes(q)) return false;
        return true;
      });
      if (filtered.length === 0) {
        replaceContent(cardsHost, EmptyState({ icon: IconNotebook({ size: 24 }), title: 'Aucun exercice à rendre' }));
        return;
      }
      replaceContent(
        cardsHost,
        h(
          'div',
          { className: 'cards' },
          ...filtered.map((item) => {
            const done = submittedIds.has(item.id);
            return h(
              'article',
              { className: 'card' },
              h(
                'div',
                { className: 'card-top' },
                Badge({ tone: done ? 'green' : 'amber', children: done ? 'Rendu' : 'À faire' }),
                h('small', null, `Pour le ${formatDate(item.due_at)}`),
              ),
              h('h3', null, item.title),
              h('p', null, item.instruction),
              item.attachment_url
                ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: item.title }))
                : null,
              item.attachment_url || !done
                ? h(
                    'div',
                    { className: 'card-actions' },
                    item.attachment_url
                      ? h('button', { className: 'link', type: 'button', onClick: () => void openSchoolFile(item.attachment_url, item.title) }, 'Document joint ', ExternalLink({ size: 13 }))
                      : h('span'),
                    !done
                      ? h('button', { className: 'btn btn-primary btn-small', type: 'button', onClick: () => openSubmitModal(item) }, 'Rendre')
                      : null,
                  )
                : null,
            );
          }),
        ),
      );
    }

    drawToolbar();
    drawCards();
    return h('div', null, PageHeader({ title: 'Exercices à rendre' }), toolbarSlot, cardsHost);
  }

  function renderSubmissionsScreen() {
    let filter = 'all';
    const titleOf = (id) => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';
    const toolbarSlot = h('div');
    const bodyHost = h('div');

    function drawToolbar() {
      replaceContent(
        toolbarSlot,
        h(
          'div',
          { className: 'toolbar' },
          FilterTabs({
            label: 'Filtrer les rendus',
            value: filter,
            onChange: (next) => { filter = next; drawToolbar(); drawRows(); },
            options: [
              { id: 'all', label: 'Tous', count: submissions.length },
              { id: 'pending', label: 'En attente', count: submissions.filter((s) => s.status === 'submitted').length },
              { id: 'graded', label: 'Traités', count: submissions.filter((s) => s.status === 'graded').length },
            ],
          }),
        ),
      );
    }

    function drawRows() {
      const filtered = submissions.filter((item) => {
        if (filter === 'pending' && item.status !== 'submitted') return false;
        if (filter === 'graded' && item.status !== 'graded') return false;
        return true;
      });
      if (filtered.length === 0) {
        replaceContent(bodyHost, EmptyState({ icon: IconPaperPlane({ size: 24 }), title: 'Aucun rendu' }));
        return;
      }
      replaceContent(
        bodyHost,
        h(
          'div',
          { className: 'panel' },
          ...filtered.map((item) =>
            h(
              'div',
              { className: 'row' },
              h(
                'div',
                null,
                h('strong', null, titleOf(item.exercise_id)),
                MetaLine({
                  items: [
                    `Envoyé le ${formatDateTime(item.created_at)}`,
                    item.note ? `« ${item.note.slice(0, 80)}${item.note.length > 80 ? '…' : ''} »` : null,
                  ],
                }),
                item.status === 'graded' && item.feedback ? h('small', { className: 'feedback-line' }, `Retour : « ${item.feedback} »`) : null,
                item.attachment_url
                  ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: `Rendu · ${titleOf(item.exercise_id)}`, compact: true }))
                  : null,
              ),
              item.status === 'graded' ? Badge({ tone: 'green', children: 'Traité' }) : Badge({ tone: 'blue', children: 'En attente' }),
            ),
          ),
        ),
      );
    }

    drawToolbar();
    drawRows();
    return h('div', null, PageHeader({ title: 'Mes rendus' }), toolbarSlot, bodyHost);
  }

  function renderVideosScreen() {
    let queryText = '';
    const cardsHost = h('div');
    function draw() {
      const q = queryText.trim().toLowerCase();
      const filtered = videos.filter((v) => !q || v.title.toLowerCase().includes(q) || (v.description ?? '').toLowerCase().includes(q));
      if (filtered.length === 0) {
        replaceContent(cardsHost, EmptyState({ icon: IconFilm({ size: 24 }), title: 'Aucune vidéo' }));
        return;
      }
      replaceContent(
        cardsHost,
        h(
          'div',
          { className: 'cards' },
          ...filtered.map((item) =>
            h(
              'article',
              { className: 'card' },
              h('div', { className: 'card-top' }, MetaLine({ items: [item.class_id ? 'Votre classe' : 'Toutes classes', formatDate(item.created_at)] })),
              h('h3', null, item.title),
              item.description ? h('p', null, item.description) : null,
              h(
                'div',
                { className: 'card-actions' },
                h('span'),
                h('button', { className: 'btn btn-primary btn-small', type: 'button', onClick: () => openVideoModal(item) }, Play({ size: 13 }), ' Regarder'),
              ),
            ),
          ),
        ),
      );
    }
    draw();
    return h(
      'div',
      null,
      PageHeader({ title: 'Vidéos' }),
      videos.length > 0
        ? h('div', { className: 'toolbar' }, SearchBar({ value: queryText, onChange: (val) => { queryText = val; draw(); }, placeholder: 'Rechercher une vidéo…', label: 'Rechercher une vidéo' }))
        : null,
      cardsHost,
    );
  }

  function renderAnnouncementsScreen() {
    return h(
      'div',
      null,
      PageHeader({ title: 'Annonces' }),
      announcements.length === 0
        ? EmptyState({ icon: IconSpeaker({ size: 24 }), title: 'Aucune annonce' })
        : h(
            'div',
            { className: 'cards' },
            ...announcements.map((item) =>
              h('article', { className: 'card' }, MetaLine({ items: [formatDate(item.created_at)] }), h('h3', null, item.title), h('p', null, item.body)),
            ),
          ),
    );
  }

  function renderTabContent() {
    destroyChildCtrl();
    let contentNode;
    if (active === 'settings') {
      activeChildCtrl = createSettingsView({ profile, onSectionChange: updateBreadcrumb });
      contentNode = activeChildCtrl.el;
    } else if (active === 'mailbox') {
      activeChildCtrl = createMailboxView({
        profile,
        recipients: mailRecipients,
        subtitle: 'Écrire à vos professeurs ou à l’administration (texte uniquement)',
        emptyRecipientsText: 'Aucun professeur ou administrateur disponible pour le moment.',
        onDetailChange: updateBreadcrumb,
      });
      contentNode = activeChildCtrl.el;
    } else if (active === 'courses') {
      contentNode = renderResourcesScreen({
        title: 'Cours',
        subtitle: 'Libre accès · sans échéance',
        searchPlaceholder: 'Rechercher un cours…',
        emptyTitle: 'Aucun cours publié pour votre classe',
        emptyIcon: IconBookCourse({ size: 24 }),
        items: courses,
      });
    } else if (active === 'practice') {
      contentNode = renderResourcesScreen({
        title: 'Exercices',
        subtitle: 'Libre accès · sans rendu obligatoire',
        searchPlaceholder: 'Rechercher un exercice…',
        emptyTitle: 'Aucun exercice en libre accès',
        emptyIcon: IconOpenBook({ size: 24 }),
        items: practiceExercises,
      });
    } else if (active === 'exercises') {
      contentNode = renderExercisesScreen();
    } else if (active === 'submissions') {
      contentNode = renderSubmissionsScreen();
    } else if (active === 'videos') {
      contentNode = renderVideosScreen();
    } else if (active === 'announcements') {
      contentNode = renderAnnouncementsScreen();
    } else {
      contentNode = renderOverview();
    }

    replaceContent(contentHost, contentNode);
  }

  function navigateTab(id) {
    if (active === id && activeChildCtrl?.reset) {
      subPage = null;
      activeChildCtrl.reset();
      updateBreadcrumb(null);
      return;
    }
    active = id;
    subPage = null;
    renderShell();
  }

  function renderShell() {
    if (loading) {
      replaceContent(root, h('div', { className: 'boot' }, 'Chargement de votre espace…'));
      return;
    }
    renderTabContent();
    replaceContent(
      root,
      AppShell({
        profile,
        nav: NAV,
        active,
        subPage,
        onNavigate: navigateTab,
        children: contentHost,
      }),
    );
  }

  const unsubSettings = subscribeSettings((snap) => {
    noteMax = snap.noteMax;
  });
  void loadSettingsForUser(profile.id);

  void (async () => {
    if (!profile.class_id) {
      loading = false;
      if (alive) renderShell();
      return;
    }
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
      if (!alive) return;

      mailRecipients = recipients;
      courses = crsSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: data.subject ?? null,
            title: String(data.title ?? ''),
            description: data.description ?? null,
            attachment_url: data.attachment_url ?? null,
            attachment_name: data.attachment_name ?? null,
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      practiceExercises = pracSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: data.subject ?? null,
            title: String(data.title ?? ''),
            description: data.description ?? null,
            attachment_url: data.attachment_url ?? null,
            attachment_name: data.attachment_name ?? null,
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      exercises = exSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            title: String(data.title ?? ''),
            instruction: String(data.instruction ?? ''),
            due_at: String(data.due_at ?? ''),
            attachment_url: data.attachment_url ?? null,
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => a.due_at.localeCompare(b.due_at));

      submissions = subSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            exercise_id: String(data.exercise_id ?? ''),
            student_id: String(data.student_id ?? ''),
            note: data.note ?? null,
            attachment_url: data.attachment_url ?? null,
            status: data.status === 'graded' ? 'graded' : 'submitted',
            grade: typeof data.grade === 'number' ? data.grade : null,
            feedback: data.feedback ?? null,
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      const videoMap = new Map();
      for (const d of [...vidAllSnap.docs, ...vidClassSnap.docs]) {
        const data = d.data();
        videoMap.set(d.id, {
          id: d.id,
          teacher_id: String(data.teacher_id ?? ''),
          class_id: data.class_id ?? null,
          title: String(data.title ?? ''),
          description: data.description ?? null,
          url: String(data.url ?? ''),
          created_at: timestampToIso(data.created_at),
        });
      }
      videos = [...videoMap.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));

      announcements = annSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          author_id: String(data.author_id ?? ''),
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          created_at: timestampToIso(data.created_at),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'student_workspace');
    } finally {
      loading = false;
      if (alive) renderShell();
    }
  })();

  renderShell();

  return {
    el: root,
    updateProfile(nextProfile) {
      profile = nextProfile;
      renderShell();
    },
    cleanup() {
      alive = false;
      destroyChildCtrl();
      unsubSettings();
    },
  };
}
