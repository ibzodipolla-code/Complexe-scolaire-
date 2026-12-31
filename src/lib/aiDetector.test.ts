import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSubmissionText, computeCohortMatches } from './aiDetector.ts';

test('ignores very short submission notes without falsely flagging AI', () => {
  const report = analyzeSubmissionText('Voici mon travail, voir le fichier PDF joint.');
  assert.equal(report.verdict, 'insufficient');
  assert.equal(report.score, 0);
  assert.equal(report.hardArtifact, false);
});

test('scores authentic student homework with varied rhythm as likely human', () => {
  const studentText = [
    'Alors pour la question 1, j\'ai d\'abord calculé delta.',
    'Delta = b^2 - 4ac = 25 - 16 = 9.',
    'Comme 9 est positif on a deux solutions. x1 = (-5-3)/2 = -4 et x2 = (-5+3)/2 = -1.',
    'Du coup S = {-4 ; -1}.',
    'Pour la question 2 j\'ai pas trop réussi la dernière limite mais je pense que ça tend vers +infini parce que x^2 grandit beaucoup plus vite que 3x.',
    'J\'ai vérifié avec ma calculatrice pour x = 100 et ça donne un très grand nombre positif.',
    'Bref voilà ce que j\'ai trouvé !',
  ].join('\n');

  const report = analyzeSubmissionText(studentText);
  assert.equal(report.verdict, 'human');
  assert.ok(report.score < 42, `expected < 42, got ${report.score}`);
});

test('detects typical French ChatGPT / Gemini formatted homework response', () => {
  const aiText = `Bien sûr ! Voici une réponse structurée et complète à votre exercice.

## Étape 1 : Analyse des données
Il convient de noter que la fonction étudiée est un polynôme du second degré. Il est important de souligner que le discriminant joue un rôle crucial dans la détermination des racines réelles.

- **Calcul du discriminant** : Appliquons la formule \\Delta = b^2 - 4ac = 9.
- **Racines réelles** : \\boxed{x_1 = -4} et \\boxed{x_2 = -1}.
- **Vérification** : Cela permet de mieux comprendre la factorisation obtenue.

## Conclusion finale
En conclusion, on peut affirmer que la méthode utilisée est rigoureuse et sans ambiguïté. D'une part, les calculs sont exacts ; d'autre part, le raisonnement répond de manière exhaustive à la consigne. N'hésitez pas à me demander si vous avez d'autres questions !`;

  const report = analyzeSubmissionText(aiText);
  assert.equal(report.verdict, 'ai');
  assert.equal(report.hardArtifact, true);
  assert.ok(report.score >= 70, `expected >= 70, got ${report.score}`);
  assert.ok(report.matchedMarkers.length >= 4);
});

test('flags polished unformatted LLM prose without markdown artifacts', () => {
  const subtleAi = [
    'Dans le cadre de cette étude scientifique, il convient de noter que la photosynthèse joue un rôle fondamental dans la survie des écosystèmes terrestres. Par ailleurs, la lumière solaire est captée par la chlorophylle afin de produire de l\'énergie chimique utilisable par la plante.',
    'En outre, la transformation du dioxyde de carbone en glucose illustre une approche rigoureuse de la conservation de la matière. Il est essentiel de souligner que l\'oxygène libéré constitue un élément indispensable à la respiration cellulaire de nombreux organismes vivants.',
    'D\'une part, cette réaction biochimique assure l\'équilibre atmosphérique global à travers des mécanismes parfaitement régulés. D\'autre part, elle permet de mieux comprendre les interactions complexes entre les producteurs primaires et l\'ensemble de la chaîne alimentaire.',
    'En conclusion, force est de constater que la maîtrise de ces processus cellulaires demeure incontournable pour analyser les enjeux écologiques contemporains de manière exhaustive.',
  ].join('\n\n');

  const report = analyzeSubmissionText(subtleAi);
  assert.ok(report.verdict === 'ai' || report.verdict === 'suspect', `unexpected verdict: ${report.verdict} (${report.score})`);
  assert.ok(report.score >= 45, `expected >= 45, got ${report.score}`);
});

test('detects high cohort similarity when two students copy the same text', () => {
  const shared = 'Dans le cadre de cette analyse thermodynamique, le rendement maximal d’un moteur thermique dépend exclusivement des températures des sources chaude et froide selon le théorème de Carnot. Il convient de noter que les pertes par frottement réduisent toujours ce rendement en pratique.';
  const target = { id: 's1', text: `${shared} Ainsi, le résultat obtenu reste cohérent.` };
  const peers = [
    { id: 's2', studentId: 'etu-2', text: `${shared} Donc la valeur finale est cohérente.` },
    { id: 's3', studentId: 'etu-3', text: 'Pour la partie mécanique, la vitesse initiale vaut cinq mètres par seconde et l’accélération reste nulle sur tout le trajet rectiligne.' },
  ];

  const matches = computeCohortMatches(target, peers, 35);
  assert.equal(matches.length, 1);
  assert.equal(matches[0]?.studentId, 'etu-2');
  assert.ok((matches[0]?.similarity ?? 0) >= 60);
});
