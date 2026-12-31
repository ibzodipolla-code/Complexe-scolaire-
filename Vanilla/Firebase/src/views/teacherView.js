import { h, replaceContent } from '../core/dom.js';
import {
  ChevronRight,
  Download,
  ExternalLink,
  FileSearch,
  IconBell,
  IconBookCourse,
  IconChat,
  IconDashboardSquares,
  IconEvaluation,
  IconFileCheck,
  IconMail,
  IconNotebook,
  IconOpenBook,
  IconPlayScreen,
  IconUsers,
  Plus,
} from '../core/icons.js';
import { analyzeSubmissionText, computeCohortMatches } from '../lib/aiDetector.js';
import { downloadClassRosterPdf } from '../lib/classPdf.js';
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
  OperationType,
  orderBy,
  query,
  serverTimestamp,
  timestampToIso,
  updateDoc,
  where,
} from '../lib/firebase.js';
import { fetchProfilesOfStudents, fetchTeacherAssignments } from '../lib/school.js';
import { loadSettingsForUser } from '../lib/settings.js';
import { openSchoolFile, removeSchoolFile, uploadSchoolFile } from '../lib/storage.js';
import { extractTextFromStoredAttachment } from '../lib/submissionText.js';
import { formatDate, formatDateTime, identifierOf } from '../lib/types.js';
import { AiDetectionPanel, AiVerdictBadge, openAiAnalyzerModal } from '../components/aiPanel.js';
import {
  AttachmentPreview,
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

const NAV = [
  { id: 'overview', label: 'Vue générale', icon: IconDashboardSquares({ size: 18 }) },
  { id: 'messenger', label: 'Messagerie', icon: IconChat({ size: 18 }) },
  { id: 'mailbox', label: 'Boîte mail', icon: IconMail({ size: 18 }) },
  { id: 'courses', label: 'Cours', icon: IconBookCourse({ size: 18 }) },
  { id: 'practice', label: 'Exercices', icon: IconOpenBook({ size: 18 }) },
  { id: 'exercises', label: 'Exercices à rendre', icon: IconNotebook({ size: 18 }) },
  { id: 'submissions', label: 'Rendus', icon: IconFileCheck({ size: 18 }) },
  { id: 'evaluations', label: 'Évaluations', icon: IconEvaluation({ size: 18 }) },
  { id: 'students', label: 'Élèves', icon: IconUsers({ size: 18 }) },
  { id: 'videos', label: 'Vidéos', icon: IconPlayScreen({ size: 18 }) },
  { id: 'announcements', label: 'Annonces', icon: IconBell({ size: 18 }) },
];

const EVALUATION_LABELS = {
  devoir: 'Devoir',
  controle: 'Contrôle',
  composition: 'Composition',
  examen: 'Examen',
};

export function createTeacherView({ profile }) {
  const root = h('div');
  const contentHost = h('div');
  let alive = true;
  let active = 'overview';
  let subPage = null;
  let loading = true;

  let classes = [];
  let myClassIds = [];
  let students = [];
  let courses = [];
  let practiceExercises = [];
  let exercises = [];
  let evaluations = [];
  let submissions = [];
  let videos = [];
  let announcements = [];
  let activeChildCtrl = null;

  function destroyChildCtrl() {
    if (activeChildCtrl?.cleanup) activeChildCtrl.cleanup();
    activeChildCtrl = null;
  }

  function classNameOf(id) {
    return classes.find((item) => item.id === id)?.name ?? 'Toutes classes';
  }

  function availableClasses() {
    const mine = classes.filter((c) => myClassIds.includes(c.id));
    return mine.length > 0 ? mine : classes;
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
      nodes.push(h('button', { type: 'button', className: 'topbar-crumb-link', onClick: () => navigateTab('overview') }, 'Professeur'));
    } else {
      nodes.push(h('span', { className: 'topbar-crumb-root' }, 'Professeur'));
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

  /* ---------- Modals de création & correction ---------- */

  function openOpenResourceModal({ collectionName, category, modalTitle, titlePlaceholder, onCreated }) {
    const avail = availableClasses();
    let title = '';
    let description = '';
    let classId = avail[0]?.id ?? '';
    let subject = profile.subject ?? '';
    let file = null;
    let linkUrl = '';
    let busy = false;

    openModal({
      title: modalTitle,
      render: (close) => {
        const chipSlot = h('div');
        const errSlot = h('div');
        const titleInput = h('input', { required: true, value: title, placeholder: titlePlaceholder, onInput: (e) => { title = e.currentTarget.value; } });
        const classSelect = h('select', { value: classId, onChange: (e) => { classId = e.currentTarget.value; } }, ...avail.map((c) => h('option', { value: c.id }, c.name)));
        const subjectInput = h('input', { value: subject, placeholder: 'Ex. Physique-Chimie', onInput: (e) => { subject = e.currentTarget.value; } });
        const descInput = h('textarea', { rows: 3, value: description, placeholder: 'Contenu ou chapitres…', onInput: (e) => { description = e.currentTarget.value; } });
        const fileInput = h('input', {
          type: 'file',
          accept: '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx',
          onChange: (e) => {
            file = e.currentTarget.files?.[0] ?? null;
            replaceContent(chipSlot, file ? h('small', { className: 'file-chip' }, h('span', null, file.name)) : null);
          },
        });
        const linkInput = h('input', { value: linkUrl, placeholder: 'https://…', onInput: (e) => { linkUrl = e.currentTarget.value; } });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Publier');

        return h(
          'form',
          {
            onSubmit: async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!classId) {
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'Choisissez une classe.'));
                return;
              }
              busy = true;
              cancelBtn.disabled = true;
              submitBtn.disabled = true;
              submitBtn.textContent = 'Publication…';
              replaceContent(errSlot);

              let attachmentPath = linkUrl.trim() || null;
              const attachmentName = file ? file.name : null;
              if (file) {
                const uploaded = await uploadSchoolFile(file, category, profile.id);
                if (uploaded.error || !uploaded.path) {
                  busy = false;
                  cancelBtn.disabled = false;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Publier';
                  replaceContent(errSlot, h('div', { className: 'form-error' }, uploaded.error ?? 'Le fichier n’a pas pu être envoyé.'));
                  return;
                }
                attachmentPath = uploaded.path;
              }
              const cleanSubject = subject.trim() || null;
              const cleanDescription = description.trim() || null;
              try {
                const docRef = await addDoc(collection(db, collectionName), {
                  class_id: classId,
                  teacher_id: profile.id,
                  subject: cleanSubject,
                  title: title.trim(),
                  description: cleanDescription,
                  attachment_url: attachmentPath,
                  attachment_name: attachmentName,
                  created_at: serverTimestamp(),
                });
                onCreated({
                  id: docRef.id,
                  class_id: classId,
                  teacher_id: profile.id,
                  subject: cleanSubject,
                  title: title.trim(),
                  description: cleanDescription,
                  attachment_url: attachmentPath,
                  attachment_name: attachmentName,
                  created_at: new Date().toISOString(),
                });
                busy = false;
                close();
                renderTabContent();
              } catch {
                if (file && attachmentPath) await removeSchoolFile(attachmentPath);
                busy = false;
                cancelBtn.disabled = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Publier';
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'La publication a échoué. Réessayez.'));
              }
            },
          },
          Field({ label: 'Titre', control: titleInput }),
          h('div', { className: 'form-grid' }, Field({ label: 'Classe', control: classSelect }), Field({ label: 'Matière', hint: 'facultatif', control: subjectInput })),
          Field({ label: 'Description', hint: 'facultatif', control: descInput }),
          Field({ label: 'Fichier', hint: 'PDF/Word ≤ 550 Ko ou image', control: fileInput }),
          Field({ label: 'Ou lien document', hint: 'facultatif', control: linkInput }),
          chipSlot,
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
        );
      },
    });
  }

  function openExerciseModal() {
    const avail = availableClasses();
    let title = '';
    let instruction = '';
    let classId = avail[0]?.id ?? '';
    let dueAt = '';
    let file = null;
    let linkUrl = '';
    let busy = false;

    openModal({
      title: 'Nouvel exercice à rendre',
      render: (close) => {
        const chipSlot = h('div');
        const errSlot = h('div');
        const titleInput = h('input', { required: true, value: title, placeholder: 'Ex. Devoir de physique n°2', onInput: (e) => { title = e.currentTarget.value; } });
        const instrInput = h('textarea', { required: true, rows: 4, value: instruction, placeholder: 'Instructions détaillées…', onInput: (e) => { instruction = e.currentTarget.value; } });
        const classSelect = h('select', { value: classId, onChange: (e) => { classId = e.currentTarget.value; } }, ...avail.map((c) => h('option', { value: c.id }, c.name)));
        const dueInput = h('input', { required: true, type: 'datetime-local', value: dueAt, onInput: (e) => { dueAt = e.currentTarget.value; } });
        const fileInput = h('input', {
          type: 'file',
          accept: '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx',
          onChange: (e) => {
            file = e.currentTarget.files?.[0] ?? null;
            replaceContent(chipSlot, file ? h('small', { className: 'file-chip' }, h('span', null, file.name)) : null);
          },
        });
        const linkInput = h('input', { value: linkUrl, placeholder: 'https://…', onInput: (e) => { linkUrl = e.currentTarget.value; } });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Publier');

        return h(
          'form',
          {
            onSubmit: async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!dueAt || !classId) {
                replaceContent(errSlot, h('div', { className: 'form-error' }, !dueAt ? 'Choisissez une échéance.' : 'Choisissez une classe.'));
                return;
              }
              busy = true;
              cancelBtn.disabled = true;
              submitBtn.disabled = true;
              submitBtn.textContent = 'Publication…';
              replaceContent(errSlot);

              let attachmentPath = linkUrl.trim() || null;
              if (file) {
                const uploaded = await uploadSchoolFile(file, 'exercises', profile.id);
                if (uploaded.error || !uploaded.path) {
                  busy = false;
                  cancelBtn.disabled = false;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Publier';
                  replaceContent(errSlot, h('div', { className: 'form-error' }, uploaded.error ?? 'Le fichier n’a pas pu être envoyé.'));
                  return;
                }
                attachmentPath = uploaded.path;
              }
              const isoDue = new Date(dueAt).toISOString();
              try {
                const docRef = await addDoc(collection(db, 'exercises'), {
                  class_id: classId,
                  teacher_id: profile.id,
                  title: title.trim(),
                  instruction: instruction.trim(),
                  due_at: isoDue,
                  attachment_url: attachmentPath,
                  created_at: serverTimestamp(),
                });
                exercises = [
                  {
                    id: docRef.id,
                    class_id: classId,
                    teacher_id: profile.id,
                    title: title.trim(),
                    instruction: instruction.trim(),
                    due_at: isoDue,
                    attachment_url: attachmentPath,
                    created_at: new Date().toISOString(),
                  },
                  ...exercises,
                ];
                busy = false;
                close();
                renderTabContent();
              } catch {
                if (file && attachmentPath) await removeSchoolFile(attachmentPath);
                busy = false;
                cancelBtn.disabled = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Publier';
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'L’exercice n’a pas pu être publié. Réessayez.'));
              }
            },
          },
          Field({ label: 'Titre', control: titleInput }),
          Field({ label: 'Consigne', control: instrInput }),
          h('div', { className: 'form-grid' }, Field({ label: 'Classe', control: classSelect }), Field({ label: 'Échéance', control: dueInput })),
          Field({ label: 'Fichier', hint: 'PDF/Word ≤ 550 Ko ou image', control: fileInput }),
          Field({ label: 'Ou lien document', hint: 'facultatif', control: linkInput }),
          chipSlot,
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
        );
      },
    });
  }

  function openEvaluationModal() {
    const avail = availableClasses();
    let title = '';
    let evalType = 'devoir';
    let classId = avail[0]?.id ?? '';
    let subject = profile.subject ?? '';
    let plannedDate = '';
    let description = '';
    let file = null;
    let linkUrl = '';
    let busy = false;

    openModal({
      title: 'Nouvelle évaluation',
      render: (close) => {
        const chipSlot = h('div');
        const errSlot = h('div');
        const titleInput = h('input', { required: true, value: title, placeholder: 'Ex. Devoir surveillé n°1', onInput: (e) => { title = e.currentTarget.value; } });
        const typeSelect = h(
          'select',
          { value: evalType, onChange: (e) => { evalType = e.currentTarget.value; } },
          h('option', { value: 'devoir' }, 'Devoir'),
          h('option', { value: 'controle' }, 'Contrôle'),
          h('option', { value: 'composition' }, 'Composition'),
          h('option', { value: 'examen' }, 'Examen'),
        );
        const classSelect = h('select', { value: classId, onChange: (e) => { classId = e.currentTarget.value; } }, ...avail.map((c) => h('option', { value: c.id }, c.name)));
        const subjectInput = h('input', { value: subject, placeholder: 'Ex. Mathématiques', onInput: (e) => { subject = e.currentTarget.value; } });
        const dateInput = h('input', { type: 'date', value: plannedDate, onInput: (e) => { plannedDate = e.currentTarget.value; } });
        const descInput = h('textarea', { rows: 3, value: description, placeholder: 'Durée, barème, notes internes…', onInput: (e) => { description = e.currentTarget.value; } });
        const fileInput = h('input', {
          type: 'file',
          accept: '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx',
          onChange: (e) => {
            file = e.currentTarget.files?.[0] ?? null;
            replaceContent(chipSlot, file ? h('small', { className: 'file-chip' }, h('span', null, file.name)) : null);
          },
        });
        const linkInput = h('input', { value: linkUrl, placeholder: 'https://…', onInput: (e) => { linkUrl = e.currentTarget.value; } });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Enregistrer');

        return h(
          'form',
          {
            onSubmit: async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!classId) {
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'Choisissez une classe.'));
                return;
              }
              busy = true;
              cancelBtn.disabled = true;
              submitBtn.disabled = true;
              submitBtn.textContent = 'Enregistrement…';
              replaceContent(errSlot);

              let attachmentPath = linkUrl.trim() || null;
              const attachmentName = file ? file.name : null;
              if (file) {
                const uploaded = await uploadSchoolFile(file, 'evaluations', profile.id);
                if (uploaded.error || !uploaded.path) {
                  busy = false;
                  cancelBtn.disabled = false;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Enregistrer';
                  replaceContent(errSlot, h('div', { className: 'form-error' }, uploaded.error ?? 'Le fichier n’a pas pu être envoyé.'));
                  return;
                }
                attachmentPath = uploaded.path;
              }
              const cleanSubject = subject.trim() || null;
              const cleanDescription = description.trim() || null;
              const plannedIso = plannedDate ? new Date(`${plannedDate}T08:00:00`).toISOString() : null;
              try {
                const docRef = await addDoc(collection(db, 'evaluations'), {
                  class_id: classId,
                  teacher_id: profile.id,
                  subject: cleanSubject,
                  eval_type: evalType,
                  title: title.trim(),
                  description: cleanDescription,
                  planned_at: plannedIso,
                  attachment_url: attachmentPath,
                  attachment_name: attachmentName,
                  created_at: serverTimestamp(),
                });
                evaluations = [
                  {
                    id: docRef.id,
                    class_id: classId,
                    teacher_id: profile.id,
                    subject: cleanSubject,
                    eval_type: evalType,
                    title: title.trim(),
                    description: cleanDescription,
                    planned_at: plannedIso,
                    attachment_url: attachmentPath,
                    attachment_name: attachmentName,
                    created_at: new Date().toISOString(),
                  },
                  ...evaluations,
                ];
                busy = false;
                close();
                renderTabContent();
              } catch {
                if (file && attachmentPath) await removeSchoolFile(attachmentPath);
                busy = false;
                cancelBtn.disabled = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Enregistrer';
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'L’évaluation n’a pas pu être enregistrée. Réessayez.'));
              }
            },
          },
          Field({ label: 'Titre', control: titleInput }),
          h('div', { className: 'form-grid' }, Field({ label: 'Type', control: typeSelect }), Field({ label: 'Classe', control: classSelect })),
          h('div', { className: 'form-grid' }, Field({ label: 'Matière', hint: 'facultatif', control: subjectInput }), Field({ label: 'Date prévue', hint: 'facultatif', control: dateInput })),
          Field({ label: 'Consigne / barème', hint: 'facultatif', control: descInput }),
          Field({ label: 'Fichier', hint: 'PDF/Word ≤ 550 Ko ou image', control: fileInput }),
          Field({ label: 'Ou lien document', hint: 'facultatif', control: linkInput }),
          chipSlot,
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
        );
      },
    });
  }

  function openVideoModal() {
    const avail = availableClasses();
    let title = '';
    let description = '';
    let file = null;
    let videoUrl = '';
    let classId = '';
    let busy = false;

    openModal({
      title: 'Ajouter une vidéo',
      render: (close) => {
        const chipSlot = h('div');
        const errSlot = h('div');
        const titleInput = h('input', { required: true, value: title, placeholder: 'Titre de la séance…', onInput: (e) => { title = e.currentTarget.value; } });
        const descInput = h('textarea', { rows: 3, value: description, placeholder: 'Notions abordées…', onInput: (e) => { description = e.currentTarget.value; } });
        const fileInput = h('input', {
          type: 'file',
          accept: 'video/mp4,.mp4',
          onChange: (e) => {
            file = e.currentTarget.files?.[0] ?? null;
            replaceContent(chipSlot, file ? h('small', { className: 'file-chip' }, h('span', null, file.name)) : null);
          },
        });
        const urlInput = h('input', { value: videoUrl, placeholder: 'https://…', onInput: (e) => { videoUrl = e.currentTarget.value; } });
        const classSelect = h(
          'select',
          { value: classId, onChange: (e) => { classId = e.currentTarget.value; } },
          h('option', { value: '' }, 'Toutes les classes'),
          ...avail.map((c) => h('option', { value: c.id }, c.name)),
        );
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Publier');

        return h(
          'form',
          {
            onSubmit: async (e) => {
              e.preventDefault();
              if (busy) return;
              if (!file && !videoUrl.trim()) {
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'Ajoutez une vidéo MP4 ou un lien vidéo.'));
                return;
              }
              busy = true;
              cancelBtn.disabled = true;
              submitBtn.disabled = true;
              submitBtn.textContent = 'Publication…';
              replaceContent(errSlot);

              let urlValue = videoUrl.trim();
              if (file) {
                const uploaded = await uploadSchoolFile(file, 'videos', profile.id);
                if (uploaded.error || !uploaded.path) {
                  busy = false;
                  cancelBtn.disabled = false;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Publier';
                  replaceContent(errSlot, h('div', { className: 'form-error' }, uploaded.error ?? 'La vidéo n’a pas pu être envoyée.'));
                  return;
                }
                urlValue = uploaded.path;
              }
              try {
                const docRef = await addDoc(collection(db, 'videos'), {
                  teacher_id: profile.id,
                  class_id: classId || null,
                  title: title.trim(),
                  description: description.trim() || null,
                  url: urlValue,
                  created_at: serverTimestamp(),
                });
                videos = [
                  {
                    id: docRef.id,
                    teacher_id: profile.id,
                    class_id: classId || null,
                    title: title.trim(),
                    description: description.trim() || null,
                    url: urlValue,
                    created_at: new Date().toISOString(),
                  },
                  ...videos,
                ];
                busy = false;
                close();
                renderTabContent();
              } catch {
                if (file) await removeSchoolFile(urlValue);
                busy = false;
                cancelBtn.disabled = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Publier';
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'La vidéo n’a pas pu être publiée. Réessayez.'));
              }
            },
          },
          Field({ label: 'Titre', control: titleInput }),
          Field({ label: 'Description', hint: 'facultatif', control: descInput }),
          Field({ label: 'Fichier MP4', control: fileInput }),
          Field({ label: 'Ou lien vidéo (https://…)', control: urlInput }),
          chipSlot,
          Field({ label: 'Classe destinataire', control: classSelect }),
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
        );
      },
    });
  }

  function openAnnouncementModal() {
    let title = '';
    let body = '';
    let busy = false;
    openModal({
      title: 'Nouvelle annonce',
      render: (close) => {
        const errSlot = h('div');
        const titleInput = h('input', { required: true, value: title, placeholder: 'Objet de l’annonce…', onInput: (e) => { title = e.currentTarget.value; } });
        const bodyInput = h('textarea', { required: true, rows: 5, value: body, placeholder: 'Contenu…', onInput: (e) => { body = e.currentTarget.value; } });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Publier');

        return h(
          'form',
          {
            onSubmit: async (e) => {
              e.preventDefault();
              if (busy) return;
              busy = true;
              cancelBtn.disabled = true;
              submitBtn.disabled = true;
              submitBtn.textContent = 'Publication…';
              replaceContent(errSlot);
              try {
                const docRef = await addDoc(collection(db, 'announcements'), {
                  author_id: profile.id,
                  title: title.trim(),
                  body: body.trim(),
                  created_at: serverTimestamp(),
                });
                announcements = [
                  {
                    id: docRef.id,
                    author_id: profile.id,
                    title: title.trim(),
                    body: body.trim(),
                    created_at: new Date().toISOString(),
                  },
                  ...announcements,
                ];
                busy = false;
                close();
                renderTabContent();
              } catch {
                busy = false;
                cancelBtn.disabled = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Publier';
                replaceContent(errSlot, h('div', { className: 'form-error' }, 'L’annonce n’a pas pu être publiée. Réessayez.'));
              }
            },
          },
          Field({ label: 'Titre', control: titleInput }),
          Field({ label: 'Message', control: bodyInput }),
          errSlot,
          h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
        );
      },
    });
  }

  function openReviewModal(submission) {
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const studentName = studentMap[submission.student_id]?.full_name ?? 'Élève';
    const exerciseTitle = exercises.find((e) => e.id === submission.exercise_id)?.title ?? 'Exercice à rendre';

    let feedback = submission.feedback ?? '';
    let busy = false;
    let extractedText = null;
    let scanning = false;

    openModal({
      title: 'Correction du rendu',
      wide: true,
      render: (close) => {
        const aiSlot = h('div');
        const scanErrSlot = h('div');
        const errSlot = h('div');
        const scanBtn = h(
          'button',
          {
            className: 'btn btn-small',
            type: 'button',
            onClick: async () => {
              if (!submission.attachment_url || scanning) return;
              scanning = true;
              scanBtn.disabled = true;
              scanBtn.replaceChildren(FileSearch({ size: 13 }), ' Lecture…');
              replaceContent(scanErrSlot);
              const res = await extractTextFromStoredAttachment(submission.attachment_url);
              scanning = false;
              scanBtn.disabled = false;
              if (!res.text) {
                scanBtn.replaceChildren(FileSearch({ size: 13 }), ' Analyser le fichier joint');
                replaceContent(scanErrSlot, h('div', { className: 'form-error', role: 'alert' }, res.reason ?? 'Impossible de lire le fichier.'));
                return;
              }
              extractedText = res.text;
              scanBtn.replaceChildren(FileSearch({ size: 13 }), ' Fichier analysé');
              updateAiPanel();
            },
          },
          FileSearch({ size: 13 }),
          ' Analyser le fichier joint',
        );

        function updateAiPanel() {
          const combined = [submission.note ?? '', extractedText ?? ''].filter(Boolean).join('\n\n');
          const report = analyzeSubmissionText(combined);
          const peers = submissions
            .filter((item) => item.exercise_id === submission.exercise_id)
            .map((item) => ({ id: item.id, studentId: item.student_id, text: item.note ?? '' }));
          const cohortMatches = computeCohortMatches({ id: submission.id, text: combined }, peers, 35);
          replaceContent(
            aiSlot,
            AiDetectionPanel({
              report,
              cohortMatches,
              studentNameOf: (id) => studentMap[id]?.full_name ?? 'Élève',
            }),
          );
        }
        updateAiPanel();

        const feedbackInput = h('textarea', {
          rows: 4,
          value: feedback,
          placeholder: 'Appréciation et conseils pour l’élève…',
          onInput: (e) => { feedback = e.currentTarget.value; },
        });
        const cancelBtn = h('button', { className: 'btn', type: 'button', onClick: () => { if (!busy) close(); } }, 'Annuler');
        const submitBtn = h('button', { className: 'btn btn-primary', type: 'submit' }, 'Marquer comme traité');

        return h(
          'div',
          null,
          h('p', { className: 'modal-sub' }, `${studentName} · ${exerciseTitle}`),
          submission.note ? h('div', { className: 'note-box' }, `« ${submission.note} »`) : null,
          submission.attachment_url
            ? [
                h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: submission.attachment_url, label: `Copie de ${studentName}` })),
                h(
                  'div',
                  { className: 'ai-attachment-bar' },
                  h('button', { className: 'link', type: 'button', onClick: () => void openSchoolFile(submission.attachment_url) }, 'Ouvrir la copie jointe ', ExternalLink({ size: 13 })),
                  scanBtn,
                ),
              ]
            : null,
          scanErrSlot,
          aiSlot,
          h(
            'form',
            {
              style: { marginTop: '14px' },
              onSubmit: async (e) => {
                e.preventDefault();
                if (busy) return;
                busy = true;
                cancelBtn.disabled = true;
                submitBtn.disabled = true;
                submitBtn.textContent = 'Enregistrement…';
                replaceContent(errSlot);
                try {
                  const clean = feedback.trim() || null;
                  await updateDoc(doc(db, 'submissions', submission.id), {
                    status: 'graded',
                    feedback: clean,
                    updated_at: serverTimestamp(),
                  });
                  submissions = submissions.map((item) =>
                    item.id === submission.id ? { ...item, status: 'graded', feedback: clean } : item,
                  );
                  busy = false;
                  close();
                  renderTabContent();
                } catch {
                  busy = false;
                  cancelBtn.disabled = false;
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Marquer comme traité';
                  replaceContent(errSlot, h('div', { className: 'form-error' }, 'Le commentaire n’a pas pu être enregistré.'));
                }
              },
            },
            Field({ label: 'Commentaire de correction', control: feedbackInput }),
            errSlot,
            h('div', { className: 'modal-actions' }, cancelBtn, submitBtn),
          ),
        );
      },
    });
  }

  /* ---------- Écrans ---------- */

  function renderOverview() {
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const pendingSubmissions = submissions.filter((item) => item.status === 'submitted');
    const myClasses = classes.filter((c) => myClassIds.includes(c.id));
    const titleOf = (id) => exercises.find((e) => e.id === id)?.title ?? 'Exercice à rendre';
    const courseStudents = students.filter((s) => s.track !== 'renforcement').length;
    const reinforcementCount = students.filter((s) => s.track === 'renforcement').length;
    const recentAnn = announcements.slice(0, 3);

    return h(
      'div',
      null,
      PageHeader({
        title: `Espace de ${profile.full_name}`,
        subtitle: [profile.subject || null, myClasses.length > 0 ? myClasses.map((c) => c.name).join(' · ') : null].filter(Boolean).join(' · ') || undefined,
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: openExerciseModal }, Plus({ size: 15 }), ' Nouvel exercice à rendre'),
      }),
      KpiStrip({
        items: [
          { label: 'Élèves en cours', value: courseStudents },
          { label: 'Élèves en renforcement', value: reinforcementCount },
          { label: 'Cours', value: courses.length },
          { label: 'Exercices à rendre', value: exercises.length },
          { label: 'Rendus à traiter', value: pendingSubmissions.length },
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
            h('h2', null, 'Rendus en attente de correction'),
            pendingSubmissions.length > 0 ? h('button', { className: 'link', type: 'button', onClick: () => navigateTab('submissions') }, 'Tout voir') : null,
          ),
          pendingSubmissions.length === 0
            ? EmptyState({ icon: IconFileCheck({ size: 24 }), title: 'Aucun rendu en attente', hint: 'Les nouveaux devoirs déposés par vos élèves apparaîtront ici.' })
            : h(
                'div',
                null,
                ...pendingSubmissions.slice(0, 5).map((item) =>
                  h(
                    'div',
                    { className: 'row' },
                    h('div', null, h('strong', null, studentMap[item.student_id]?.full_name ?? 'Élève'), MetaLine({ items: [titleOf(item.exercise_id), formatDateTime(item.created_at)] })),
                    h('button', { className: 'btn btn-small btn-primary', type: 'button', onClick: () => openReviewModal(item) }, 'Traiter'),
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
            h('button', { className: 'link', type: 'button', onClick: () => navigateTab('announcements') }, 'Gérer'),
          ),
          recentAnn.length === 0
            ? EmptyState({ icon: IconBell({ size: 24 }), title: 'Aucune annonce' })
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
                      h('small', null, `${item.body.slice(0, 100)}${item.body.length > 100 ? '…' : ''}`),
                      MetaLine({ items: [formatDate(item.created_at)] }),
                    ),
                  ),
                ),
              ),
        ),
      ),
    );
  }

  function renderStudentsScreen() {
    const myClasses = classes.filter((c) => myClassIds.includes(c.id));
    let queryText = '';
    let classFilter = 'all';
    let trackFilter = 'all';
    let pdfMenuOpen = false;
    const courseTotal = students.filter((s) => s.track !== 'renforcement').length;
    const reinforcementTotal = students.filter((s) => s.track === 'renforcement').length;

    const actionSlot = h('span');
    const toolbarSlot = h('div');
    const tableHost = h('div');

    function handleDownloadClassPdf(cls) {
      downloadClassRosterPdf(cls.name, students.filter((s) => s.class_id === cls.id));
      pdfMenuOpen = false;
      drawAction();
    }

    function drawAction() {
      if (myClasses.length === 0) {
        replaceContent(actionSlot);
        return;
      }
      const single = classFilter !== 'all'
        ? (myClasses.find((c) => c.id === classFilter) ?? null)
        : (myClasses.length === 1 ? myClasses[0] : null);
      if (single) {
        replaceContent(
          actionSlot,
          h(
            'button',
            { className: 'btn', type: 'button', title: `Télécharger la liste PDF de ${single.name}`, onClick: () => handleDownloadClassPdf(single) },
            Download({ size: 15 }),
            ` Télécharger PDF (${single.name})`,
          ),
        );
        return;
      }
      replaceContent(
        actionSlot,
        h(
          'div',
          { className: 'teacher-menu-anchor' },
          h(
            'button',
            {
              className: 'btn',
              type: 'button',
              'aria-expanded': pdfMenuOpen ? 'true' : 'false',
              onClick: (e) => {
                e.stopPropagation();
                pdfMenuOpen = !pdfMenuOpen;
                drawAction();
              },
            },
            Download({ size: 15 }),
            ' Télécharger PDF',
          ),
          pdfMenuOpen
            ? h(
                'div',
                { className: 'action-menu', role: 'menu' },
                ...myClasses.map((c) =>
                  h(
                    'button',
                    { type: 'button', role: 'menuitem', onClick: () => handleDownloadClassPdf(c) },
                    `${c.name} (${students.filter((s) => s.class_id === c.id).length})`,
                  ),
                ),
              )
            : null,
        ),
      );
    }

    function drawToolbar() {
      if (students.length === 0) {
        replaceContent(toolbarSlot);
        return;
      }
      replaceContent(
        toolbarSlot,
        h(
          'div',
          { className: 'toolbar' },
          SearchBar({ value: queryText, onChange: (v) => { queryText = v; drawTable(); }, placeholder: 'Rechercher un nom ou identifiant…', label: 'Rechercher un élève' }),
          FilterTabs({
            label: 'Filtrer par voie',
            value: trackFilter,
            onChange: (next) => { trackFilter = next; drawToolbar(); drawTable(); },
            options: [
              { id: 'all', label: 'Tous', count: students.length },
              { id: 'ecole', label: 'En cours', count: courseTotal },
              { id: 'renforcement', label: 'En renforcement', count: reinforcementTotal },
            ],
          }),
          myClasses.length > 1
            ? h(
                'select',
                {
                  className: 'filter-select',
                  'aria-label': 'Filtrer par classe',
                  value: classFilter,
                  onChange: (e) => {
                    classFilter = e.currentTarget.value;
                    pdfMenuOpen = false;
                    drawAction();
                    drawTable();
                  },
                },
                h('option', { value: 'all' }, `Toutes les classes (${students.length})`),
                ...myClasses.map((c) => h('option', { value: c.id }, `${c.name} (${students.filter((s) => s.class_id === c.id).length})`)),
              )
            : null,
        ),
      );
    }

    function drawTable() {
      const q = queryText.trim().toLowerCase();
      const filtered = students.filter((item) => {
        if (classFilter !== 'all' && item.class_id !== classFilter) return false;
        const itemTrack = item.track === 'renforcement' ? 'renforcement' : 'ecole';
        if (trackFilter !== 'all' && itemTrack !== trackFilter) return false;
        const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
        if (q && !item.full_name.toLowerCase().includes(q) && !idCode.includes(q)) return false;
        return true;
      });
      if (filtered.length === 0) {
        replaceContent(tableHost, EmptyState({ icon: IconUsers({ size: 24 }), title: 'Aucun élève' }));
        return;
      }
      replaceContent(
        tableHost,
        h(
          'div',
          { className: 'panel table-wrap' },
          h(
            'table',
            null,
            h('thead', null, h('tr', null, h('th', null, 'Élève'), h('th', null, 'Identifiant'), h('th', null, 'Classe'), h('th', null, 'Voie'))),
            h(
              'tbody',
              null,
              ...filtered.map((item) =>
                h(
                  'tr',
                  null,
                  h('td', null, h('div', { className: 'member-cell' }, UserAvatar({ profile: item, size: 28, radius: 6 }), h('strong', null, item.full_name))),
                  h('td', null, h('span', { className: 'mono-id' }, item.identifiant ?? identifierOf(item.email))),
                  h('td', null, classNameOf(item.class_id)),
                  h('td', null, item.track === 'renforcement' ? Badge({ tone: 'amber', children: 'En renforcement' }) : Badge({ tone: 'blue', children: 'En cours' })),
                ),
              ),
            ),
          ),
        ),
      );
    }

    drawAction();
    drawToolbar();
    drawTable();
    return h(
      'div',
      null,
      PageHeader({ title: 'Élèves', subtitle: `${courseTotal} en cours · ${reinforcementTotal} en renforcement`, action: actionSlot }),
      toolbarSlot,
      tableHost,
    );
  }

  function renderOpenResourcesScreen({ title, subtitle, actionLabel, emptyTitle, emptyIcon, deleteTitle, deleteMessage, items, onNew, onDelete }) {
    const avail = availableClasses();
    let queryText = '';
    let classFilter = 'all';
    const cardsHost = h('div');

    function draw() {
      const q = queryText.trim().toLowerCase();
      const filtered = items.filter((item) => {
        if (classFilter !== 'all' && item.class_id !== classFilter) return false;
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
          ...filtered.map((item) =>
            h(
              'article',
              { className: 'card' },
              h('div', { className: 'card-top' }, MetaLine({ items: [classNameOf(item.class_id), item.subject, formatDate(item.created_at)] })),
              h('h3', null, item.title),
              item.description ? h('p', null, item.description) : null,
              item.attachment_url
                ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: item.attachment_name ?? item.title }))
                : null,
              h(
                'div',
                { className: 'card-actions' },
                item.attachment_url
                  ? h('button', { className: 'link', type: 'button', onClick: () => void openSchoolFile(item.attachment_url, item.attachment_name ?? item.title) }, 'Document joint ', ExternalLink({ size: 13 }))
                  : h('span'),
                h(
                  'button',
                  {
                    className: 'btn btn-danger btn-small',
                    type: 'button',
                    onClick: () =>
                      openConfirmDialog({
                        title: deleteTitle,
                        message: deleteMessage,
                        confirmLabel: 'Supprimer',
                        danger: true,
                        onConfirm: () => onDelete(item),
                      }),
                  },
                  'Supprimer',
                ),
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
      PageHeader({
        title,
        subtitle,
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: onNew }, Plus({ size: 15 }), ` ${actionLabel}`),
      }),
      items.length > 0
        ? h(
            'div',
            { className: 'toolbar' },
            SearchBar({ value: queryText, onChange: (v) => { queryText = v; draw(); }, placeholder: 'Rechercher…', label: `Rechercher dans ${title}` }),
            avail.length > 1
              ? h(
                  'select',
                  {
                    className: 'filter-select',
                    'aria-label': 'Filtrer par classe',
                    onChange: (e) => { classFilter = e.currentTarget.value; draw(); },
                  },
                  h('option', { value: 'all' }, `Toutes les classes (${items.length})`),
                  ...avail.map((c) => h('option', { value: c.id }, `${c.name} (${items.filter((i) => i.class_id === c.id).length})`)),
                )
              : null,
          )
        : null,
      cardsHost,
    );
  }

  function renderEvaluationsScreen() {
    const avail = availableClasses();
    let queryText = '';
    let typeFilter = 'all';
    let classFilter = 'all';
    const toolbarSlot = h('div');
    const cardsHost = h('div');

    function drawToolbar() {
      if (evaluations.length === 0) {
        replaceContent(toolbarSlot);
        return;
      }
      replaceContent(
        toolbarSlot,
        h(
          'div',
          { className: 'toolbar' },
          SearchBar({ value: queryText, onChange: (v) => { queryText = v; drawCards(); }, placeholder: 'Rechercher une évaluation…', label: 'Rechercher une évaluation' }),
          FilterTabs({
            label: 'Filtrer par type',
            value: typeFilter,
            onChange: (next) => { typeFilter = next; drawToolbar(); drawCards(); },
            options: [
              { id: 'all', label: 'Tous', count: evaluations.length },
              { id: 'devoir', label: 'Devoirs', count: evaluations.filter((e) => e.eval_type === 'devoir').length },
              { id: 'controle', label: 'Contrôles', count: evaluations.filter((e) => e.eval_type === 'controle').length },
              { id: 'composition', label: 'Compositions', count: evaluations.filter((e) => e.eval_type === 'composition').length },
              { id: 'examen', label: 'Examens', count: evaluations.filter((e) => e.eval_type === 'examen').length },
            ],
          }),
          avail.length > 1
            ? h(
                'select',
                {
                  className: 'filter-select',
                  'aria-label': 'Filtrer par classe',
                  value: classFilter,
                  onChange: (e) => { classFilter = e.currentTarget.value; drawCards(); },
                },
                h('option', { value: 'all' }, `Toutes les classes (${evaluations.length})`),
                ...avail.map((c) => h('option', { value: c.id }, `${c.name} (${evaluations.filter((i) => i.class_id === c.id).length})`)),
              )
            : null,
        ),
      );
    }

    function drawCards() {
      const q = queryText.trim().toLowerCase();
      const filtered = evaluations.filter((item) => {
        if (typeFilter !== 'all' && item.eval_type !== typeFilter) return false;
        if (classFilter !== 'all' && item.class_id !== classFilter) return false;
        if (q && !item.title.toLowerCase().includes(q) && !(item.description ?? '').toLowerCase().includes(q) && !(item.subject ?? '').toLowerCase().includes(q)) return false;
        return true;
      });
      if (filtered.length === 0) {
        replaceContent(cardsHost, EmptyState({ icon: IconEvaluation({ size: 24 }), title: 'Aucune évaluation' }));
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
              h(
                'div',
                { className: 'card-top' },
                Badge({ tone: 'gray', children: EVALUATION_LABELS[item.eval_type] ?? 'Devoir' }),
                MetaLine({ items: [classNameOf(item.class_id), item.subject, item.planned_at ? `Prévu le ${formatDate(item.planned_at)}` : null] }),
              ),
              h('h3', null, item.title),
              item.description ? h('p', null, item.description) : null,
              item.attachment_url
                ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: item.attachment_name ?? item.title }))
                : null,
              h(
                'div',
                { className: 'card-actions' },
                item.attachment_url
                  ? h('button', { className: 'link', type: 'button', onClick: () => void openSchoolFile(item.attachment_url, item.attachment_name ?? item.title) }, 'Sujet joint ', ExternalLink({ size: 13 }))
                  : h('span'),
                h(
                  'button',
                  {
                    className: 'btn btn-danger btn-small',
                    type: 'button',
                    onClick: () =>
                      openConfirmDialog({
                        title: 'Supprimer l’évaluation',
                        message: 'Suppression définitive de l’évaluation et de son fichier.',
                        confirmLabel: 'Supprimer',
                        danger: true,
                        onConfirm: async () => {
                          try {
                            await deleteDoc(doc(db, 'evaluations', item.id));
                            if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
                            evaluations = evaluations.filter((e) => e.id !== item.id);
                            renderTabContent();
                          } catch (error) {
                            handleFirestoreError(error, OperationType.DELETE, `evaluations/${item.id}`);
                          }
                        },
                      }),
                  },
                  'Supprimer',
                ),
              ),
            ),
          ),
        ),
      );
    }

    drawToolbar();
    drawCards();
    return h(
      'div',
      null,
      PageHeader({
        title: 'Évaluations',
        subtitle: 'Réservé aux professeurs — invisible pour les élèves',
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: openEvaluationModal }, Plus({ size: 15 }), ' Nouvelle évaluation'),
      }),
      toolbarSlot,
      cardsHost,
    );
  }

  function renderExercisesScreen() {
    return h(
      'div',
      null,
      PageHeader({
        title: 'Exercices à rendre',
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: openExerciseModal }, Plus({ size: 15 }), ' Nouvel exercice à rendre'),
      }),
      exercises.length === 0
        ? EmptyState({ icon: IconNotebook({ size: 24 }), title: 'Aucun exercice à rendre' })
        : h(
            'div',
            { className: 'cards' },
            ...exercises.map((item) =>
              h(
                'article',
                { className: 'card' },
                h('div', { className: 'card-top' }, MetaLine({ items: [classNameOf(item.class_id), `Pour le ${formatDate(item.due_at)}`] })),
                h('h3', null, item.title),
                h('p', null, item.instruction),
                item.attachment_url
                  ? h('div', { className: 'attach-card-media' }, AttachmentPreview({ path: item.attachment_url, label: item.title }))
                  : null,
                h(
                  'div',
                  { className: 'card-actions' },
                  item.attachment_url
                    ? h('button', { className: 'link', type: 'button', onClick: () => void openSchoolFile(item.attachment_url, item.title) }, 'Document joint ', ExternalLink({ size: 13 }))
                    : h('span'),
                  h(
                    'button',
                    {
                      className: 'btn btn-danger btn-small',
                      type: 'button',
                      onClick: () =>
                        openConfirmDialog({
                          title: 'Supprimer l’exercice à rendre',
                          message: 'Suppression définitive de l’exercice et de son fichier.',
                          confirmLabel: 'Supprimer',
                          danger: true,
                          onConfirm: async () => {
                            try {
                              await deleteDoc(doc(db, 'exercises', item.id));
                              if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
                              exercises = exercises.filter((e) => e.id !== item.id);
                              renderTabContent();
                            } catch (error) {
                              handleFirestoreError(error, OperationType.DELETE, `exercises/${item.id}`);
                            }
                          },
                        }),
                    },
                    'Supprimer',
                  ),
                ),
              ),
            ),
          ),
    );
  }

  function renderSubmissionsScreen() {
    const studentMap = Object.fromEntries(students.map((s) => [s.id, s]));
    const titleOf = (id) => exercises.find((e) => e.id === id)?.title ?? 'Exercice à rendre';
    let filter = 'all';

    const byExercise = new Map();
    for (const item of submissions) {
      const group = byExercise.get(item.exercise_id) ?? [];
      group.push(item);
      byExercise.set(item.exercise_id, group);
    }
    const analysisById = {};
    for (const item of submissions) {
      const text = item.note ?? '';
      const report = analyzeSubmissionText(text);
      const peers = (byExercise.get(item.exercise_id) ?? []).map((p) => ({ id: p.id, studentId: p.student_id, text: p.note ?? '' }));
      const cohort = computeCohortMatches({ id: item.id, text }, peers, 35);
      analysisById[item.id] = { report, cohort };
    }
    const flaggedCount = submissions.filter((item) => {
      const entry = analysisById[item.id];
      return entry && (entry.report.verdict === 'ai' || entry.report.verdict === 'suspect' || entry.cohort.length > 0);
    }).length;

    const toolbarSlot = h('div');
    const bodyHost = h('div');

    function drawToolbar() {
      if (submissions.length === 0) {
        replaceContent(toolbarSlot);
        return;
      }
      replaceContent(
        toolbarSlot,
        h(
          'div',
          { className: 'toolbar' },
          FilterTabs({
            label: 'Filtrer par statut',
            value: filter,
            onChange: (next) => { filter = next; drawToolbar(); drawTable(); },
            options: [
              { id: 'all', label: 'Tous', count: submissions.length },
              { id: 'submitted', label: 'À traiter', count: submissions.filter((s) => s.status === 'submitted').length },
              { id: 'graded', label: 'Traités', count: submissions.filter((s) => s.status === 'graded').length },
              { id: 'flagged', label: 'Alertes IA', count: flaggedCount },
            ],
          }),
        ),
      );
    }

    function drawTable() {
      const filtered = submissions.filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'flagged') {
          const entry = analysisById[item.id];
          return Boolean(entry && (entry.report.verdict === 'ai' || entry.report.verdict === 'suspect' || entry.cohort.length > 0));
        }
        return item.status === filter;
      });
      if (filtered.length === 0) {
        replaceContent(bodyHost, EmptyState({ icon: IconFileCheck({ size: 24 }), title: 'Aucun rendu' }));
        return;
      }
      replaceContent(
        bodyHost,
        h(
          'div',
          { className: 'panel table-wrap' },
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h('tr', null, h('th', null, 'Élève'), h('th', null, 'Exercice'), h('th', null, 'Envoyé le'), h('th', null, 'Détection IA'), h('th', null, 'Statut'), h('th', { className: 'table-actions-col' }, 'Actions')),
            ),
            h(
              'tbody',
              null,
              ...filtered.map((item) => {
                const entry = analysisById[item.id];
                return h(
                  'tr',
                  null,
                  h('td', null, h('strong', null, studentMap[item.student_id]?.full_name ?? 'Élève')),
                  h('td', null, titleOf(item.exercise_id)),
                  h('td', null, formatDateTime(item.created_at)),
                  h('td', null, entry ? AiVerdictBadge({ report: entry.report, cohortCount: entry.cohort.length }) : Badge({ tone: 'gray', children: '—' })),
                  h('td', null, item.status === 'graded' ? Badge({ tone: 'green', children: 'Traité' }) : Badge({ tone: 'amber', children: 'À traiter' })),
                  h(
                    'td',
                    { className: 'table-actions' },
                    item.attachment_url ? h('button', { className: 'btn btn-small', type: 'button', onClick: () => void openSchoolFile(item.attachment_url) }, 'Fichier') : null,
                    h('button', { className: 'btn btn-small btn-primary', type: 'button', onClick: () => openReviewModal(item) }, item.status === 'graded' ? 'Modifier' : 'Traiter'),
                  ),
                );
              }),
            ),
          ),
        ),
      );
    }

    drawToolbar();
    drawTable();
    return h(
      'div',
      null,
      PageHeader({
        title: 'Rendus',
        action: h('button', { className: 'btn', type: 'button', onClick: openAiAnalyzerModal }, FileSearch({ size: 15 }), ' Analyser un texte'),
      }),
      toolbarSlot,
      bodyHost,
    );
  }

  function renderVideosScreen() {
    return h(
      'div',
      null,
      PageHeader({
        title: 'Vidéos',
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: openVideoModal }, Plus({ size: 15 }), ' Ajouter une vidéo'),
      }),
      videos.length === 0
        ? EmptyState({ icon: IconPlayScreen({ size: 24 }), title: 'Aucune vidéo' })
        : h(
            'div',
            { className: 'cards' },
            ...videos.map((item) =>
              h(
                'article',
                { className: 'card' },
                h('div', { className: 'card-top' }, MetaLine({ items: [classNameOf(item.class_id), formatDate(item.created_at)] })),
                h('h3', null, item.title),
                item.description ? h('p', null, item.description) : null,
                h(
                  'div',
                  { className: 'card-actions' },
                  h('button', { className: 'btn btn-small', type: 'button', onClick: () => void openSchoolFile(item.url) }, 'Ouvrir'),
                  h(
                    'button',
                    {
                      className: 'btn btn-danger btn-small',
                      type: 'button',
                      onClick: () =>
                        openConfirmDialog({
                          title: 'Supprimer la vidéo',
                          message: 'Suppression définitive de la vidéo et de son fichier.',
                          confirmLabel: 'Supprimer',
                          danger: true,
                          onConfirm: async () => {
                            try {
                              await deleteDoc(doc(db, 'videos', item.id));
                              if (item.url && !item.url.startsWith('http')) await removeSchoolFile(item.url);
                              videos = videos.filter((v) => v.id !== item.id);
                              renderTabContent();
                            } catch (error) {
                              handleFirestoreError(error, OperationType.DELETE, `videos/${item.id}`);
                            }
                          },
                        }),
                    },
                    'Supprimer',
                  ),
                ),
              ),
            ),
          ),
    );
  }

  function renderAnnouncementsScreen() {
    return h(
      'div',
      null,
      PageHeader({
        title: 'Annonces',
        action: h('button', { className: 'btn btn-primary', type: 'button', onClick: openAnnouncementModal }, Plus({ size: 15 }), ' Nouvelle annonce'),
      }),
      announcements.length === 0
        ? EmptyState({ icon: IconBell({ size: 24 }), title: 'Aucune annonce' })
        : h(
            'div',
            { className: 'cards' },
            ...announcements.map((item) =>
              h(
                'article',
                { className: 'card' },
                MetaLine({ items: [formatDate(item.created_at)] }),
                h('h3', null, item.title),
                h('p', null, item.body),
                h(
                  'div',
                  { className: 'card-actions' },
                  h('span'),
                  h(
                    'button',
                    {
                      className: 'btn btn-danger btn-small',
                      type: 'button',
                      onClick: () =>
                        openConfirmDialog({
                          title: 'Supprimer l’annonce',
                          message: 'Suppression définitive de l’annonce.',
                          confirmLabel: 'Supprimer',
                          danger: true,
                          onConfirm: async () => {
                            try {
                              await deleteDoc(doc(db, 'announcements', item.id));
                              announcements = announcements.filter((a) => a.id !== item.id);
                              renderTabContent();
                            } catch (error) {
                              handleFirestoreError(error, OperationType.DELETE, `announcements/${item.id}`);
                            }
                          },
                        }),
                    },
                    'Supprimer',
                  ),
                ),
              ),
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
    } else if (active === 'messenger') {
      activeChildCtrl = createMessengerView({ profile, onConversationChange: updateBreadcrumb });
      contentNode = activeChildCtrl.el;
    } else if (active === 'mailbox') {
      activeChildCtrl = createMailboxView({
        profile,
        classes: availableClasses(),
        recipients: students.map((st) => ({
          id: st.id,
          full_name: st.full_name,
          role: 'student',
          detail: st.class_id ? classNameOf(st.class_id) : 'Élève',
          class_id: st.class_id ?? null,
          class_name: st.class_id ? classNameOf(st.class_id) : 'Sans classe',
          identifiant: st.identifiant ?? identifierOf(st.email),
          avatar: st.avatar ?? null,
        })),
        subtitle: 'Échanges texte uniquement avec vos élèves',
        emptyRecipientsText: 'Aucun élève dans vos classes assignées.',
        onDetailChange: updateBreadcrumb,
      });
      contentNode = activeChildCtrl.el;
    } else if (active === 'courses') {
      contentNode = renderOpenResourcesScreen({
        title: 'Cours',
        subtitle: 'Libre accès · sans échéance',
        actionLabel: 'Publier un cours',
        emptyTitle: 'Aucun cours publié',
        emptyIcon: IconBookCourse({ size: 24 }),
        deleteTitle: 'Supprimer le cours',
        deleteMessage: 'Suppression définitive du cours et de son fichier.',
        items: courses,
        onNew: () =>
          openOpenResourceModal({
            collectionName: 'courses',
            category: 'courses',
            modalTitle: 'Publier un cours',
            titlePlaceholder: 'Ex. Chapitre 3 — Fonctions exponentielles',
            onCreated: (created) => { courses = [created, ...courses]; },
          }),
        onDelete: async (item) => {
          try {
            await deleteDoc(doc(db, 'courses', item.id));
            if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
            courses = courses.filter((c) => c.id !== item.id);
            renderTabContent();
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `courses/${item.id}`);
          }
        },
      });
    } else if (active === 'practice') {
      contentNode = renderOpenResourcesScreen({
        title: 'Exercices',
        subtitle: 'Libre accès · sans rendu obligatoire',
        actionLabel: 'Publier un exercice',
        emptyTitle: 'Aucun exercice en libre accès',
        emptyIcon: IconOpenBook({ size: 24 }),
        deleteTitle: 'Supprimer l’exercice',
        deleteMessage: 'Suppression définitive de l’exercice et de son fichier.',
        items: practiceExercises,
        onNew: () =>
          openOpenResourceModal({
            collectionName: 'practice_exercises',
            category: 'practice_exercises',
            modalTitle: 'Publier un exercice en libre accès',
            titlePlaceholder: 'Ex. Série d’entraînement — Équations',
            onCreated: (created) => { practiceExercises = [created, ...practiceExercises]; },
          }),
        onDelete: async (item) => {
          try {
            await deleteDoc(doc(db, 'practice_exercises', item.id));
            if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
            practiceExercises = practiceExercises.filter((p) => p.id !== item.id);
            renderTabContent();
          } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `practice_exercises/${item.id}`);
          }
        },
      });
    } else if (active === 'students') {
      contentNode = renderStudentsScreen();
    } else if (active === 'exercises') {
      contentNode = renderExercisesScreen();
    } else if (active === 'submissions') {
      contentNode = renderSubmissionsScreen();
    } else if (active === 'evaluations') {
      contentNode = renderEvaluationsScreen();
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
      replaceContent(root, h('div', { className: 'boot' }, 'Chargement de l’espace professeur…'));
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
        fullBleed: active === 'messenger',
        children: contentHost,
      }),
    );
  }

  void loadSettingsForUser(profile.id);

  void (async () => {
    try {
      const [clsSnap, myIds, crsSnap, pracSnap, exSnap, evalSnap, sbsSnap, vidSnap, annSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchTeacherAssignments(profile.id),
        getDocs(query(collection(db, 'courses'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'practice_exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'evaluations'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'submissions'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(150))),
        getDocs(query(collection(db, 'videos'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
      ]);
      if (!alive) return;

      classes = clsSnap.docs
        .map((d) => ({ id: d.id, name: String(d.data().name ?? ''), level: Number(d.data().level ?? 0) }))
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr'));
      myClassIds = myIds;
      students = myIds.length > 0 ? await fetchProfilesOfStudents(myIds) : [];
      if (!alive) return;

      courses = crsSnap.docs.map((d) => {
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
      });

      practiceExercises = pracSnap.docs.map((d) => {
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
      });

      exercises = exSnap.docs.map((d) => {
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
      });

      evaluations = evalSnap.docs.map((d) => {
        const data = d.data();
        const rawType = String(data.eval_type ?? 'devoir');
        const evalType = rawType === 'controle' || rawType === 'composition' || rawType === 'examen' ? rawType : 'devoir';
        return {
          id: d.id,
          class_id: String(data.class_id ?? ''),
          teacher_id: String(data.teacher_id ?? ''),
          subject: data.subject ?? null,
          eval_type: evalType,
          title: String(data.title ?? ''),
          description: data.description ?? null,
          planned_at: data.planned_at ?? null,
          attachment_url: data.attachment_url ?? null,
          attachment_name: data.attachment_name ?? null,
          created_at: timestampToIso(data.created_at),
        };
      });

      submissions = sbsSnap.docs.map((d) => {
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
      });

      videos = vidSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          teacher_id: String(data.teacher_id ?? ''),
          class_id: data.class_id ?? null,
          title: String(data.title ?? ''),
          description: data.description ?? null,
          url: String(data.url ?? ''),
          created_at: timestampToIso(data.created_at),
        };
      });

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
      handleFirestoreError(error, OperationType.LIST, 'teacher_workspace');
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
    },
  };
}
