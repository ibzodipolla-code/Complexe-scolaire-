import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { analyzeSubmissionText, computeCohortMatches, verdictTone } from '../src/lib/aiDetector.js';
import { buildClassRosterPdfBytes, classRosterPdfFilename, sortStudentsByOrder } from '../src/lib/classPdf.js';
import { firebaseConfig } from '../src/lib/firebase-config.js';
import { lastNameOf, mailPriorityLabel, normalizePriority, sortRecipientsByLastName, splitPersonName } from '../src/lib/mailHelpers.js';
import { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from '../src/lib/urlSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VANILLA_ROOT = path.resolve(__dirname, '..');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

test('firebaseConfig contient les champs Firebase requis', () => {
  assert.ok(firebaseConfig.apiKey.length > 10);
  assert.ok(firebaseConfig.projectId.length > 3);
  assert.ok(firebaseConfig.firestoreDatabaseId.length > 3);
  assert.ok(firebaseConfig.storageBucket.length > 3);
});

test('aiDetector : score, verdict et similarité de cohorte', () => {
  const shortRes = analyzeSubmissionText('Bonjour');
  assert.equal(shortRes.verdict, 'insufficient');
  assert.equal(verdictTone(shortRes.verdict), 'gray');

  const humanText =
    "J'ai commencé l'exercice hier soir avec mon cahier de brouillon mais je bloque un peu sur la dérivée seconde de f(x). " +
    "Au début j'ai trouvé 2x - 3 puis en vérifiant le signe sur [0; 4] je me suis trompé dans le tableau. " +
    "Est-ce qu'on doit garder le dénominateur factorisé ou tout développer avant d'étudier la limite en +infini ?";
  const humanRes = analyzeSubmissionText(humanText);
  assert.ok(humanRes.score < 55, `Score humain attendu < 55, reçu ${humanRes.score}`);

  const a = analyzeSubmissionText(
    "Bien sûr, voici une réponse structurée et détaillée à votre exercice :\n\n" +
      "D'une part, il convient de souligner que l'étude approfondie de cette problématique joue un rôle crucial dans la compréhension globale du sujet. " +
      "Force est de constater que l'analyse rigoureuse des paramètres permet de mieux comprendre les résultats de manière exhaustive.\n\n" +
      "En conclusion, cette approche méthodique garantit une maîtrise optimale. N'hésitez pas à me demander si vous avez d'autres questions !",
  );
  assert.ok(a.score >= 55, `Score IA attendu >= 55, reçu ${a.score}`);
  assert.equal(verdictTone(a.verdict), 'red');

  const cohort = computeCohortMatches(
    {
      id: 'sub-1',
      text: 'La fonction est continue sur R et dérivable sur chaque intervalle ouvert. Par conséquent, le théorème des valeurs intermédiaires s’applique directement pour montrer existence et unicité.',
    },
    [
      {
        id: 'sub-2',
        studentId: 'etu-001',
        text: 'La fonction est continue sur R et dérivable sur chaque intervalle ouvert. Par conséquent, le théorème des valeurs intermédiaires s’applique directement pour montrer existence et unicité.',
      },
      {
        id: 'sub-3',
        studentId: 'etu-002',
        text: 'Exercice complètement différent avec un calcul de matrice inverse et déterminant non nul.',
      },
    ],
  );
  assert.equal(cohort.length, 1);
  assert.equal(cohort[0].studentId, 'etu-001');
  assert.ok(cohort[0].similarity >= 85);
});

test('mailHelpers : tri par nom de famille et mentions', () => {
  assert.deepEqual(splitPersonName('Aminata Sow'), { firstNames: 'Aminata', lastName: 'Sow' });
  assert.equal(lastNameOf('Mamadou Lamine Ba'), 'Ba');
  assert.equal(normalizePriority('urgent'), 'urgent');
  assert.equal(normalizePriority('unknown'), 'normal');
  assert.equal(mailPriorityLabel('important'), 'Important');

  const sorted = sortRecipientsByLastName([
    { id: '1', full_name: 'Zeinabou Traoré' },
    { id: '2', full_name: 'Alioune Badara Diallo' },
    { id: '3', full_name: 'Fatou Ba' },
  ]);
  assert.deepEqual(sorted.map((x) => x.id), ['3', '2', '1']);
});

test('urlSafety : bloque javascript:, data:text/html et autorise https / WebP sûr', () => {
  assert.equal(isSafeHttpUrl('https://exemple.sn/photo.webp'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMediaUrl('/logos/student/01.webp'), true);
  assert.equal(isSafeMediaUrl('//evil.example/x.png'), false);
  assert.equal(isSafeDataMediaUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeDataMediaUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4'), true);
  assert.equal(sanitizeDownloadName('devoir/../final:v1?.pdf'), 'devoir_.._final_v1_.pdf');
});

test('classPdf : génère un PDF %PDF-1.4 valide et trie les identifiants', () => {
  const ordered = sortStudentsByOrder([
    { id: '2', identifiant: 'ETU-010', email: 'etu-010@csse-sada.sn', full_name: 'Ndeye Fall' },
    { id: '1', identifiant: 'ETU-002', email: 'etu-002@csse-sada.sn', full_name: 'Ibrahima Sarr' },
  ]);
  assert.deepEqual(ordered.map((s) => s.identifiant), ['ETU-002', 'ETU-010']);
  assert.equal(classRosterPdfFilename('Première S1'), 'liste-premiere-s1.pdf');

  const bytes = buildClassRosterPdfBytes('Terminale S1', ordered, new Date('2026-01-15T10:00:00Z'));
  const text = new TextDecoder('latin1').decode(bytes);
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('Terminale S1'));
  assert.ok(text.includes('ETU-002'));
  assert.ok(text.includes('%%EOF'));
});

test('Hygiène Vanilla : aucun Node/React/JSX/mock et syntaxe ES Module valide', () => {
  const srcFiles = walkFiles(path.join(VANILLA_ROOT, 'src')).filter((f) => f.endsWith('.js'));
  const htmlFile = fs.readFileSync(path.join(VANILLA_ROOT, 'index.html'), 'utf8');

  assert.ok(!/text\/babel|react|lucide-react/i.test(htmlFile));
  assert.ok(srcFiles.length >= 30);

  const forbidden = [
    /from\s+['"]react['"]/,
    /from\s+['"]react-dom/,
    /from\s+['"]lucide-react/,
    /from\s+['"]@\//,
    /db\.js/,
    /\.tsx['"]/,
  ];

  const exportCache = new Map();
  function getExports(filePath) {
    if (exportCache.has(filePath)) return exportCache.get(filePath);
    const code = fs.readFileSync(filePath, 'utf8');
    const names = new Set();
    for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/g)) {
      names.add(m[1]);
    }
    for (const m of code.matchAll(/export\s*\{([^}]+)\}/g)) {
      for (const part of m[1].split(',')) {
        const clean = part.trim();
        if (!clean) continue;
        const asMatch = clean.match(/\bas\s+([A-Za-z0-9_$]+)$/);
        names.add(asMatch ? asMatch[1] : clean);
      }
    }
    exportCache.set(filePath, names);
    return names;
  }

  for (const file of srcFiles) {
    const code = fs.readFileSync(file, 'utf8');
    for (const re of forbidden) {
      assert.equal(re.test(code), false, `Référence interdite (${re}) trouvée dans ${file}`);
    }
    // Syntaxe ESM vérifiée par node --check
    execFileSync(process.execPath, ['--check', file]);

    // Vérifie que tous les imports relatifs existent et exportent bien les symboles demandés
    for (const m of code.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"](\.[^'"]+)['"]/g)) {
      const target = path.resolve(path.dirname(file), m[2]);
      assert.ok(fs.existsSync(target), `Import manquant: ${m[2]} depuis ${file}`);
      const targetExports = getExports(target);
      for (const rawSpec of m[1].split(',')) {
        const spec = rawSpec.trim();
        if (!spec) continue;
        const orig = spec.split(/\s+as\s+/)[0].trim();
        assert.ok(
          targetExports.has(orig),
          `Symbole '${orig}' introuvable dans ${path.relative(VANILLA_ROOT, target)} (importé depuis ${path.relative(VANILLA_ROOT, file)})`,
        );
      }
    }
  }
});
