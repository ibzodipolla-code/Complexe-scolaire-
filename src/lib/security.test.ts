import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {
  isSafeDataMediaUrl,
  isSafeHttpUrl,
  isSafeMediaUrl,
  sanitizeDownloadName,
} from './urlSafety.ts';

describe('URL & Media Security Validators', () => {
  it('accepts valid http and https URLs', () => {
    assert.equal(isSafeHttpUrl('https://example.com/cours.pdf'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000/test.png'), true);
  });

  it('rejects javascript:, vbscript:, data:, ftp: and malformed http strings', () => {
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('JAVASCRIPT:alert(1)'), false);
    assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl('ftp://example.com/file.pdf'), false);
    assert.equal(isSafeHttpUrl('httpsnotvalid'), false);
    assert.equal(isSafeHttpUrl('httpfoo://evil'), false);
  });

  it('allows safe raster image and document base64 data URIs', () => {
    assert.equal(isSafeDataMediaUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
    assert.equal(isSafeDataMediaUrl('data:image/png;base64,iVBORw0KGgo='), true);
    assert.equal(isSafeDataMediaUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
    assert.equal(isSafeDataMediaUrl('data:image/avif;base64,AAAAIGZ0eXA='), true);
    assert.equal(isSafeDataMediaUrl('data:application/pdf;base64,JVBERi0x'), true);
    assert.equal(isSafeDataMediaUrl('data:audio/webm;base64,GkXfo59C'), true);
    assert.equal(isSafeDataMediaUrl('data:audio/webm;codecs=opus;base64,GkXfo59C'), true);
    assert.equal(isSafeDataMediaUrl('data:audio/ogg;codecs=opus;base64,T2dnUwAC'), true);
    assert.equal(isSafeDataMediaUrl('data:audio/mp4;codecs=mp4a.40.2;base64,AAAAIGZ0eXA='), true);
    assert.equal(isSafeDataMediaUrl('data:audio/wav;base64,UklGRg=='), true);
    assert.equal(isSafeDataMediaUrl('data:audio/x-m4a;base64,AAAAIGZ0eXA='), true);
  });

  it('blocks dangerous data URIs (HTML, SVG, JS, malformed, unsafe MIME params)', () => {
    assert.equal(isSafeDataMediaUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
    assert.equal(isSafeDataMediaUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+'), false);
    assert.equal(isSafeDataMediaUrl('data:application/javascript;base64,YWxlcnQoMSk='), false);
    assert.equal(isSafeDataMediaUrl('data:image/png,<script>'), false);
    assert.equal(isSafeDataMediaUrl('data:audio/webm;codecs=<script>;base64,GkXfo59C'), false);
    assert.equal(isSafeDataMediaUrl('data:audio/webm;foo=bar"baz;base64,GkXfo59C'), false);
  });

  it('blocks protocol-relative URLs in isSafeMediaUrl while allowing app assets', () => {
    assert.equal(isSafeMediaUrl('//evil.example/payload.js'), false);
    assert.equal(isSafeMediaUrl('/1797890145116.png'), true);
    assert.equal(isSafeMediaUrl('https://cdn.example.com/img.webp'), true);
    assert.equal(isSafeMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeMediaUrl('data:text/html;base64,PGI+'), false);
  });

  it('sanitizes download filenames against path traversal and control chars', () => {
    assert.equal(sanitizeDownloadName('../../etc/passwd'), '.._.._etc_passwd');
    assert.equal(sanitizeDownloadName('cours\x00<script>.pdf'), 'cours_script_.pdf');
    assert.equal(sanitizeDownloadName('   '), 'document');
    assert.equal(sanitizeDownloadName('a'.repeat(200)).length, 120);
  });
});

describe('Firestore Rules Hardening Invariants', () => {
  const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');

  it('enforces default-deny catch-all at root', () => {
    assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('enforces safe URL and attachment validators on media/resource fields', () => {
    assert.match(rules, /function isSafeHttpUrl\(/);
    assert.match(rules, /function isSafeAttachmentRef\(/);
    assert.match(rules, /function isSafeStaffMessagePath\(/);
    assert.match(rules, /function isSafeGalleryImageRef\(/);
    assert.match(rules, /isSafeGalleryImageRef\(data\.image_url, 2000\)/);
    assert.match(rules, /isSafeAttachmentRef\(data\.attachment_url, 2000\)/);
    assert.match(rules, /isSafeStaffMessagePath\(data\.path\)/);
  });

  it('prevents grading inconsistencies on submissions', () => {
    assert.match(rules, /data\.status == 'graded' && data\.grade is number && data\.grade >= 0 && data\.grade <= 20/);
  });

  it('enforces server timestamp on profile and user_settings updates', () => {
    assert.match(rules, /incoming\(\)\.updated_at == request\.time/);
  });

  it('forbids deleting the default admin profile or credentials', () => {
    assert.match(rules, /match \/auth_credentials\/\{userId\}[\s\S]*allow delete: if isValidId\(userId\) && userId != 'admin';/);
    assert.match(rules, /match \/profiles\/\{userId\}[\s\S]*allow delete: if isValidId\(userId\) && userId != 'admin';/);
  });

  it('blocks SVG and HTML uploads inside school_media', () => {
    assert.doesNotMatch(rules, /image\/svg\+xml/);
    assert.doesNotMatch(rules, /text\/html/);
  });
});

describe('Default Admin Seed Integrity', () => {
  it('uses iterated salted SHA-256 matching admin921 in src/lib/auth.ts', () => {
    const authSrc = readFileSync(resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');
    const saltMatch = authSrc.match(/const INITIAL_ADMIN_SALT = '([a-f0-9]+)';/);
    const hashMatch = authSrc.match(/const INITIAL_ADMIN_HASH = '([a-f0-9]+)';/);
    assert.ok(saltMatch && hashMatch, 'Admin salt/hash constants must exist');

    const salt = saltMatch[1];
    const expectedHash = hashMatch[1];
    const base = Buffer.from(`${salt}:admin921`, 'utf8');
    let digest = createHash('sha256').update(base).digest();
    for (let i = 0; i < 1500; i++) {
      digest = createHash('sha256').update(Buffer.concat([digest, base])).digest();
    }
    assert.equal(digest.toString('hex'), expectedHash);
  });

  it('ensures StudentApp never queries or references evaluations collection', () => {
    const studentSrc = readFileSync(resolve(process.cwd(), 'src/StudentApp.tsx'), 'utf8');
    assert.doesNotMatch(studentSrc, /'evaluations'|"evaluations"/);
  });

  it('ensures LoginPage placeholder does not reveal credential patterns', () => {
    const loginSrc = readFileSync(resolve(process.cwd(), 'src/LoginPage.tsx'), 'utf8');
    assert.match(loginSrc, /placeholder="Mettez votre identifiant"/);
    assert.doesNotMatch(loginSrc, /admin921/);
  });

  it('ensures imageWebp blocks image/svg+xml via explicit raster allowlist', () => {
    const webpSrc = readFileSync(resolve(process.cwd(), 'src/lib/imageWebp.ts'), 'utf8');
    assert.match(webpSrc, /SAFE_RASTER_IMAGE_TYPES/);
    assert.doesNotMatch(webpSrc, /image\/svg\+xml/);
  });

  it('enforces default student password csse2026 and blocks admin from editing student passwords', () => {
    const authSrc = readFileSync(resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');
    assert.match(authSrc, /export const DEFAULT_STUDENT_PASSWORD = 'csse2026';/);
    assert.match(authSrc, /if \(targetProfile\.role === 'student' && actor !== 'self'\)/);
    assert.match(authSrc, /display_password/);

    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.match(adminSrc, /StudentPasswordViewModal/);
    assert.match(adminSrc, /downloadClassRosterPdf/);
    assert.match(adminSrc, /Voir mot de passe/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /downloadClassRosterPdf/);

    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /'display_password'/);
  });

  it('generates a valid PDF roster with class name at top and 2 columns only', async () => {
    const { buildClassRosterPdfBytes, classRosterPdfFilename, sortStudentsByOrder } = await import('./classPdf.ts');
    assert.equal(classRosterPdfFilename('Terminale S2'), 'liste-terminale-s2.pdf');
    assert.equal(classRosterPdfFilename('Première S1'), 'liste-premiere-s1.pdf');

    const students = [
      { id: 'etu-0002', full_name: 'Awa Sow', email: 'etu-0002@csse-sada.sn', identifiant: 'ETU-0002', role: 'student' as const, class_id: 'terminale-s2', track: 'ecole' as const, can_add_reinforcement: false },
      { id: 'etu-0001', full_name: 'Éléonore Ndiaye', email: 'etu-0001@csse-sada.sn', identifiant: 'ETU-0001', role: 'student' as const, class_id: 'terminale-s2', track: 'ecole' as const, can_add_reinforcement: false },
    ];
    const sorted = sortStudentsByOrder(students);
    assert.equal(sorted[0].identifiant, 'ETU-0001');
    assert.equal(sorted[1].identifiant, 'ETU-0002');

    const bytes = buildClassRosterPdfBytes('Terminale S2', students);
    const pdfText = new TextDecoder('latin1').decode(bytes);
    assert.ok(pdfText.startsWith('%PDF-1.4\n'), 'Must start with PDF 1.4 header');
    assert.ok(pdfText.includes('Terminale S2'), 'Must include class name at top');
    assert.ok(pdfText.includes('Nom complet'), 'Must include Nom complet column header');
    assert.ok(pdfText.includes('Identifiant'), 'Must include Identifiant column header');
    assert.ok(!pdfText.includes('Mot de passe'), 'PDF table must NOT include passwords');
    assert.ok(pdfText.includes('ETU-0001') && pdfText.includes('ETU-0002'), 'Must list all students');
    assert.ok(pdfText.includes('%%EOF'), 'Must terminate with PDF EOF marker');
    assert.ok(pdfText.indexOf('ETU-0001') < pdfText.indexOf('ETU-0002'), 'Must order students sequentially');
  });
});

describe('UX & Authorization Safeguards', () => {
  it('requires confirmation dialog before signing out in SettingsScreen', () => {
    const settingsSrc = readFileSync(resolve(process.cwd(), 'src/SettingsScreen.tsx'), 'utf8');
    assert.match(settingsSrc, /confirmSignOut/);
    assert.match(settingsSrc, /<ConfirmDialog[\s\S]*Se déconnecter \?/);
  });

  it('uses Settings-style navigation cards for Admin Classes list', () => {
    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.match(adminSrc, /classes-menu-list/);
    assert.match(adminSrc, /class-back-link/);
    assert.match(adminSrc, /Toutes les classes/);
  });

  it('restricts photo deletion to admin in GalleryAdmin and restricts message deletion strictly to author', () => {
    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.match(adminSrc, /canDelete=\{profile\.role === 'admin'\}/);
    assert.match(adminSrc, /if \(!canDelete\) return;/);
    assert.match(adminSrc, /item\.author_id === authorId/);

    const msgrSrc = readFileSync(resolve(process.cwd(), 'src/Messenger.tsx'), 'utf8');
    assert.match(msgrSrc, /const canDeleteMessage = \(msg: ChatMessage\): boolean => \{\s*return msg\.from === profile\.id;\s*\};/);
    assert.match(msgrSrc, /const canDeleteForEveryone = \(msg: ChatMessage\): boolean => \{\s*return msg\.from === profile\.id;\s*\};/);
    assert.doesNotMatch(msgrSrc, /msg\.from === profile\.id \|\| profile\.role === 'admin'/);
    assert.match(msgrSrc, /Supprimer pour tout le monde/);
    assert.match(msgrSrc, /Supprimer pour moi/);
    assert.doesNotMatch(msgrSrc, /bubble-delete-btn/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /item\.author_id === currentUserId/);
    assert.match(teacherSrc, /item\.teacher_id === currentUserId/);
  });

  it('pins mobile Messenger composer at the bottom without iOS auto-zoom', () => {
    const cssSrc = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(cssSrc, /100dvh/);
    assert.match(cssSrc, /env\(safe-area-inset-bottom/);
    assert.match(cssSrc, /font-size:\s*16px/);
    assert.doesNotMatch(cssSrc, /\.bubble-delete-btn/);
  });

  it('disables accidental text selection app-wide except inside form controls', () => {
    const cssSrc = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(cssSrc, /body\s*\{[\s\S]*user-select:\s*none;/);
    assert.match(cssSrc, /input,\s*textarea,\s*select,\s*\[contenteditable='true'\]\s*\{[\s\S]*user-select:\s*text;/);
  });

  it('shows incoming sender avatar/name and directional bubble tails in Messenger', () => {
    const msgrSrc = readFileSync(resolve(process.cwd(), 'src/Messenger.tsx'), 'utf8');
    assert.match(msgrSrc, /showSender=\{!mine && !grouped\}/);
    assert.match(msgrSrc, /bubble-body-tail/);
    const cssSrc = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(cssSrc, /\.bubble-row-me \.bubble-body-tail::after/);
    assert.match(cssSrc, /\.bubble-row-other \.bubble-body-tail::after/);
  });

  it('wires text-only Mailbox strictly between teachers/admin and students', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/mail_messages\/\{mailId\}/);
    assert.match(rules, /isValidMailMessage\(incoming\(\)\)/);
    assert.match(rules, /data\.from_role == 'student' && data\.to_role in \['teacher', 'admin'\]/);
    assert.match(rules, /data\.to_role == 'student' && data\.from_role in \['teacher', 'admin'\]/);

    const mailSrc = readFileSync(resolve(process.cwd(), 'src/Mailbox.tsx'), 'utf8');
    assert.match(mailSrc, /Boîte de réception/);
    assert.match(mailSrc, /Envoyés/);
    assert.match(mailSrc, /Nouveau message/);
    assert.doesNotMatch(mailSrc, /type="file"/);

    for (const appFile of ['src/AdminApp.tsx', 'src/TeacherApp.tsx', 'src/StudentApp.tsx']) {
      const src = readFileSync(resolve(process.cwd(), appFile), 'utf8');
      assert.match(src, /<Mailbox/);
      assert.match(src, /id:\s*'mailbox'/);
    }
  });

  it('sorts mail recipients strictly by last name (final block) with tie-breaking', async () => {
    const { lastNameOf, sortRecipientsByLastName, splitPersonName, MAIL_PRIORITIES } = await import('./mailHelpers.ts');
    assert.deepEqual(splitPersonName('Souleymane Sonar Ngom'), {
      firstNames: 'Souleymane Sonar',
      lastName: 'Ngom',
    });
    assert.equal(lastNameOf('Awa Sow'), 'Sow');
    assert.deepEqual(splitPersonName('Diallo'), { firstNames: '', lastName: 'Diallo' });

    const list = [
      { id: '1', full_name: 'Awa Sow', role: 'student' as const, detail: 'TS2' },
      { id: '2', full_name: 'Souleymane Sonar Ngom', role: 'student' as const, detail: 'TS2' },
      { id: '3', full_name: 'Zackarie Diallo', role: 'student' as const, detail: 'TS2' },
      { id: '4', full_name: 'Aminata Diallo', role: 'student' as const, detail: 'TS2' },
    ];
    const sorted = sortRecipientsByLastName(list);
    assert.deepEqual(
      sorted.map((r) => r.full_name),
      ['Aminata Diallo', 'Zackarie Diallo', 'Souleymane Sonar Ngom', 'Awa Sow'],
    );
    assert.deepEqual(
      MAIL_PRIORITIES.map((p) => p.id),
      ['urgent', 'important', 'rappel', 'info', 'normal'],
    );
  });

  it('enforces priority enum in firestore.rules and full-page compose + class picker without modal or select', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /'priority'/);
    assert.match(rules, /data\.priority in \['normal', 'important', 'urgent', 'info', 'rappel'\]/);

    const mailSrc = readFileSync(resolve(process.cwd(), 'src/Mailbox.tsx'), 'utf8');
    assert.match(mailSrc, /view === 'compose'/);
    assert.match(mailSrc, /view === 'pick_class'/);
    assert.match(mailSrc, /view === 'pick_students'/);
    assert.match(mailSrc, /Tout sélectionner/);
    assert.match(mailSrc, /Choisir des destinataires/);
    assert.match(mailSrc, /mail-mention-panel/);
    assert.match(mailSrc, /aria-haspopup="menu"/);
    assert.doesNotMatch(mailSrc, /<Modal/);
    assert.doesNotMatch(mailSrc, /<select/);
    assert.doesNotMatch(mailSrc, /class-back-link/);

    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.match(adminSrc, /label="Prénom"/);
    assert.match(adminSrc, /label="Nom"/);
    assert.match(adminSrc, /classes=\{classes\}/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /classes=\{availableClasses\}/);
  });

  it('splits teacher affiliation, moves two-step class deletion to Classes menu, and uses independent Cours/Avancé panels', () => {
    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.doesNotMatch(adminSrc, /Retirer renforcement/);
    assert.doesNotMatch(adminSrc, /Autoriser renforcement/);
    assert.match(adminSrc, /Type d’affiliation/);
    assert.match(adminSrc, /Classes · Cours/);
    assert.match(adminSrc, /Classes · Renforcement/);
    assert.match(adminSrc, /_renforcement/);
    assert.match(adminSrc, /subscribeClasses/);
    assert.match(adminSrc, /deleteClassFromDb/);
    assert.match(adminSrc, /verifyAdminPassword/);
    assert.match(adminSrc, /Voulez-vous supprimer \?/);
    assert.match(adminSrc, /Mot de passe administrateur/);
    assert.match(adminSrc, /MoreHorizontal/);
    assert.match(adminSrc, /class-track-panel-grid/);
    assert.match(adminSrc, /class-row-card/);
    assert.match(adminSrc, /Avancé/);

    const settingsSrc = readFileSync(resolve(process.cwd(), 'src/SettingsScreen.tsx'), 'utf8');
    assert.doesNotMatch(settingsSrc, /deleteClassFromDb/);
    assert.doesNotMatch(settingsSrc, /verifyAdminPassword/);
    assert.doesNotMatch(settingsSrc, /Suppression des classes/);

    const authSrc = readFileSync(resolve(process.cwd(), 'src/lib/auth.ts'), 'utf8');
    assert.match(authSrc, /export async function verifyAdminPassword/);

    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /isValidAssignment[\s\S]*track in \['ecole', 'renforcement'\]/);

    const publicSrc = readFileSync(resolve(process.cwd(), 'src/PublicSite.tsx'), 'utf8');
    assert.doesNotMatch(publicSrc, /subscribeClasses/);
    assert.doesNotMatch(publicSrc, /Actualités/);
    assert.match(publicSrc, /6e à 3e|6e à la 3e/);
    assert.match(publicSrc, /Lycée Scientifique|séries scientifiques/i);

    const htmlSrc = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    assert.match(htmlSrc, /6e à la 3e/);
    assert.match(htmlSrc, /twitter:card/);
    assert.match(htmlSrc, /application\/ld\+json/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /subscribeClasses/);
    assert.match(teacherSrc, /fetchTeacherAssignmentDetails/);
  });
});

describe('LaTeX, Quiz IA, Galerie interne, Camera & Lecteur interne', () => {
  it('parses inline and display LaTeX math segments accurately', async () => {
    const { parseLatexSegments, containsLatex } = await import('./latexParser.ts');
    assert.equal(containsLatex('Sans formule ici.'), false);
    assert.equal(containsLatex('Résoudre $x^2 - 4 = 0$ dans $\\mathbb{R}$.'), true);

    const segments = parseLatexSegments('Soit $f(x) = x^2$. Calculer $$\\int_0^1 x^2\\,dx$$ puis \\(a+b\\) et \\[c^2 = a^2+b^2\\].');
    assert.deepEqual(
      segments.map((s) => s.type),
      ['text', 'inline', 'text', 'display', 'text', 'inline', 'text', 'display', 'text'],
    );
    assert.equal(segments[1].value, 'f(x) = x^2');
    assert.equal(segments[3].value, '\\int_0^1 x^2\\,dx');
    assert.equal(segments[5].value, 'a+b');
    assert.equal(segments[7].value, 'c^2 = a^2+b^2');
  });

  it('grades quiz attempts accurately and computes /20 grade', async () => {
    const { gradeQuizAttempt } = await import('./quizGrading.ts');
    const questions = [
      { id: 'q1', prompt: 'Combien vaut $2+2$ ?', options: ['3', '4', '5', '6'], points: 2 },
      { id: 'q2', prompt: 'Dérivée de $x^2$', options: ['x', '2x', 'x^3', '2'], points: 3 },
    ];
    const key = [
      { question_id: 'q1', correct_index: 1, explanation: '$2+2=4$', points: 2 },
      { question_id: 'q2', correct_index: 1, explanation: "$(x^2)'=2x$", points: 3 },
    ];

    const perfect = gradeQuizAttempt(questions, key, { q1: 1, q2: 1 });
    assert.equal(perfect.score, 5);
    assert.equal(perfect.totalPoints, 5);
    assert.equal(perfect.gradeOn20, 20);
    assert.equal(perfect.correctCount, 2);

    const partial = gradeQuizAttempt(questions, key, { q1: 1, q2: 0 });
    assert.equal(partial.score, 2);
    assert.equal(partial.gradeOn20, 8);
    assert.equal(partial.correctCount, 1);
    assert.equal(partial.details[0].is_correct, true);
    assert.equal(partial.details[1].is_correct, false);
    assert.equal(partial.details[1].explanation, "$(x^2)'=2x$");
  });

  it('keeps server OpenRouter GLM-5.3 Flash routes, separated quiz answer keys, internal reader, gallery upload, camera capture, and safe voice audio allowlist', () => {
    const serverSrc = readFileSync(resolve(process.cwd(), 'server.ts'), 'utf8');
    assert.match(serverSrc, /\/api\/ai\/generate-quiz/);
    assert.match(serverSrc, /\/api\/ai\/analyze-submission/);
    assert.match(serverSrc, /process\.env\.OPENROUTER_API_KEY/);
    assert.match(serverSrc, /https:\/\/openrouter\.ai\/api\/v1\/chat\/completions/);
    assert.match(serverSrc, /z-ai\/glm-5\.3-flash/);
    assert.doesNotMatch(serverSrc, /@google\/genai/);

    const msgrSrc = readFileSync(resolve(process.cwd(), 'src/Messenger.tsx'), 'utf8');
    assert.doesNotMatch(msgrSrc, /VoiceCallModal/);

    const rulesSrc = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rulesSrc, /data\.kind in \['text', 'file'\]/);
    assert.match(rulesSrc, /\^data:audio\/\(webm\|mp4\|mpeg\|mp3\|ogg\|wav\|x-wav\|aac\|x-m4a\|opus\)/);
    assert.doesNotMatch(rulesSrc, /\^data:video\//);
    assert.doesNotMatch(rulesSrc, /match \/videos\//);
    assert.match(rulesSrc, /data\.encoding == 'gzip'/);

    const teacherNoVid = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.doesNotMatch(teacherNoVid, /VideosScreen|VideoForm|video\/mp4|'videos'/);

    const studentNoVid = readFileSync(resolve(process.cwd(), 'src/StudentApp.tsx'), 'utf8');
    assert.doesNotMatch(studentNoVid, /VideosScreen|'videos'/);

    const storageSrc = readFileSync(resolve(process.cwd(), 'src/lib/storage.ts'), 'utf8');
    assert.doesNotMatch(storageSrc, /video\/mp4|'videos'/);
    assert.match(storageSrc, /compressBlobForStorage/);
    assert.match(storageSrc, /decompressBytesGzip/);
    assert.doesNotMatch(storageSrc, /compressez/i);

    assert.doesNotMatch(msgrSrc, /isVideoMessage|video\/\*/);
    assert.match(msgrSrc, /uploadStaffAttachment/);

    const settingsSrc = readFileSync(resolve(process.cwd(), 'src/SettingsScreen.tsx'), 'utf8');
    assert.doesNotMatch(settingsSrc, /Compression WebP|compressée|en WebP/i);

    const viewerSrc = readFileSync(resolve(process.cwd(), 'src/components/DocumentViewer.tsx'), 'utf8');
    assert.match(viewerSrc, /pdfjs-dist/);
    assert.match(viewerSrc, /CSSE-SADA TAMIMOU WANE/);

    const latexSrc = readFileSync(resolve(process.cwd(), 'src/components/LatexText.tsx'), 'utf8');
    assert.match(latexSrc, /trust:\s*false/);

    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.match(adminSrc, /Image interne/);
    assert.match(adminSrc, /Lien URL/);

    const quizTeacherSrc = readFileSync(resolve(process.cwd(), 'src/components/QuizTeacherPanel.tsx'), 'utf8');
    assert.match(quizTeacherSrc, /'quiz_answer_keys'/);
    assert.match(quizTeacherSrc, /'quizzes'/);
    assert.match(quizTeacherSrc, /screen:\s*'ai-upload'/);
    assert.doesNotMatch(quizTeacherSrc, /'choose'|Création manuelle|Créer manuellement/);

    const quizStudentSrc = readFileSync(resolve(process.cwd(), 'src/components/QuizStudentPanel.tsx'), 'utf8');
    assert.match(quizStudentSrc, /'quiz_answer_keys'/);
    assert.match(quizStudentSrc, /gradeQuizAttempt/);

    const studentSrc = readFileSync(resolve(process.cwd(), 'src/StudentApp.tsx'), 'utf8');
    assert.match(studentSrc, /CameraCaptureModal/);
    assert.match(studentSrc, /QuizStudentPanel/);
    assert.match(studentSrc, /DocumentViewer/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /QuizTeacherPanel/);
    assert.match(teacherSrc, /DocumentViewer/);
    assert.match(teacherSrc, /bareme-editor/);
    assert.match(teacherSrc, /requestSubmissionAnalysis/);

    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/quizzes\/\{quizId\}[\s\S]*?allow list:[^;]*resource\.data\.teacher_id is string/);
    assert.match(rules, /match \/quizzes\/\{quizId\}[\s\S]*?allow list:[^;]*resource\.data\.class_id is string/);
    assert.match(rules, /match \/quiz_answer_keys\/\{quizId\}/);
    assert.match(rules, /match \/quiz_attempts\/\{attemptId\}/);
    assert.match(rules, /isSafeGalleryImageRef/);
  });

  it('silently compresses compressible files with gzip and round-trips losslessly', async () => {
    const {
      compressBlobForStorage,
      decodeDataUrlBytes,
      decompressBytesGzip,
      encodeDataUrl,
    } = await import('./compression.ts');

    const repetitiveText = 'Mathématiques Terminale S2 — ∫_0^1 x^2 dx = 1/3.\n'.repeat(200);
    const inputBytes = new TextEncoder().encode(repetitiveText);
    const blob = new Blob([inputBytes], { type: 'application/pdf' });

    const packed = await compressBlobForStorage(blob);
    assert.equal(packed.encoding, 'gzip');
    assert.ok(packed.storedSize < packed.originalSize);

    const dataUrl = encodeDataUrl(packed.storedBytes, 'application/gzip');
    assert.match(dataUrl, /^data:application\/gzip;base64,/);
    const restoredBytes = await decompressBytesGzip(decodeDataUrlBytes(dataUrl));
    assert.equal(new TextDecoder().decode(restoredBytes), repetitiveText);

    const { randomBytes } = await import('node:crypto');
    const noise = new Uint8Array(randomBytes(2048));
    const noisePacked = await compressBlobForStorage(new Blob([noise]));
    assert.equal(noisePacked.encoding, 'identity');
    assert.equal(noisePacked.storedSize, noise.byteLength);
  });
});

describe('Quiz séquentiel, Initialisation, Programme de cours et Tableau A4', () => {
  it('enforces sequential quiz answering without question jump strip', () => {
    const quizStudentSrc = readFileSync(resolve(process.cwd(), 'src/components/QuizStudentPanel.tsx'), 'utf8');
    assert.doesNotMatch(quizStudentSrc, /qz-runner-nav|qz-runner-dot/);
    assert.match(quizStudentSrc, /allAnswered/);

    const quizTeacherSrc = readFileSync(resolve(process.cwd(), 'src/components/QuizTeacherPanel.tsx'), 'utf8');
    assert.match(quizTeacherSrc, /qz-q-pager/);
  });

  it('includes Firestore rules for class_subjects and course_programs', () => {
    const rules = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
    assert.match(rules, /match \/class_subjects\/\{classId\}/);
    assert.match(rules, /isValidClassSubjects/);
    assert.match(rules, /match \/course_programs\/\{programId\}/);
    assert.match(rules, /isValidCourseProgram/);
  });

  it('integrates Admin initialization into existing tabs, removes level selector on class creation, and optimizes landing bundle', () => {
    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.doesNotMatch(adminSrc, /InitialisationScreen/);
    assert.doesNotMatch(adminSrc, /id:\s*'init'/);
    assert.doesNotMatch(adminSrc, /newClassLevel/);
    assert.match(adminSrc, /SubjectsStudioScreen/);
    assert.match(adminSrc, /id:\s*'subjects',\s*label:\s*'Matières'/);
    assert.match(adminSrc, /ClassRosterA4Modal/);
    assert.match(adminSrc, /saveClassSubjects/);

    const appSrc = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.doesNotMatch(appSrc, /from '@\/lib\/auth'/);
    assert.match(appSrc, /from '@\/lib\/sessionState'/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.match(teacherSrc, /CourseProgramPanel/);
    assert.match(teacherSrc, /course-class-tile/);
    assert.match(teacherSrc, /allowMultiClass/);

    const studentSrc = readFileSync(resolve(process.cwd(), 'src/StudentApp.tsx'), 'utf8');
    assert.match(studentSrc, /CourseProgramPanel/);
    assert.match(studentSrc, /fetchCourseProgramsForClasses/);
    assert.doesNotMatch(studentSrc, /'evaluations'|"evaluations"/);

    const a4Src = readFileSync(resolve(process.cwd(), 'src/components/ClassRosterA4Modal.tsx'), 'utf8');
    assert.match(a4Src, /splitPersonName/);
    assert.match(a4Src, /<th>Prénom<\/th>/);
    assert.match(a4Src, /<th>Nom<\/th>/);
    assert.match(a4Src, /Identifiant/);
    assert.doesNotMatch(a4Src, /display_password|password/);
  });

  it('replaces Comptes with Élève and Professeur tabs, secures class & subject creation with admin password, and eliminates wide admin/teacher tables', () => {
    const adminSrc = readFileSync(resolve(process.cwd(), 'src/AdminApp.tsx'), 'utf8');
    assert.doesNotMatch(adminSrc, /id:\s*'accounts'/);
    assert.doesNotMatch(adminSrc, /<table/);
    assert.match(adminSrc, /id:\s*'students',\s*label:\s*'Élève'/);
    assert.match(adminSrc, /id:\s*'teachers',\s*label:\s*'Professeur'/);
    assert.match(adminSrc, /createClassPassword/);
    assert.match(adminSrc, /verifyAdminPassword\(createClassPassword\)/);
    assert.match(adminSrc, /verifyAdminPassword\(adminPassword\)/);
    assert.match(adminSrc, /verifyAdminPassword\(adminPwd\)/);
    assert.doesNotMatch(adminSrc, /SUBJECT_PRESETS|subject-studio-presets|subject-studio-grid/);
    assert.match(adminSrc, /Sélectionner les matières/);
    assert.match(adminSrc, /modalStep === 'name'/);
    assert.match(adminSrc, /modalStep === 'password'/);
    assert.match(adminSrc, /aria-haspopup="menu"/);

    const teacherSrc = readFileSync(resolve(process.cwd(), 'src/TeacherApp.tsx'), 'utf8');
    assert.doesNotMatch(teacherSrc, /<table/);
    assert.match(teacherSrc, /teacher-raw-list/);

    const shellSrc = readFileSync(resolve(process.cwd(), 'src/AppShell.tsx'), 'utf8');
    assert.doesNotMatch(shellSrc, /sidebar-footer|mobile-sheet-footer/);
    assert.match(shellSrc, /aria-label="Paramètres"/);

    const cssSrc = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.match(cssSrc, /@media \(max-width: 900px\)[\s\S]*?\.content \{[\s\S]*?overflow-y:\s*auto;[\s\S]*?border-radius:\s*26px 26px 0 0;/);
    assert.match(cssSrc, /\.subjects-modal-head/);
    assert.match(cssSrc, /body:has\(\.backdrop, \.a4-reader-backdrop, \.media-lightbox\) \.mobile-fab/);

    const uiSrc = readFileSync(resolve(process.cwd(), 'src/components/ui.tsx'), 'utf8');
    assert.match(uiSrc, /createPortal\(/);
    assert.match(uiSrc, /document\.body/);

    const docSrc = readFileSync(resolve(process.cwd(), 'src/components/DocumentViewer.tsx'), 'utf8');
    assert.match(docSrc, /createPortal\(/);

    const a4Src = readFileSync(resolve(process.cwd(), 'src/components/ClassRosterA4Modal.tsx'), 'utf8');
    assert.match(a4Src, /createPortal\(/);
  });
});


