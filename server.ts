import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadDotEnv(filePath: string): void {
  try {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    /* ignore unreadable .env */
  }
}

loadDotEnv(path.join(__dirname, '.env'));

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_OPENROUTER_MODEL = 'z-ai/glm-5.3-flash';
const ADMIN_MODEL_MEDIUM = 'openai/gpt-oss-120b';
const ADMIN_MODEL_MAX = 'z-ai/glm-5.3-flash';

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_TEXT_MIMES = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/x-tex',
  'text/x-tex',
]);

const MAX_BASE64_LENGTH = 10 * 1024 * 1024;
const MAX_TEXT_LENGTH = 40_000;
const REQUEST_TIMEOUT_MS = 90_000;

interface OpenRouterConfig {
  apiKey: string;
  model: string;
}

class OpenRouterApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'OpenRouterApiError';
    this.status = status;
  }
}

function getOpenRouterConfig(modelOverride?: string): OpenRouterConfig | null {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) return null;
  const model = modelOverride?.trim() || process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
  return { apiKey, model };
}

function extractOpenRouterError(err: unknown): { status: number; message: string } {
  if (err instanceof OpenRouterApiError) {
    if (err.status === 401 || err.status === 403) {
      return {
        status: err.status,
        message: 'Le service IA est temporairement indisponible. Vérifiez la configuration serveur.',
      };
    }
    if (err.status === 429) {
      return {
        status: 429,
        message: 'Limite du service IA atteinte temporairement. Réessayez dans quelques instants.',
      };
    }
    if (err.status === 402) {
      return {
        status: 402,
        message: 'Crédit IA insuffisant pour traiter cette demande.',
      };
    }
    return {
      status: err.status >= 400 && err.status < 600 ? err.status : 502,
      message: 'Le service IA n’a pas pu traiter la demande. Réessayez.',
    };
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (/AbortError|timeout/i.test(raw)) {
    return {
      status: 504,
      message: 'Délai dépassé lors de la réponse de l’assistant IA. Réessayez.',
    };
  }
  return {
    status: 502,
    message: 'Le service IA n’a pas pu traiter la demande. Réessayez.',
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

function sanitizeBase64(raw: string): string {
  const cleaned = raw.trim().replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
  return cleaned;
}

type UploadedDocInput = {
  name?: unknown;
  mimeType?: unknown;
  dataBase64?: unknown;
  textContent?: unknown;
};

type BaremeInputItem = {
  label?: unknown;
  maxPoints?: unknown;
};

const QUIZ_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    title: { type: 'string', description: 'Titre clair du quiz en français.' },
    description: { type: 'string', description: 'Consigne courte ou synthèse des notions couvertes.' },
    subject: { type: 'string', description: 'Matière détectée (ex. Mathématiques, Physique-Chimie, SVT).' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          prompt: {
            type: 'string',
            description: 'Énoncé précis en français. Utilise LaTeX ($...$ ou $$...$$) dès qu’une formule, fraction, racine, puissance, intégrale, limite, vecteur ou équation apparaît.',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exactement 4 propositions distinctes (avec LaTeX si nécessaire).',
          },
          correct_index: {
            type: 'integer',
            description: 'Index 0, 1, 2 ou 3 de la seule bonne réponse.',
          },
          explanation: {
            type: 'string',
            description: 'Explication pédagogique concise de la correction en français (avec LaTeX si nécessaire).',
          },
          points: {
            type: 'number',
            description: 'Points attribués à la question (ex. 2).',
          },
        },
        required: ['prompt', 'options', 'correct_index', 'explanation', 'points'],
      },
    },
  },
  required: ['title', 'description', 'subject', 'questions'],
} as const;

const ANALYSIS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ai_detection: {
      type: 'object',
      additionalProperties: false,
      properties: {
        score: {
          type: 'integer',
          description: 'Probabilité estimée (0 à 100) que le travail ait été généré ou recopié depuis une IA.',
        },
        verdict: {
          type: 'string',
          enum: ['human', 'suspect', 'ai'],
          description: 'Verdict synthétique de détection IA.',
        },
        confidence: {
          type: 'string',
          enum: ['low', 'moderate', 'high'],
          description: 'Niveau de confiance de l’évaluation selon la quantité de contenu analysable.',
        },
        reasons: {
          type: 'array',
          items: { type: 'string' },
          description: '3 à 5 observations concrètes et nuancées en français.',
        },
        forensic_signals: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              label: { type: 'string' },
              indicator: { type: 'string', enum: ['human', 'mixed', 'ai'] },
              detail: { type: 'string' },
            },
            required: ['label', 'indicator', 'detail'],
          },
        },
        handwriting_note: {
          type: 'string',
          description: 'Observation sur le support si une photo/scan a été jointe (sinon chaîne vide).',
        },
      },
      required: ['score', 'verdict', 'confidence', 'reasons', 'forensic_signals', 'handwriting_note'],
    },
    grading: {
      type: 'object',
      additionalProperties: false,
      properties: {
        suggested_grade: {
          type: 'number',
          description: 'Note suggérée sur total_points, cohérente avec le barème.',
        },
        total_points: {
          type: 'number',
          description: 'Barème maximal total de l’exercice.',
        },
        criteria_scores: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              label: { type: 'string' },
              score: { type: 'number' },
              max_points: { type: 'number' },
              comment: { type: 'string' },
            },
            required: ['label', 'score', 'max_points', 'comment'],
          },
        },
        feedback: {
          type: 'string',
          description: 'Retour pédagogique clair pour l’élève en français (avec LaTeX $...$ ou $$...$$ si des formules apparaissent).',
        },
        strengths: {
          type: 'array',
          items: { type: 'string' },
        },
        improvements: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: ['suggested_grade', 'total_points', 'criteria_scores', 'feedback', 'strengths', 'improvements'],
    },
  },
  required: ['ai_detection', 'grading'],
} as const;

type OpenRouterContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'file'; file: { filename: string; file_data: string } };

interface OpenRouterCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  error?: {
    message?: string;
    code?: number | string;
  };
}

function extractMessageText(data: OpenRouterCompletionResponse): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('\n');
  }
  return '';
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isRetryableStatus =
        err instanceof OpenRouterApiError && [500, 502, 503, 504].includes(err.status);
      const msg = err instanceof Error ? err.message : String(err);
      const retryableMsg = /503|502|504|500|AbortError|timeout|overloaded|network/i.test(msg);
      if ((!isRetryableStatus && !retryableMsg) || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function sendOpenRouterRequest(params: {
  config: OpenRouterConfig;
  systemPrompt: string;
  contentParts: OpenRouterContentPart[];
  responseFormat: Record<string, unknown>;
}): Promise<string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.config.apiKey}`,
    'Content-Type': 'application/json',
    'X-Title': 'CSSE-SADA TAMIMOU WANE',
  };
  const referer = process.env.APP_URL?.trim();
  if (referer && /^https?:\/\//i.test(referer)) {
    headers['HTTP-Referer'] = referer;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(OPENROUTER_API_URL, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: params.config.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.contentParts },
        ],
        response_format: params.responseFormat,
      }),
    });

    const rawBody = await response.text();
    let parsedBody: OpenRouterCompletionResponse | null = null;
    try {
      parsedBody = JSON.parse(rawBody) as OpenRouterCompletionResponse;
    } catch {
      parsedBody = null;
    }

    if (!response.ok) {
      const apiMsg = parsedBody?.error?.message || `Erreur OpenRouter (${response.status})`;
      throw new OpenRouterApiError(response.status, apiMsg);
    }

    if (parsedBody?.error?.message) {
      throw new OpenRouterApiError(502, parsedBody.error.message);
    }

    return parsedBody ? extractMessageText(parsedBody) : '';
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenRouterJson(params: {
  config: OpenRouterConfig;
  systemPrompt: string;
  contentParts: OpenRouterContentPart[];
  schemaName: string;
  schema: Record<string, unknown>;
}): Promise<string> {
  return runWithRetry(async () => {
    try {
      return await sendOpenRouterRequest({
        config: params.config,
        systemPrompt: params.systemPrompt,
        contentParts: params.contentParts,
        responseFormat: {
          type: 'json_schema',
          json_schema: {
            name: params.schemaName,
            strict: true,
            schema: params.schema,
          },
        },
      });
    } catch (err) {
      const shouldFallback =
        err instanceof OpenRouterApiError
        && (err.status === 400 || err.status === 422)
        && /response_format|json_schema|structured|schema|unsupported|not supported/i.test(err.message);
      if (!shouldFallback) throw err;

      return sendOpenRouterRequest({
        config: params.config,
        systemPrompt: `${params.systemPrompt}\n\nRéponds STRICTEMENT avec un objet JSON valide conforme à ce schéma (sans markdown ni texte autour) :\n${JSON.stringify(params.schema)}`,
        contentParts: params.contentParts,
        responseFormat: { type: 'json_object' },
      });
    }
  });
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

app.post('/api/ai/generate-quiz', async (req: Request, res: Response) => {
  const config = getOpenRouterConfig();
  if (!config) {
    res.status(503).json({
      error: 'La clé OPENROUTER_API_KEY n’est pas configurée sur le serveur (Settings > Secrets).',
    });
    return;
  }

  const body = req.body as {
    documents?: unknown;
    instructions?: unknown;
    questionCount?: unknown;
    difficulty?: unknown;
    subject?: unknown;
    className?: unknown;
  };

  const docs = Array.isArray(body?.documents) ? (body.documents as UploadedDocInput[]) : [];
  if (docs.length === 0 || docs.length > 2) {
    res.status(400).json({ error: 'Veuillez fournir 1 ou 2 documents (PDF, image ou texte).' });
    return;
  }

  const requestedCount = Number(body?.questionCount ?? 6);
  const questionCount = Number.isFinite(requestedCount) ? Math.min(20, Math.max(3, Math.round(requestedCount))) : 6;
  const rawDifficulty = typeof body?.difficulty === 'string' ? body.difficulty : 'moyen';
  const difficulty = rawDifficulty === 'facile' || rawDifficulty === 'difficile' ? rawDifficulty : 'moyen';
  const subjectHint = typeof body?.subject === 'string' ? body.subject.trim().slice(0, 80) : '';
  const className = typeof body?.className === 'string' ? body.className.trim().slice(0, 80) : '';
  const extraInstructions = typeof body?.instructions === 'string' ? body.instructions.trim().slice(0, 1500) : '';

  const contentParts: OpenRouterContentPart[] = [];
  const docNames: string[] = [];

  for (const docItem of docs) {
    const name = typeof docItem?.name === 'string' ? docItem.name.trim().slice(0, 120) : 'document';
    const mimeType = typeof docItem?.mimeType === 'string' ? docItem.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof docItem?.dataBase64 === 'string' ? sanitizeBase64(docItem.dataBase64) : '';
    const textContent = typeof docItem?.textContent === 'string' ? docItem.textContent.trim() : '';

    docNames.push(name);

    if (textContent && (ALLOWED_TEXT_MIMES.has(mimeType) || !dataBase64)) {
      contentParts.push({
        type: 'text',
        text: `--- Document source : ${name} ---\n${textContent.slice(0, MAX_TEXT_LENGTH)}`,
      });
      continue;
    }

    if (!dataBase64 || dataBase64.length > MAX_BASE64_LENGTH) {
      res.status(400).json({ error: `Le document « ${name} » est vide ou trop volumineux.` });
      return;
    }

    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      res.status(400).json({
        error: `Format non pris en charge pour « ${name} ». Utilisez PDF, PNG, JPEG, WEBP, TXT, MD ou TEX.`,
      });
      return;
    }

    if (mimeType === 'application/pdf') {
      contentParts.push({
        type: 'file',
        file: {
          filename: name.endsWith('.pdf') ? name : `${name}.pdf`,
          file_data: `data:application/pdf;base64,${dataBase64}`,
        },
      });
    } else {
      contentParts.push({
        type: 'image_url',
        image_url: { url: `data:${mimeType};base64,${dataBase64}` },
      });
    }
  }

  contentParts.push({
    type: 'text',
    text: [
      `À partir des documents fournis (${docNames.join(', ')}), génère un quiz pédagogique en français de exactement ${questionCount} questions à choix multiples (QCM).`,
      `Niveau de difficulté : ${difficulty}.`,
      className ? `Classe visée : ${className}.` : '',
      subjectHint ? `Matière : ${subjectHint}.` : '',
      extraInstructions ? `Consignes du professeur : ${extraInstructions}` : '',
      'Règles impératives :',
      '- Chaque question doit comporter exactement 4 options distinctes et crédibles, une seule bonne réponse (correct_index de 0 à 3).',
      '- Utilise obligatoirement la notation LaTeX ($...$ pour les formules en ligne et $$...$$ pour les formules mises en évidence) pour toutes les expressions mathématiques, physiques ou chimiques (fractions, racines, puissances, limites, intégrales, vecteurs, équations, réactions).',
      '- Échappe correctement les barres obliques inverses dans le JSON.',
      '- Fournis une explication rigoureuse et pédagogique pour chaque question afin de corriger les erreurs des élèves après soumission.',
      '- Base-toi fidèlement sur les documents fournis sans inventer de faits contradictoires.',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  try {
    const rawText = await callOpenRouterJson({
      config,
      systemPrompt:
        'Tu es un professeur agrégé de lycée scientifique au Sénégal (CSSE-SADA TAMIMOU WANE). Tu transformes des supports de cours en QCM rigoureux en français, avec une syntaxe LaTeX propre ($...$ et $$...$$) parfaitement compatible avec KaTeX. Tu réponds uniquement en JSON valide.',
      contentParts,
      schemaName: 'quiz_generation',
      schema: QUIZ_SCHEMA as unknown as Record<string, unknown>,
    });

    if (!rawText.trim()) {
      res.status(502).json({ error: 'Réponse vide reçue du modèle IA. Réessayez.' });
      return;
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as {
      title?: string;
      description?: string;
      subject?: string;
      questions?: Array<{
        prompt?: string;
        options?: string[];
        correct_index?: number;
        explanation?: string;
        points?: number;
      }>;
    };

    const cleanQuestions = (Array.isArray(parsed.questions) ? parsed.questions : [])
      .slice(0, 20)
      .map((q, idx) => {
        const opts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '').trim()).filter(Boolean) : [];
        while (opts.length < 4) opts.push(`Option ${opts.length + 1}`);
        const rawIdx = Number(q.correct_index);
        const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
        const pts = Number(q.points);
        return {
          id: `q-${idx + 1}`,
          prompt: String(q.prompt ?? '').trim(),
          options: opts.slice(0, 4),
          correct_index: correctIndex,
          explanation: String(q.explanation ?? '').trim(),
          points: Number.isFinite(pts) && pts > 0 && pts <= 20 ? pts : 2,
        };
      })
      .filter((q) => q.prompt.length > 0);

    if (cleanQuestions.length === 0) {
      res.status(502).json({ error: 'Aucune question exploitable n’a été générée. Essayez un document plus lisible.' });
      return;
    }

    res.json({
      title: String(parsed.title ?? 'Quiz généré').trim().slice(0, 200),
      description: String(parsed.description ?? '').trim().slice(0, 1000),
      subject: String(parsed.subject ?? subjectHint).trim().slice(0, 80),
      questions: cleanQuestions,
      source_names: docNames,
    });
  } catch (err) {
    const mapped = extractOpenRouterError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/ai/analyze-submission', async (req: Request, res: Response) => {
  const config = getOpenRouterConfig();
  if (!config) {
    res.status(503).json({
      error: 'La clé OPENROUTER_API_KEY n’est pas configurée sur le serveur (Settings > Secrets).',
    });
    return;
  }

  const body = req.body as {
    exerciseTitle?: unknown;
    exerciseInstruction?: unknown;
    bareme?: unknown;
    totalPoints?: unknown;
    studentText?: unknown;
    attachment?: { mimeType?: unknown; dataBase64?: unknown; name?: unknown } | null;
    heuristicSummary?: {
      score?: unknown;
      verdict?: unknown;
      reasons?: unknown;
      cohortMaxSimilarity?: unknown;
    } | null;
  };

  const exerciseTitle = typeof body?.exerciseTitle === 'string' ? body.exerciseTitle.trim().slice(0, 200) : 'Exercice';
  const exerciseInstruction = typeof body?.exerciseInstruction === 'string' ? body.exerciseInstruction.trim().slice(0, 5000) : '';
  const studentText = typeof body?.studentText === 'string' ? body.studentText.trim().slice(0, 12000) : '';

  const rawBareme = Array.isArray(body?.bareme) ? (body.bareme as BaremeInputItem[]) : [];
  const bareme = rawBareme
    .map((item) => ({
      label: typeof item?.label === 'string' ? item.label.trim().slice(0, 160) : '',
      maxPoints: Number(item?.maxPoints ?? 0),
    }))
    .filter((item) => item.label && Number.isFinite(item.maxPoints) && item.maxPoints > 0 && item.maxPoints <= 100);

  const baremeSum = bareme.reduce((acc, item) => acc + item.maxPoints, 0);
  const rawTotal = Number(body?.totalPoints ?? (baremeSum > 0 ? baremeSum : 20));
  const totalPoints = Number.isFinite(rawTotal) && rawTotal > 0 && rawTotal <= 100 ? rawTotal : 20;

  const contentParts: OpenRouterContentPart[] = [];

  let hasAttachment = false;
  if (body?.attachment && typeof body.attachment === 'object') {
    const mimeType = typeof body.attachment.mimeType === 'string' ? body.attachment.mimeType.trim().toLowerCase() : '';
    const dataBase64 = typeof body.attachment.dataBase64 === 'string' ? sanitizeBase64(body.attachment.dataBase64) : '';
    const fileName = typeof body.attachment.name === 'string' ? body.attachment.name.trim().slice(0, 120) : 'copie';
    if (dataBase64 && dataBase64.length <= MAX_BASE64_LENGTH && ALLOWED_DOC_MIMES.has(mimeType)) {
      hasAttachment = true;
      if (mimeType === 'application/pdf') {
        contentParts.push({
          type: 'file',
          file: {
            filename: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
            file_data: `data:application/pdf;base64,${dataBase64}`,
          },
        });
      } else {
        contentParts.push({
          type: 'image_url',
          image_url: { url: `data:${mimeType};base64,${dataBase64}` },
        });
      }
    }
  }

  if (!studentText && !hasAttachment) {
    res.status(400).json({ error: 'Aucun contenu exploitable (texte ou image/PDF) à analyser.' });
    return;
  }

  const effectiveBareme =
    bareme.length > 0
      ? bareme
      : [
          { label: 'Compréhension & méthode', maxPoints: Math.round(totalPoints * 0.35 * 10) / 10 },
          { label: 'Exactitude des calculs & résultats', maxPoints: Math.round(totalPoints * 0.45 * 10) / 10 },
          { label: 'Rédaction & clarté', maxPoints: Math.round((totalPoints - Math.round(totalPoints * 0.35 * 10) / 10 - Math.round(totalPoints * 0.45 * 10) / 10) * 10) / 10 },
        ];

  const heuristicLines: string[] = [];
  if (body?.heuristicSummary && typeof body.heuristicSummary === 'object') {
    const hScore = Number(body.heuristicSummary.score);
    const hVerdict = typeof body.heuristicSummary.verdict === 'string' ? body.heuristicSummary.verdict : '';
    const hReasons = Array.isArray(body.heuristicSummary.reasons)
      ? body.heuristicSummary.reasons.map((r) => String(r)).slice(0, 5)
      : [];
    const sim = Number(body.heuristicSummary.cohortMaxSimilarity);
    if (Number.isFinite(hScore)) heuristicLines.push(`Score stylométrique local : ${hScore}% (${hVerdict})`);
    if (Number.isFinite(sim) && sim > 0) heuristicLines.push(`Similitude maximale avec d’autres rendus : ${sim}%`);
    if (hReasons.length > 0) heuristicLines.push(`Indices locaux : ${hReasons.join(' ; ')}`);
  }

  contentParts.push({
    type: 'text',
    text: [
      'Analyse ce rendu d’élève selon DEUX axes indépendants :',
      '',
      '1) DÉTECTION DE CONTENU GÉNÉRÉ PAR IA (approche forensique multi-critères) :',
      '- Régularité syntaxique et « burstiness » (phrases de longueur anormalement homogène vs rythme humain irrégulier).',
      '- Perplexité lexicale & marqueurs discursifs typiques des LLM français (« il convient de noter », « en somme », « étape par étape », listes **gras** :, clôtures polies).',
      '- Cohérence pédagogique : sauts de raisonnement sans brouillon, résolution « trop parfaite » dépassant un niveau lycéen normal, absences d’hésitations ou de notations personnelles.',
      '- Si une image/photo est jointe : distingue une copie manuscrite authentique (ratures, irrégularité du geste, mise en page cahier) d’une capture d’écran d’assistant IA, d’un texte imprimé/généré, ou d’un texte manifestement recopié mot-à-mot d’un chatbot.',
      '- Ne pénalise pas injustement un bon élève : justifie avec nuance et précision.',
      '',
      '2) CORRECTION & NOTE PROPOSÉE SELON LE BARÈME :',
      `Exercice : ${exerciseTitle}`,
      exerciseInstruction ? `Énoncé / consigne : ${exerciseInstruction}` : '',
      `Barème (total = ${totalPoints} pts) :`,
      ...effectiveBareme.map((c) => `- ${c.label} : ${c.maxPoints} pts`),
      '',
      studentText ? `Réponse texte de l’élève :\n${studentText}` : '(Pas de texte saisi : examine attentivement la pièce jointe ci-dessus.)',
      heuristicLines.length > 0 ? `\nSignaux pré-calculés :\n${heuristicLines.join('\n')}` : '',
      '',
      'Utilise la notation LaTeX ($...$ ou $$...$$) dans le retour pédagogique dès qu’il y a des formules.',
    ]
      .filter((line) => line !== undefined)
      .join('\n'),
  });

  try {
    const rawText = await callOpenRouterJson({
      config,
      systemPrompt:
        'Tu es un correcteur scientifique expert et analyste d’intégrité académique pour un lycée scientifique au Sénégal (CSSE-SADA TAMIMOU WANE). Tu évalues rigoureusement selon le barème fourni et tu réalises une détection forensique nuancée de contenu IA en français. Tu respectes strictement le schéma JSON demandé.',
      contentParts,
      schemaName: 'submission_analysis',
      schema: ANALYSIS_SCHEMA as unknown as Record<string, unknown>,
    });

    if (!rawText.trim()) {
      res.status(502).json({ error: 'Réponse vide reçue du modèle IA. Réessayez.' });
      return;
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as {
      ai_detection?: {
        score?: number;
        verdict?: string;
        confidence?: string;
        reasons?: string[];
        forensic_signals?: Array<{ label?: string; indicator?: string; detail?: string }>;
        handwriting_note?: string;
      };
      grading?: {
        suggested_grade?: number;
        total_points?: number;
        criteria_scores?: Array<{ label?: string; score?: number; max_points?: number; comment?: string }>;
        feedback?: string;
        strengths?: string[];
        improvements?: string[];
      };
    };

    const rawDetScore = Number(parsed.ai_detection?.score ?? 0);
    const detScore = Math.max(0, Math.min(100, Math.round(Number.isFinite(rawDetScore) ? rawDetScore : 0)));
    const rawVerdict = parsed.ai_detection?.verdict;
    const verdict = rawVerdict === 'ai' || rawVerdict === 'suspect' || rawVerdict === 'human'
      ? rawVerdict
      : detScore >= 70
        ? 'ai'
        : detScore >= 42
          ? 'suspect'
          : 'human';
    const rawConf = parsed.ai_detection?.confidence;
    const confidence = rawConf === 'high' || rawConf === 'moderate' || rawConf === 'low' ? rawConf : 'moderate';

    const rawGrade = Number(parsed.grading?.suggested_grade ?? 0);
    const safeGrade = Math.max(0, Math.min(totalPoints, Math.round((Number.isFinite(rawGrade) ? rawGrade : 0) * 4) / 4));

    const criteriaScores = (Array.isArray(parsed.grading?.criteria_scores) ? parsed.grading.criteria_scores : [])
      .slice(0, 12)
      .map((c) => {
        const maxP = Math.max(0, Number(c.max_points ?? 0));
        const sc = Math.max(0, Math.min(maxP > 0 ? maxP : totalPoints, Math.round(Number(c.score ?? 0) * 4) / 4));
        return {
          label: String(c.label ?? '').trim(),
          score: sc,
          max_points: maxP,
          comment: String(c.comment ?? '').trim(),
        };
      })
      .filter((c) => c.label);

    res.json({
      ai_detection: {
        score: detScore,
        verdict,
        confidence,
        reasons: (Array.isArray(parsed.ai_detection?.reasons) ? parsed.ai_detection.reasons : [])
          .map((r) => String(r ?? '').trim())
          .filter(Boolean)
          .slice(0, 6),
        forensic_signals: (Array.isArray(parsed.ai_detection?.forensic_signals) ? parsed.ai_detection.forensic_signals : [])
          .map((s) => ({
            label: String(s.label ?? '').trim(),
            indicator: s.indicator === 'ai' || s.indicator === 'mixed' || s.indicator === 'human' ? s.indicator : 'mixed',
            detail: String(s.detail ?? '').trim(),
          }))
          .filter((s) => s.label)
          .slice(0, 8),
        handwriting_note: typeof parsed.ai_detection?.handwriting_note === 'string'
          ? parsed.ai_detection.handwriting_note.trim()
          : '',
      },
      grading: {
        suggested_grade: safeGrade,
        total_points: totalPoints,
        criteria_scores: criteriaScores,
        feedback: String(parsed.grading?.feedback ?? '').trim(),
        strengths: (Array.isArray(parsed.grading?.strengths) ? parsed.grading.strengths : [])
          .map((s) => String(s ?? '').trim())
          .filter(Boolean)
          .slice(0, 5),
        improvements: (Array.isArray(parsed.grading?.improvements) ? parsed.grading.improvements : [])
          .map((s) => String(s ?? '').trim())
          .filter(Boolean)
          .slice(0, 5),
      },
      analyzed_at: new Date().toISOString(),
    });
  } catch (err) {
    const mapped = extractOpenRouterError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const ADMIN_AGENT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: {
      type: 'string',
      description: 'Réponse claire et concise en français pour l’administrateur (peut inclure des formules LaTeX $...$ ou $$...$$).',
    },
    proposed_action: {
      type: 'object',
      additionalProperties: false,
      properties: {
        type: {
          type: 'string',
          enum: [
            'none',
            'create_class',
            'delete_class',
            'create_subject',
            'delete_subject',
            'set_class_subjects',
            'create_student',
            'create_teacher',
            'assign_teacher_class',
            'create_announcement',
          ],
          description: 'Type de tâche administrative proposée. Utilise "none" si aucune action en base n’est demandée.',
        },
        summary: {
          type: 'string',
          description: 'Résumé humain clair et exact de l’action proposée (vide si type == "none").',
        },
        warning: {
          type: 'string',
          description: 'Avertissement optionnel en cas de suppression ou modification importante (chaîne vide sinon).',
        },
        class_name: {
          type: 'string',
          description: 'Nom exact de la classe concernée (chaîne vide si non applicable).',
        },
        subject_name: {
          type: 'string',
          description: 'Nom de la matière concernée (chaîne vide si non applicable).',
        },
        subjects: {
          type: 'array',
          items: { type: 'string' },
          description: 'Liste complète des matières à affilier à une classe (tableau vide si non applicable).',
        },
        full_name: {
          type: 'string',
          description: 'Nom complet de l’élève ou du professeur à créer (chaîne vide si non applicable).',
        },
        track: {
          type: 'string',
          enum: ['ecole', 'renforcement', ''],
          description: 'Voie de l’élève ou de l’affiliation ("ecole", "renforcement" ou "").',
        },
        teacher_name: {
          type: 'string',
          description: 'Nom du professeur à affilier (chaîne vide si non applicable).',
        },
        title: {
          type: 'string',
          description: 'Titre de l’annonce (chaîne vide si non applicable).',
        },
        body: {
          type: 'string',
          description: 'Contenu de l’annonce (chaîne vide si non applicable).',
        },
      },
      required: [
        'type',
        'summary',
        'warning',
        'class_name',
        'subject_name',
        'subjects',
        'full_name',
        'track',
        'teacher_name',
        'title',
        'body',
      ],
    },
    has_document: {
      type: 'boolean',
      description: 'true uniquement si l’administrateur demande de créer/rédiger/générer un document complet.',
    },
    document: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: 'Titre du document (vide si has_document == false).' },
        subtitle: { type: 'string', description: 'Sous-titre élégant ou précision (vide si non applicable).' },
        category: {
          type: 'string',
          enum: ['cours', 'fiche', 'evaluation', 'circulaire', 'rapport', 'autre'],
        },
        class_name: { type: 'string', description: 'Classe visée si applicable.' },
        subject: { type: 'string', description: 'Matière si applicable.' },
        content_markdown: {
          type: 'string',
          description:
            'Contenu complet en Markdown + LaTeX ($...$ et $$...$$) parfaitement compatible KaTeX. Utilise #, ##, ###, tableaux Markdown | col |, listes -, 1., et encadrés pédagogiques (> **Définition** : ..., > **Théorème** : ..., > **Propriété** : ..., > **Exemple** : ..., > **Remarque** : ...). Vide si has_document == false.',
        },
      },
      required: ['title', 'subtitle', 'category', 'class_name', 'subject', 'content_markdown'],
    },
  },
  required: ['reply', 'proposed_action', 'has_document', 'document'],
} as const;

const ALLOWED_ACTION_TYPES = new Set([
  'none',
  'create_class',
  'delete_class',
  'create_subject',
  'delete_subject',
  'set_class_subjects',
  'create_student',
  'create_teacher',
  'assign_teacher_class',
  'create_announcement',
]);

const ALLOWED_DOC_CATEGORIES = new Set([
  'cours',
  'fiche',
  'evaluation',
  'circulaire',
  'rapport',
  'autre',
]);

app.post('/api/ai/admin-agent', async (req: Request, res: Response) => {
  const body = req.body as {
    role?: unknown;
    reasoning?: unknown;
    messages?: unknown;
    schoolContext?: {
      classes?: unknown;
      subjects?: unknown;
      classSubjects?: unknown;
      teachers?: unknown;
      studentCount?: unknown;
      teacherCount?: unknown;
      announcementTitles?: unknown;
    };
  };

  if (body?.role !== 'admin') {
    res.status(403).json({ error: 'L’assistant IA est réservé exclusivement à l’administrateur.' });
    return;
  }

  const reasoningTier = body?.reasoning === 'max' ? 'max' : 'medium';
  const selectedModel = reasoningTier === 'max' ? ADMIN_MODEL_MAX : ADMIN_MODEL_MEDIUM;
  const config = getOpenRouterConfig(selectedModel);
  if (!config) {
    res.status(503).json({
      error: 'Le service IA n’est pas encore configuré sur le serveur.',
    });
    return;
  }

  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const cleanMessages = rawMessages
    .slice(-14)
    .map((m) => {
      const entry = m as { role?: unknown; content?: unknown };
      const role = entry?.role === 'assistant' ? 'assistant' : 'user';
      const content = typeof entry?.content === 'string' ? entry.content.trim().slice(0, 6000) : '';
      return { role, content };
    })
    .filter((m) => m.content.length > 0);

  if (cleanMessages.length === 0) {
    res.status(400).json({ error: 'Veuillez écrire un message pour l’assistant IA.' });
    return;
  }

  const ctx = body?.schoolContext ?? {};
  const ctxClasses = Array.isArray(ctx.classes) ? ctx.classes.map((c) => String(c)).slice(0, 40) : [];
  const ctxSubjects = Array.isArray(ctx.subjects) ? ctx.subjects.map((s) => String(s)).slice(0, 40) : [];
  const ctxTeachers = Array.isArray(ctx.teachers) ? ctx.teachers.map((t) => String(t)).slice(0, 60) : [];
  const ctxClassSubjects =
    ctx.classSubjects && typeof ctx.classSubjects === 'object'
      ? Object.entries(ctx.classSubjects as Record<string, unknown>)
          .slice(0, 40)
          .map(([clsName, arr]) => `${clsName}: ${Array.isArray(arr) ? arr.map(String).join(', ') : ''}`)
      : [];
  const studentCount = Number.isFinite(Number(ctx.studentCount)) ? Number(ctx.studentCount) : 0;
  const teacherCount = Number.isFinite(Number(ctx.teacherCount)) ? Number(ctx.teacherCount) : ctxTeachers.length;
  const recentAnns = Array.isArray(ctx.announcementTitles)
    ? ctx.announcementTitles.map((t) => String(t)).slice(0, 10)
    : [];

  const transcript = cleanMessages
    .map((m) => `${m.role === 'user' ? 'Administrateur' : 'Assistant'} : ${m.content}`)
    .join('\n\n');

  const systemPrompt = [
    'Tu es l’Agent IA d’Administration exclusif du Complexe Scolaire Scientifique d’Excellence CSSE-SADA TAMIMOU WANE (Mbour, Sénégal).',
    'Tu assistes UNIQUEMENT l’administrateur pour :',
    '1. Répondre aux questions sur l’établissement, organiser les données et conseiller.',
    '2. Proposer des tâches administratives concrètes (créer/supprimer une classe, ajouter/supprimer une matière, affilier des matières à une classe, créer un élève ou un professeur, affilier un professeur à une classe, publier une annonce).',
    '   IMPORTANT SÉCURITÉ : tu NE prétends JAMAIS que l’action est déjà exécutée ! Tu proposes l’action via `proposed_action` et tu expliques à l’administrateur qu’il doit l’autoriser avec son mot de passe administrateur.',
    '3. Rédiger des documents internes magnifiques (cours scientifiques, fiches de révision, évaluations/devoirs avec barème, circulaires administratives, rapports de classe) via `has_document: true` et `document`.',
    '   Pour les documents, utilise un Markdown riche et soigné :',
    '   - Titres `##` et `###` structurés',
    '   - Formules mathématiques/physiques/chimiques en LaTeX KaTeX (`$...$` en ligne et `$$...$$` en bloc centré)',
    '   - Tableaux Markdown propres (`| Colonne | ... |`)',
    '   - Encadrés pédagogiques avec citation Markdown : `> **Définition** : ...`, `> **Théorème** : ...`, `> **Propriété** : ...`, `> **Exemple** : ...`, `> **Remarque** : ...`',
    '   - Listes à puces et listes numérotées claires',
    '   - N’inclus jamais de HTML brut ni de préambule LaTeX (`\\documentclass`, `\\begin{document}`).',
    '4. Respecte scrupuleusement le contexte actuel de l’école (ne pas inventer de noms de classes/profs/élèves inexistants dans les suppressions ou affiliations).',
    '5. Réponds STRICTEMENT en JSON valide conforme au schéma fourni.',
  ].join('\n');

  const contextBlock = [
    '=== État actuel de l’établissement ===',
    `Effectif élèves : ${studentCount}`,
    `Effectif professeurs : ${teacherCount}`,
    `Classes (${ctxClasses.length}) : ${ctxClasses.join(', ') || 'aucune'}`,
    `Matières (${ctxSubjects.length}) : ${ctxSubjects.join(', ') || 'aucune'}`,
    ctxClassSubjects.length > 0 ? `Matières par classe :\n${ctxClassSubjects.join('\n')}` : 'Matières par classe : non configurées',
    `Professeurs : ${ctxTeachers.join(', ') || 'aucun'}`,
    recentAnns.length > 0 ? `Dernières annonces : ${recentAnns.join(' | ')}` : '',
    '',
    '=== Historique de la conversation ===',
    transcript,
    '',
    'Produis la réponse JSON adaptée à la dernière demande de l’administrateur.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const rawText = await callOpenRouterJson({
      config,
      systemPrompt,
      contentParts: [{ type: 'text', text: contextBlock }],
      schemaName: 'admin_agent_response',
      schema: ADMIN_AGENT_SCHEMA as unknown as Record<string, unknown>,
    });

    if (!rawText.trim()) {
      res.status(502).json({ error: 'Réponse vide reçue du modèle IA. Réessayez.' });
      return;
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as {
      reply?: string;
      proposed_action?: {
        type?: string;
        summary?: string;
        warning?: string;
        class_name?: string;
        subject_name?: string;
        subjects?: string[];
        full_name?: string;
        track?: string;
        teacher_name?: string;
        title?: string;
        body?: string;
      };
      has_document?: boolean;
      document?: {
        title?: string;
        subtitle?: string;
        category?: string;
        class_name?: string;
        subject?: string;
        content_markdown?: string;
      };
    };

    const actionRaw = parsed.proposed_action;
    const actionType =
      actionRaw && typeof actionRaw.type === 'string' && ALLOWED_ACTION_TYPES.has(actionRaw.type)
        ? actionRaw.type
        : 'none';

    const proposedAction =
      actionType !== 'none' && actionRaw?.summary?.trim()
        ? {
            type: actionType,
            summary: String(actionRaw.summary ?? '').trim().slice(0, 300),
            warning: String(actionRaw.warning ?? '').trim().slice(0, 300),
            class_name: String(actionRaw.class_name ?? '').trim().slice(0, 80),
            subject_name: String(actionRaw.subject_name ?? '').trim().slice(0, 80),
            subjects: Array.isArray(actionRaw.subjects)
              ? actionRaw.subjects.map((s) => String(s ?? '').trim()).filter(Boolean).slice(0, 40)
              : [],
            full_name: String(actionRaw.full_name ?? '').trim().slice(0, 120),
            track: actionRaw.track === 'renforcement' ? 'renforcement' : actionRaw.track === 'ecole' ? 'ecole' : '',
            teacher_name: String(actionRaw.teacher_name ?? '').trim().slice(0, 120),
            title: String(actionRaw.title ?? '').trim().slice(0, 200),
            body: String(actionRaw.body ?? '').trim().slice(0, 5000),
          }
        : null;

    const docRaw = parsed.document;
    const hasDoc = parsed.has_document === true && Boolean(docRaw?.title?.trim() && docRaw?.content_markdown?.trim());
    const docCategory =
      docRaw && typeof docRaw.category === 'string' && ALLOWED_DOC_CATEGORIES.has(docRaw.category)
        ? docRaw.category
        : 'autre';

    const document = hasDoc
      ? {
          title: String(docRaw?.title ?? 'Document').trim().slice(0, 200),
          subtitle: String(docRaw?.subtitle ?? '').trim().slice(0, 240),
          category: docCategory,
          class_name: String(docRaw?.class_name ?? '').trim().slice(0, 80),
          subject: String(docRaw?.subject ?? '').trim().slice(0, 80),
          content_markdown: String(docRaw?.content_markdown ?? '').trim().slice(0, 40_000),
        }
      : null;

    res.json({
      reply: String(parsed.reply ?? '').trim().slice(0, 8000) || (document ? 'Voici le document préparé.' : proposedAction ? 'Voici l’action proposée. Veuillez l’autoriser avec votre mot de passe.' : 'Je suis à votre disposition.'),
      proposed_action: proposedAction,
      document,
    });
  } catch (err) {
    const mapped = extractOpenRouterError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Route introuvable.' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

void startServer();
