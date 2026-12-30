export type DetectionVerdict = 'human' | 'suspect' | 'ai' | 'insufficient';
export type DetectionConfidence = 'low' | 'moderate' | 'high';

export type SignalKey =
  | 'markers'
  | 'structure'
  | 'burstiness'
  | 'lexical'
  | 'symmetry'
  | 'typography'
  | 'ngrams'
  | 'functionWords';

export type SignalScore = {
  key: SignalKey;
  label: string;
  score: number; // 0 à 100 (plus élevé = plus typique de l'IA)
  weight: number;
  detail: string;
};

export type HighlightedMarker = {
  phrase: string;
  category: 'ia' | 'structure' | 'latex' | 'symetrie' | 'unicode';
  count: number;
  weight: number;
};

export type DetectionStats = {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceWords: number;
  burstinessCv: number;
  lexicalRichness: number; // indice de Guiraud / diversité
  hapaxRatio: number;
  yuleK: number;
  bigramRepeatRatio: number;
  markdownDensity: number;
};

export type DetectionReport = {
  score: number; // 0 à 100
  verdict: DetectionVerdict;
  verdictLabel: string;
  confidence: DetectionConfidence;
  confidenceLabel: string;
  signals: SignalScore[];
  matchedMarkers: HighlightedMarker[];
  reasons: string[];
  stats: DetectionStats;
  hardArtifact: boolean;
};

export type CohortMatch = {
  submissionId: string;
  studentId: string;
  similarity: number; // 0 à 100
  sharedPhrases: string[];
};

/* ---------- Lexiques calibrés français / scientifique / anglais ---------- */

type MarkerRule = {
  label: string;
  pattern: RegExp;
  weight: number;
  hard?: boolean;
};

