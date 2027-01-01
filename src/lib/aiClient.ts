import { createSchoolFileUrl } from '@/lib/storage';
import type { AiCriterionScore, AiForensicSignal, BaremeItem } from '@/types';

export type QuizDocPayload = {
  name: string;
  mimeType: string;
  dataBase64?: string;
  textContent?: string;
};

export type GeneratedQuizDraft = {
  title: string;
  description: string;
  subject: string;
  source_names: string[];
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correct_index: number;
    explanation: string;
    points: number;
  }>;
};

export type AiSubmissionAnalysisResult = {
  ai_detection: {
    score: number;
    verdict: 'human' | 'suspect' | 'ai';
    confidence: 'low' | 'moderate' | 'high';
    reasons: string[];
    forensic_signals: AiForensicSignal[];
    handwriting_note?: string;
  };
  grading: {
    suggested_grade: number;
    total_points: number;
    criteria_scores: AiCriterionScore[];
    feedback: string;
    strengths: string[];
    improvements: string[];
  };
  analyzed_at: string;
};

const TEXT_EXT_RE = /\.(txt|md|csv|tex|json)$/i;

export async function fileToQuizPayload(file: File): Promise<QuizDocPayload> {
  const lower = file.name.toLowerCase();
  if (file.type.startsWith('text/') || TEXT_EXT_RE.test(lower)) {
    const textContent = await file.text();
    return {
      name: file.name,
      mimeType: file.type || 'text/plain',
      textContent: textContent.slice(0, 40_000),
    };
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
  const comma = dataUrl.indexOf(',');
  const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;

  let mimeType = file.type;
  if (!mimeType) {
    if (lower.endsWith('.pdf')) mimeType = 'application/pdf';
    else if (lower.endsWith('.png')) mimeType = 'image/png';
    else if (lower.endsWith('.webp')) mimeType = 'image/webp';
    else mimeType = 'image/jpeg';
  }

  return {
    name: file.name,
    mimeType,
    dataBase64: base64,
  };
}

export async function storedAttachmentToBase64(
  path: string,
): Promise<{ mimeType: string; dataBase64: string; name: string } | null> {
  try {
    const url = await createSchoolFileUrl(path);
    if (!url) return null;
    if (url.startsWith('data:')) {
      const match = url.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return null;
      return { mimeType: match[1].toLowerCase(), dataBase64: match[2], name: path.split('/').pop() ?? 'copie' };
    }
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    if (blob.size > 7 * 1024 * 1024) return null;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('read-failed'));
      reader.readAsDataURL(blob);
    });
    const comma = dataUrl.indexOf(',');
    return {
      mimeType: blob.type || 'application/octet-stream',
      dataBase64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl,
      name: path.split('/').pop()?.split('?')[0] ?? 'copie',
    };
  } catch {
    return null;
  }
}

export async function requestQuizGeneration(params: {
  documents: QuizDocPayload[];
  instructions?: string;
  questionCount?: number;
  difficulty?: 'facile' | 'moyen' | 'difficile';
  subject?: string;
  className?: string;
}): Promise<GeneratedQuizDraft> {
  const res = await fetch('/api/ai/generate-quiz', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<GeneratedQuizDraft> & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Échec de la génération du quiz.');
  }
  if (!Array.isArray(payload.questions) || payload.questions.length === 0) {
    throw new Error('Aucune question générée.');
  }
  return payload as GeneratedQuizDraft;
}

export async function requestSubmissionAnalysis(params: {
  exerciseTitle: string;
  exerciseInstruction: string;
  bareme: BaremeItem[];
  totalPoints: number;
  studentText?: string;
  attachment?: { mimeType: string; dataBase64: string; name?: string } | null;
  heuristicSummary?: {
    score: number;
    verdict: string;
    reasons: string[];
    cohortMaxSimilarity?: number;
  } | null;
}): Promise<AiSubmissionAnalysisResult> {
  const res = await fetch('/api/ai/analyze-submission', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params,
      bareme: params.bareme.map((b) => ({ label: b.label, maxPoints: b.max_points })),
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as Partial<AiSubmissionAnalysisResult> & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'Échec de l’analyse IA.');
  }
  return payload as AiSubmissionAnalysisResult;
}