const CRITICAL_LLM_PATTERNS: MarkerRule[] = [
  { label: 'Auto-référence IA', pattern: /\b(en tant qu['’](?:ia|intelligence artificielle|assistant|mod[èe]le)|as an ai(?: language model)?|je suis une ia)\b/gi, weight: 45, hard: true },
  { label: 'Ouverture conversationnelle IA', pattern: /\b(bien s[ûu]r[,!.\s]+voici|avec plaisir[,!.\s]+voici|certainly[,!.\s]+here is|absolument\s*!|excellente question\s*!|voici une (?:r[ée]ponse|proposition|solution|explication|d[ée]monstration)(?: claire| compl[èe]te| structur[ée]e| d[ée]taill[ée]e)?)\b/gi, weight: 32, hard: true },
  { label: 'Clôture conversationnelle IA', pattern: /\b(n['’]h[ée]sitez pas [àa] (?:me |nous )?(?:demander|poser|revenir)|si vous (?:avez|souhaitez) d['’]autres questions|j['’]esp[èe]re que (?:cela|cette r[ée]ponse) vous (?:aide|aidera)|feel free to ask|let me know if you need)\b/gi, weight: 34, hard: true },
];

const DISCOURSE_MARKERS_FR: MarkerRule[] = [
  { label: 'Il convient de noter', pattern: /\bil convient de (?:noter|souligner|rappeler|pr[ée]ciser|remarquer)\b/gi, weight: 14 },
  { label: 'Il est important / essentiel de', pattern: /\bil est (?:important|essentiel|crucial|fondamental|primordial|indispensable|pertinent|n[ée]cessaire) de (?:noter|souligner|rappeler|comprendre|pr[ée]ciser|mentionner|tenir compte)\b/gi, weight: 13 },
  { label: 'Force est de constater', pattern: /\bforce est de constater\b/gi, weight: 15 },
  { label: 'Joue un rôle clé / crucial', pattern: /\bjoue(?:nt)? un r[ôo]le (?:crucial|essentiel|fondamental|majeur|d[ée]terminant|central|cl[ée]|primordial)\b/gi, weight: 13 },
  { label: 'En conclusion / en somme / en définitive', pattern: /\b(en conclusion|en somme|en d[ée]finitive|pour conclure|en r[ée]sum[ée])\s*,/gi, weight: 10 },
  { label: 'À la lumière de', pattern: /\b[àa] la lumi[èe]re de\b/gi, weight: 12 },
  { label: 'Dans le cadre de', pattern: /\bdans le cadre de\b/gi, weight: 6 },
  { label: 'Par ailleurs / de plus / en outre', pattern: /\b(par ailleurs|en outre|de surcro[îi]t|qui plus est)\s*,/gi, weight: 7 },
  { label: 'De manière exhaustive / rigoureuse', pattern: /\bde mani[èe]re (?:exhaustive|rigoureuse|m[ée]thodique|syst[ée]matique|optimale|cohérente|coherente|approfondie)\b/gi, weight: 11 },
  { label: 'Sans ambiguïté / avec précision', pattern: /\b(sans ambigu[ïi]t[ée]|de fa[çc]on optimale|en parfaite ad[ée]quation|mise en [œoe]uvre)\b/gi, weight: 9 },
  { label: 'Cela permet de mieux comprendre', pattern: /\b(cela|ceci) permet(?:tra)? de (?:mieux )?(?:comprendre|illustrer|garantir|assurer|mettre en [ée]vidence|d[ée]montrer)\b/gi, weight: 9 },
  { label: 'Nous allons maintenant / procédons', pattern: /\b(nous allons maintenant|proc[ée]dons (?:maintenant )?[àa]|[ée]tape par [ée]tape|examinons maintenant)\b/gi, weight: 12 },
  { label: 'Rappelons que / notons que', pattern: /\b(rappelons que|notons que|observons que|remarquons que|soulignons que)\b/gi, weight: 6 },
  { label: 'Ainsi, on peut affirmer', pattern: /\bainsi,\s+(?:on peut|nous pouvons)\s+(?:affirmer|conclure|d[ée]duire|observer|constater)\b/gi, weight: 10 },
  { label: 'En tenant compte de / grâce à', pattern: /\b(en tenant compte de|tout en (?:veillant|assurant|garantissant|tenant compte)|[àa] travers une approche)\b/gi, weight: 8 },
  { label: 'Approche holistique / dynamique / complexe', pattern: /\b(approche (?:holistique|rigoureuse|int[ée]gr[ée]e|structur[ée]e|globale)|paysage (?:en constante|actuel)|enjeu(?:x)? majeur(?:s)?|multidimensionnel(?:le)?s?|incontournable(?:s)?|tapisserie|pivot(?:al)?)\b/gi, weight: 12 },
  { label: 'Structure scolaire IA', pattern: /(?:^|\n)\s*(?:[-*•#]+\s*)?(?:\*{1,2})?(?:[ée]tape\s*\d+|r[ée]sultat final|conclusion finale|r[ée]sum[ée] des [ée]tapes|v[ée]rification\s*:|r[ée]ponse finale|donn[ée]es\s*:|m[ée]thode\s*:)/gi, weight: 10 },
  { label: 'Marqueurs IA anglais', pattern: /\b(delve(?:s|d)?|furthermore|moreover|it is worth noting|in conclusion,|crucial role|comprehensive overview|tapestry|underscores|leverage(?:s|d)?|paramount|seamless(?:ly)?|navigating the)\b/gi, weight: 12 },
];

const FRENCH_FUNCTION_WORDS = new Set([
  'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'et', 'ou',
  'mais', 'donc', 'or', 'ni', 'car', 'que', 'qui', 'quoi', 'dont', 'où', 'ce',
  'cet', 'cette', 'ces', 'son', 'sa', 'ses', 'leur', 'leurs', 'mon', 'ma', 'mes',
  'ton', 'ta', 'tes', 'notre', 'nos', 'votre', 'vos', 'je', 'tu', 'il', 'elle',
  'on', 'nous', 'vous', 'ils', 'elles', 'se', 's', 'y', 'en', 'ne', 'n', 'pas',
  'plus', 'dans', 'par', 'pour', 'avec', 'sans', 'sur', 'sous', 'vers', 'chez',
  'entre', 'est', 'sont', 'était', 'être', 'avoir', 'a', 'ont', 'avait', 'fait',
  'peut', 'peuvent', 'comme', 'si', 'tout', 'tous', 'toute', 'toutes', 'à', 'aussi',
]);

const STUDENT_INFORMAL_RE = /\b(j['’]ai|moi|mon prof|pcq|parce que|du coup|bref|bah|euh|ex\s*:|cad|c\.?à\.?d\.?|voir (?:le )?pdf|voil[àa]|pas trop|je trouve|je pense|j['’]arrive|j['’]ai trouv[ée]|on voit bien|ça marche|ca marche)\b/gi;

const COHORT_STOPWORDS = new Set([
  'les', 'des', 'une', 'pour', 'dans', 'avec', 'sur', 'par', 'plus', 'mais',
  'donc', 'que', 'qui', 'est', 'sont', 'aux', 'cette', 'ces', 'nous', 'vous',
  'leur', 'elle', 'ils', 'elles', 'tout', 'tous', 'comme', 'être', 'avoir',
  'fait', 'aussi', 'sans', 'entre', 'vers', 'chez', 'notre', 'votre', 'peut',
]);

/* ---------- Utilitaires de normalisation & statistiques ---------- */

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function stddev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function normalizeForWords(text: string): string {
  return text
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$+/g, ' ');
}

function tokenizeWords(text: string): string[] {
  const cleaned = normalizeForWords(text).toLowerCase();
  return cleaned.match(/[a-zàâäçéèêëîïôöùûüÿœæ]+/gi) ?? [];
}

function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n+|\r?\n(?=(?:#{1,4}\s|\d+[.)]\s|[-*•]\s))/)
    .map((p) => p.trim())
    .filter((p) => tokenizeWords(p).length >= 3);
}

function splitSentences(text: string): string[] {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\r?\n+/g, '. ')
    .replace(/([.!?…])(?=\s+[A-ZÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸ0-9*_•-]|$)/g, '$1\n');
  return cleaned
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => tokenizeWords(s).length >= 3);
}

function countMatches(text: string, regex: RegExp): number {
  const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
  let count = 0;
  while (re.exec(text) !== null) {
    count += 1;
    if (count > 500) break;
  }
  return count;
}

function computeYuleK(tokens: string[]): number {
  const n = tokens.length;
  if (n < 10) return 0;
  const freq = new Map<string, number>();
  for (const t of tokens) {
    freq.set(t, (freq.get(t) ?? 0) + 1);
  }
  const spectrum = new Map<number, number>();
  for (const count of freq.values()) {
    spectrum.set(count, (spectrum.get(count) ?? 0) + 1);
  }
  let m2 = 0;
  for (const [f, v] of spectrum.entries()) {
    m2 += f * f * v;
  }
  return (10_000 * (m2 - n)) / (n * n);
}

function computeMtldLite(tokens: string[]): number {
  if (tokens.length < 30) return 0;
  const threshold = 0.72;
  const scan = (list: string[]): number => {
    let factors = 0;
    let seen = new Set<string>();
    let count = 0;
    for (const token of list) {
      count += 1;
      seen.add(token);
      if (count >= 10 && seen.size / count <= threshold) {
        factors += 1;
        seen = new Set<string>();
        count = 0;
      }
    }
    if (count > 0) {
      const ttr = seen.size / count;
      factors += clamp((1 - ttr) / (1 - threshold), 0, 1);
    }
    return factors > 0 ? list.length / factors : list.length;
  };
  const forward = scan(tokens);
  const backward = scan([...tokens].reverse());
  return (forward + backward) / 2;
}

function computeShannonEntropy(items: string[]): number {
  if (items.length === 0) return 0;
  const freq = new Map<string, number>();
  for (const item of items) {
    freq.set(item, (freq.get(item) ?? 0) + 1);
  }
  let entropy = 0;
  const total = items.length;
  for (const count of freq.values()) {
    const p = count / total;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

/* ---------- Analyse principale (8 signaux combinés) ---------- */

export function analyzeSubmissionText(rawText: string): DetectionReport {
  const text = (rawText ?? '').trim();
  const words = tokenizeWords(text);
  const wordCount = words.length;
  const sentences = splitSentences(text);
  const paragraphs = splitParagraphs(text);

  const sentenceLengths = sentences.map((s) => tokenizeWords(s).length).filter((n) => n > 0);
  const avgSentenceWords = mean(sentenceLengths);
  const sentenceStd = stddev(sentenceLengths);
  const burstinessCv = avgSentenceWords > 0 ? sentenceStd / avgSentenceWords : 0;

  const uniqueWords = new Set(words);
  const wordFreq = new Map<string, number>();
  for (const w of words) wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
  let hapaxCount = 0;
  for (const c of wordFreq.values()) {
    if (c === 1) hapaxCount += 1;
  }

  const guiraud = wordCount > 0 ? uniqueWords.size / Math.sqrt(wordCount) : 0;
  const hapaxRatio = wordCount > 0 ? hapaxCount / wordCount : 0;
  const yuleK = computeYuleK(words);
  const mtld = computeMtldLite(words);

  // Bigrammes & trigrammes
  const bigrams: string[] = [];
  const bigramFreq = new Map<string, number>();
  for (let i = 0; i < words.length - 1; i += 1) {
    const bg = `${words[i]} ${words[i + 1]}`;
    bigrams.push(bg);
    bigramFreq.set(bg, (bigramFreq.get(bg) ?? 0) + 1);
  }
  let repeatedBigrams = 0;
  for (const c of bigramFreq.values()) {
    if (c > 1) repeatedBigrams += c - 1;
  }
  const bigramRepeatRatio = bigrams.length > 0 ? repeatedBigrams / bigrams.length : 0;

  const matchedMarkers: HighlightedMarker[] = [];
  let hardArtifact = false;

  // --- Signal 1 : Marqueurs discursifs & clichés IA ---
  let markerPoints = 0;
  for (const rule of CRITICAL_LLM_PATTERNS) {
    const count = countMatches(text, rule.pattern);
    if (count > 0) {
      markerPoints += rule.weight * Math.min(2, count);
      if (rule.hard) hardArtifact = true;
      matchedMarkers.push({ phrase: rule.label, category: 'ia', count, weight: rule.weight });
    }
  }
  for (const rule of DISCOURSE_MARKERS_FR) {
    const count = countMatches(text, rule.pattern);
    if (count > 0) {
      const scaled = rule.weight * (1 + 0.45 * Math.min(3, count - 1));
      markerPoints += scaled;
      matchedMarkers.push({ phrase: rule.label, category: 'ia', count, weight: Math.round(scaled) });
    }
  }

  // Paires symétriques IA
  const pairChecks: Array<{ label: string; a: RegExp; b: RegExp; weight: number }> = [
    { label: 'D’une part … d’autre part', a: /\bd['’]une part\b/i, b: /\bd['’]autre part\b/i, weight: 14 },
    { label: 'Non seulement … mais aussi/également', a: /\bnon seulement\b/i, b: /\bmais (?:aussi|[ée]galement|encore)\b/i, weight: 13 },
    { label: 'Tout d’abord … ensuite … enfin', a: /\btout d['’]abord\b/i, b: /\bensuite\b[\s\S]{0,600}\benfin\b/i, weight: 12 },
  ];
  for (const pair of pairChecks) {
    if (pair.a.test(text) && pair.b.test(text)) {
      markerPoints += pair.weight;
      matchedMarkers.push({ phrase: pair.label, category: 'symetrie', count: 1, weight: pair.weight });
    }
  }

  const markerScore = clamp(
    wordCount > 0
      ? (markerPoints * (wordCount < 60 ? 1.15 : Math.sqrt(120 / Math.max(80, wordCount))))
      : 0,
  );

  // --- Signal 2 : Structure & artefacts Markdown / LaTeX ---
  const boldCount = countMatches(text, /\*\*[^*\n]{2,80}\*\*/g);
  const headingCount = countMatches(text, /(?:^|\n)\s{0,3}#{1,6}\s+\S/g);
  const bulletBoldCount = countMatches(text, /(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+\*\*[^*\n]{2,60}\*\*\s*:/g);
  const bulletCount = countMatches(text, /(?:^|\n)\s*(?:[-*•]|\d+[.)])\s+\S/g);
  const latexCount = countMatches(text, /\\(?:frac|boxed|implies|therefore|sqrt|sum|int|lim|cdot|times|begin|end|left|right)\b|\\\[|\\\]|\\\(|\\\)|\$\$/g);
  const emojiBulletCount = countMatches(text, /(?:^|\n)\s*[✅📌🔹👉💡🧮📝🎯✨⚡📊🚀]/gu);
  const hrCount = countMatches(text, /(?:^|\n)\s*(?:---|___|\*\*\*)\s*(?:\n|$)/g);

  const linesCount = Math.max(1, text.split(/\r?\n/).filter((l) => l.trim().length > 0).length);
  const markdownDensity = (boldCount + headingCount + bulletCount + hrCount) / linesCount;

  let structurePoints = 0;
  structurePoints += Math.min(34, boldCount * 8);
  structurePoints += Math.min(30, headingCount * 14);
  structurePoints += Math.min(40, bulletBoldCount * 18);
  structurePoints += Math.min(18, Math.max(0, bulletCount - 1) * 4.5);
  structurePoints += Math.min(44, latexCount * 14);
  structurePoints += Math.min(24, emojiBulletCount * 10);
  structurePoints += Math.min(16, hrCount * 10);

  if (bulletBoldCount >= 2) {
    hardArtifact = true;
    matchedMarkers.push({ phrase: 'Listes « **Titre** : … »', category: 'structure', count: bulletBoldCount, weight: 28 });
  }
  if (latexCount >= 2) {
    hardArtifact = true;
    matchedMarkers.push({ phrase: 'Balises LaTeX brutes', category: 'latex', count: latexCount, weight: 26 });
  }
  if (headingCount >= 1) {
    matchedMarkers.push({ phrase: 'Titres Markdown (##)', category: 'structure', count: headingCount, weight: 14 });
  }
  if (boldCount >= 2 && bulletBoldCount < 2) {
    matchedMarkers.push({ phrase: 'Emphases Markdown (**gras**)', category: 'structure', count: boldCount, weight: 12 });
  }
  if (emojiBulletCount >= 2) {
    matchedMarkers.push({ phrase: 'Puces avec emojis', category: 'structure', count: emojiBulletCount, weight: 14 });
  }

  const structureScore = clamp(structurePoints);

  // --- Signal 3 : Burstiness (variance de longueur des phrases) ---
  let burstinessScore = 35;
  let burstinessDetail = 'Échantillon court';
  if (sentenceLengths.length >= 4) {
    const adjacentDiffs: number[] = [];
    for (let i = 1; i < sentenceLengths.length; i += 1) {
      adjacentDiffs.push(Math.abs(sentenceLengths[i] - sentenceLengths[i - 1]));
    }
    const avgDelta = mean(adjacentDiffs);
    // Humain : CV typique 0.45–0.85 ; IA : CV typique 0.14–0.34
    const cvScore = clamp(((0.56 - burstinessCv) / 0.34) * 100);
    const deltaScore = avgSentenceWords > 0 ? clamp(((0.46 - avgDelta / avgSentenceWords) / 0.32) * 100) : 50;
    // Pénalise aussi les phrases moyennes typiques des LLM (14 à 26 mots)
    const lengthBandBonus = avgSentenceWords >= 14 && avgSentenceWords <= 27 ? 12 : avgSentenceWords >= 10 && avgSentenceWords <= 32 ? 4 : -10;
    burstinessScore = clamp(cvScore * 0.6 + deltaScore * 0.4 + lengthBandBonus);
    burstinessDetail = `CV ${burstinessCv.toFixed(2)} · moy. ${avgSentenceWords.toFixed(1)} mots/phrase`;
  }

  // --- Signal 4 : Richesse & entropie lexicale ---
  let lexicalScore = 35;
  let lexicalDetail = 'Échantillon court';
  if (wordCount >= 35) {
    const unigramEntropy = computeShannonEntropy(words);
    const maxEntropy = Math.log2(Math.max(2, uniqueWords.size));
    const normEntropy = maxEntropy > 0 ? unigramEntropy / maxEntropy : 0;
    // Les LLM ont souvent un Guiraud élevé & stable (6.8–10.5) et une entropie normalisée lisse (> 0.90)
    const guiraudScore = guiraud >= 6.8 ? clamp(((guiraud - 6.0) / 3.4) * 85) : clamp((guiraud / 6.0) * 30);
    const entropyScore = clamp(((normEntropy - 0.84) / 0.11) * 100);
    const mtldScore = mtld > 0 ? clamp(((mtld - 58) / 55) * 90) : 40;
    const yuleHumanRelief = yuleK > 130 ? -18 : yuleK > 95 ? -8 : 0;
    lexicalScore = clamp(guiraudScore * 0.35 + entropyScore * 0.35 + mtldScore * 0.3 + yuleHumanRelief);
    lexicalDetail = `Guiraud ${guiraud.toFixed(1)} · MTLD ${mtld > 0 ? Math.round(mtld) : '—'}`;
  }

  // --- Signal 5 : Symétrie des paragraphes & débuts de phrases ---
  let symmetryScore = 25;
  let symmetryDetail = 'Peu de paragraphes';
  const sentenceStarts = sentences
    .map((s) => tokenizeWords(s)[0] ?? '')
    .filter(Boolean);
  const startFreq = new Map<string, number>();
  for (const st of sentenceStarts) startFreq.set(st, (startFreq.get(st) ?? 0) + 1);
  const repeatedConnectors = ['ainsi', 'cependant', 'toutefois', 'par', 'en', 'de', 'cette', 'ce', 'il', 'elle', 'on']
    .reduce((acc, w) => acc + ((startFreq.get(w) ?? 0) >= 2 ? 1 : 0), 0);

  if (paragraphs.length >= 3) {
    const pLens = paragraphs.map((p) => tokenizeWords(p).length);
    const pCv = mean(pLens) > 0 ? stddev(pLens) / mean(pLens) : 0;
    const paraSym = clamp(((0.48 - pCv) / 0.36) * 95);
    const startSym = clamp(repeatedConnectors * 18);
    symmetryScore = clamp(paraSym * 0.72 + startSym * 0.28);
    symmetryDetail = `${paragraphs.length} paragraphes · CV ${pCv.toFixed(2)}`;
  } else if (sentenceStarts.length >= 5) {
    const uniqueStartRatio = startFreq.size / sentenceStarts.length;
    symmetryScore = clamp(((0.85 - uniqueStartRatio) / 0.35) * 60 + repeatedConnectors * 14);
    symmetryDetail = `${sentenceStarts.length} phrases analysées`;
  }

  // --- Signal 6 : Empreintes typographiques & Unicode ---
  let typoPoints = 0;
  const zeroWidth = countMatches(text, /[\u200B-\u200D\uFEFF\u2060]/g);
  const emDash = countMatches(text, /—/g);
  const curlyQuotes = countMatches(text, /[«»“”‘’]/g);
  const straightQuotes = countMatches(text, /["']/g);
  const narrowNbsp = countMatches(text, /\u202F/g);
  const colonSpace = countMatches(text, /\s+:/g);
  const multiExclOrMissing = countMatches(text, /[!?]{2,}|\.{4,}/g);

  if (zeroWidth > 0) {
    typoPoints += 36;
    hardArtifact = true;
    matchedMarkers.push({ phrase: 'Caractères invisibles Unicode', category: 'unicode', count: zeroWidth, weight: 36 });
  }
  if (emDash >= 2) {
    typoPoints += Math.min(28, emDash * 10);
    matchedMarkers.push({ phrase: 'Tirets cadratins (—)', category: 'unicode', count: emDash, weight: 14 });
  }
  if (curlyQuotes >= 2 && straightQuotes >= 2) {
    typoPoints += 12;
  }
  if (narrowNbsp >= 2) {
    typoPoints += 14;
  }
  if (wordCount >= 80 && colonSpace >= 2 && multiExclOrMissing === 0) {
    typoPoints += 10;
  }
  if (multiExclOrMissing >= 1) {
    typoPoints -= 16;
  }
  const typographyScore = clamp(typoPoints + 12);

  // --- Signal 7 : Répétition N-grammes ---
  let ngramScore = 30;
  let ngramDetail = 'Échantillon court';
  if (bigrams.length >= 25) {
    const bigramEntropy = computeShannonEntropy(bigrams);
    const maxBgEntropy = Math.log2(Math.max(2, bigramFreq.size));
    const bgNorm = maxBgEntropy > 0 ? bigramEntropy / maxBgEntropy : 0;
    // Texte IA : peu de répétitions maladroites de bigrammes, mais forte régularité globale
    ngramScore = clamp(((0.16 - bigramRepeatRatio) / 0.14) * 55 + ((bgNorm - 0.91) / 0.08) * 45);
    ngramDetail = `Bigrammes répétés ${Math.round(bigramRepeatRatio * 100)}%`;
  }

  // --- Signal 8 : Profil mots-outils & spontanéité humaine ---
  let fnCount = 0;
  for (const w of words) {
    if (FRENCH_FUNCTION_WORDS.has(w)) fnCount += 1;
  }
  const fnRatio = wordCount > 0 ? fnCount / wordCount : 0;
  const informalHits = countMatches(text, STUDENT_INFORMAL_RE);
  const commaCount = countMatches(text, /,/g);
  const commaRate = wordCount > 0 ? (commaCount / wordCount) * 100 : 0;

  let functionWordsScore = 35;
  if (wordCount >= 40) {
    const fnSmooth = fnRatio >= 0.34 && fnRatio <= 0.49 ? 62 : fnRatio >= 0.28 && fnRatio <= 0.54 ? 44 : 22;
    const commaPolished = commaRate >= 4.5 && commaRate <= 9.5 ? 20 : 0;
    const informalPenalty = informalHits * 20;
    functionWordsScore = clamp(fnSmooth + commaPolished - informalPenalty);
  }

  // --- Pondération dynamique selon la longueur ---
  const isShort = wordCount < 50;
  const signals: SignalScore[] = [
    {
      key: 'markers',
      label: 'Marqueurs discursifs IA',
      score: Math.round(markerScore),
      weight: isShort ? 0.38 : 0.30,
      detail: matchedMarkers.filter((m) => m.category === 'ia' || m.category === 'symetrie').length > 0
        ? `${matchedMarkers.filter((m) => m.category === 'ia' || m.category === 'symetrie').length} signature(s)`
        : 'Aucune signature forte',
    },
    {
      key: 'structure',
      label: 'Structure & Markdown / LaTeX',
      score: Math.round(structureScore),
      weight: isShort ? 0.36 : 0.22,
      detail: `Densité ${Math.round(markdownDensity * 100)}%`,
    },
    {
      key: 'burstiness',
      label: 'Régularité des phrases',
      score: Math.round(burstinessScore),
      weight: isShort ? 0.08 : 0.16,
      detail: burstinessDetail,
    },
    {
      key: 'lexical',
      label: 'Entropie lexicale',
      score: Math.round(lexicalScore),
      weight: isShort ? 0.05 : 0.10,
      detail: lexicalDetail,
    },
    {
      key: 'symmetry',
      label: 'Symétrie structurelle',
      score: Math.round(symmetryScore),
      weight: isShort ? 0.03 : 0.07,
      detail: symmetryDetail,
    },
    {
      key: 'typography',
      label: 'Empreintes typographiques',
      score: Math.round(typographyScore),
      weight: 0.06,
      detail: zeroWidth > 0 ? 'Unicode invisible détecté' : emDash >= 2 ? `${emDash} tirets cadratins` : 'Standard',
    },
    {
      key: 'ngrams',
      label: 'Prévisibilité N-gramme',
      score: Math.round(ngramScore),
      weight: isShort ? 0.02 : 0.05,
      detail: ngramDetail,
    },
    {
      key: 'functionWords',
      label: 'Profil grammatical',
      score: Math.round(functionWordsScore),
      weight: isShort ? 0.02 : 0.04,
      detail: `Mots-outils ${Math.round(fnRatio * 100)}% · ${informalHits} marque(s) personnelle(s)`,
    },
  ];

  // --- Texte trop court sans artefact manifeste ---
  if (wordCount < 15 && !hardArtifact && structureScore < 35) {
    return {
      score: 0,
      verdict: 'insufficient',
      verdictLabel: 'Trop court',
      confidence: 'low',
      confidenceLabel: 'Faible',
      signals,
      matchedMarkers,
      reasons: ['Texte insuffisant pour établir une analyse fiable.'],
      stats: {
        words: wordCount,
        sentences: sentences.length,
        paragraphs: paragraphs.length,
        avgSentenceWords: Number(avgSentenceWords.toFixed(1)),
        burstinessCv: Number(burstinessCv.toFixed(2)),
        lexicalRichness: Number(guiraud.toFixed(2)),
        hapaxRatio: Number(hapaxRatio.toFixed(2)),
        yuleK: Math.round(yuleK),
        bigramRepeatRatio: Number(bigramRepeatRatio.toFixed(2)),
        markdownDensity: Number(markdownDensity.toFixed(2)),
      },
      hardArtifact,
    };
  }

  // Fusion pondérée + amplification non-linéaire quand plusieurs signaux convergent
  const totalWeight = signals.reduce((sum, s) => sum + s.weight, 0);
  let weighted = signals.reduce((sum, s) => sum + s.score * s.weight, 0) / Math.max(0.01, totalWeight);

  const highSignalsCount = signals.filter((s) => s.score >= 60).length;
  if (highSignalsCount >= 4) weighted += 14;
  else if (highSignalsCount >= 3) weighted += 8;

  if (hardArtifact) {
    weighted = Math.max(weighted + 14, 72);
  }
  // Forte synergie : marqueurs IA + structure Markdown/LaTeX
  if (markerScore >= 50 && structureScore >= 45) {
    weighted += 12;
  }
  // Amortisseur humain si présence de formulations personnelles et faible score d'artefacts
  if (informalHits >= 2 && !hardArtifact && structureScore < 20) {
    weighted -= 14;
  }
  if (isShort && !hardArtifact) {
    weighted = Math.min(weighted, 64);
  }

  const finalScore = Math.round(clamp(weighted));

  let verdict: DetectionVerdict = 'human';
  let verdictLabel = 'Humain probable';
  if (finalScore >= 70) {
    verdict = 'ai';
    verdictLabel = 'IA probable';
  } else if (finalScore >= 42) {
    verdict = 'suspect';
    verdictLabel = 'À vérifier';
  }

  let confidence: DetectionConfidence = 'low';
  let confidenceLabel = 'Faible';
  if (hardArtifact || wordCount >= 120) {
    confidence = 'high';
    confidenceLabel = 'Élevée';
  } else if (wordCount >= 50) {
    confidence = 'moderate';
    confidenceLabel = 'Modérée';
  }

  const reasons: string[] = [];
  if (hardArtifact) {
    reasons.push('Artefact direct de génération ou copier-coller détecté.');
  }
  if (markerScore >= 45) {
    reasons.push('Tournures discursives typiques des modèles de langage.');
  }
  if (structureScore >= 45) {
    reasons.push('Mise en forme Markdown, listes structurées ou LaTeX brut.');
  }
  if (sentenceLengths.length >= 4 && burstinessScore >= 60) {
    reasons.push('Longueur de phrases anormalement homogène.');
  }
  if (paragraphs.length >= 3 && symmetryScore >= 58) {
    reasons.push('Paragraphes très symétriques ou transitions répétées.');
  }
  if (zeroWidth > 0) {
    reasons.push('Présence de caractères invisibles issus d’un copier-coller web.');
  }
  if (reasons.length === 0) {
    reasons.push(
      verdict === 'human'
        ? 'Rythme et vocabulaire compatibles avec une rédaction personnelle.'
        : 'Quelques indices stylistiques méritent une lecture attentive.',
    );
  }

  return {
    score: finalScore,
    verdict,
    verdictLabel,
    confidence,
    confidenceLabel,
    signals,
    matchedMarkers: matchedMarkers.sort((a, b) => b.weight - a.weight).slice(0, 12),
    reasons,
    stats: {
      words: wordCount,
      sentences: sentences.length,
      paragraphs: paragraphs.length,
      avgSentenceWords: Number(avgSentenceWords.toFixed(1)),
      burstinessCv: Number(burstinessCv.toFixed(2)),
      lexicalRichness: Number(guiraud.toFixed(2)),
      hapaxRatio: Number(hapaxRatio.toFixed(2)),
      yuleK: Math.round(yuleK),
      bigramRepeatRatio: Number(bigramRepeatRatio.toFixed(2)),
      markdownDensity: Number(markdownDensity.toFixed(2)),
    },
    hardArtifact,
  };
}

/* ---------- Détection de similitudes inter-élèves (même exercice) ---------- */

function buildShingles(text: string, k = 3): Set<string> {
  const words = tokenizeWords(text).filter((w) => w.length > 2 && !COHORT_STOPWORDS.has(w));
  const shingles = new Set<string>();
  if (words.length < k) {
    for (const w of words) shingles.add(w);
    return shingles;
  }
  for (let i = 0; i <= words.length - k; i += 1) {
    shingles.add(words.slice(i, i + k).join(' '));
  }
  return shingles;
}

export function computeCohortMatches(
  target: { id: string; text: string },
  peers: Array<{ id: string; studentId: string; text: string }>,
  minSimilarity = 35,
): CohortMatch[] {
  const targetTokens = tokenizeWords(target.text);
  if (targetTokens.length < 18) return [];

  const targetShingles = buildShingles(target.text, 3);
  const targetWords = new Set(targetTokens.filter((w) => w.length > 3 && !COHORT_STOPWORDS.has(w)));
  if (targetShingles.size === 0) return [];

  const matches: CohortMatch[] = [];

  for (const peer of peers) {
    if (peer.id === target.id) continue;
    const peerTokens = tokenizeWords(peer.text);
    if (peerTokens.length < 18) continue;

    const peerShingles = buildShingles(peer.text, 3);
    const peerWords = new Set(peerTokens.filter((w) => w.length > 3 && !COHORT_STOPWORDS.has(w)));

    const sharedShingles: string[] = [];
    for (const sh of targetShingles) {
      if (peerShingles.has(sh)) sharedShingles.push(sh);
    }

    let sharedWordCount = 0;
    for (const w of targetWords) {
      if (peerWords.has(w)) sharedWordCount += 1;
    }

    const shingleUnion = targetShingles.size + peerShingles.size - sharedShingles.length;
    const wordUnion = targetWords.size + peerWords.size - sharedWordCount;

    const shingleJaccard = shingleUnion > 0 ? sharedShingles.length / shingleUnion : 0;
    const wordJaccard = wordUnion > 0 ? sharedWordCount / wordUnion : 0;
    const similarity = Math.round(clamp((shingleJaccard * 0.72 + wordJaccard * 0.28) * 100));

    if (similarity >= minSimilarity) {
      matches.push({
        submissionId: peer.id,
        studentId: peer.studentId,
        similarity,
        sharedPhrases: sharedShingles.slice(0, 4),
      });
    }
  }

  return matches.sort((a, b) => b.similarity - a.similarity);
}

export function verdictTone(verdict: DetectionVerdict): 'green' | 'amber' | 'red' | 'gray' {
  if (verdict === 'ai') return 'red';
  if (verdict === 'suspect') return 'amber';
  if (verdict === 'human') return 'green';
  return 'gray';
}
