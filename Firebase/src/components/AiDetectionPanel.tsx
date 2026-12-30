import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { FileSearch, ShieldAlert, Upload } from 'lucide-react';
import { Badge, Modal } from '@/components/ui';
import {
  analyzeSubmissionText,
  verdictTone,
  type CohortMatch,
  type DetectionReport,
} from '@/lib/aiDetector';
import { extractTextFromFile } from '@/lib/submissionText';

export function AiVerdictBadge({
  report,
  cohortCount = 0,
}: {
  report: DetectionReport;
  cohortCount?: number;
}) {
  if (report.verdict === 'insufficient') {
    return cohortCount > 0 ? (
      <Badge tone="red">Similitude</Badge>
    ) : (
      <Badge tone="gray">—</Badge>
    );
  }
  const tone = verdictTone(report.verdict);
  return (
    <span className="ai-badge-group">
      <Badge tone={tone}>
        {report.score}% · {report.verdictLabel}
      </Badge>
      {cohortCount > 0 && <Badge tone="red">Copié</Badge>}
    </span>
  );
}

export function AiDetectionPanel({
  report,
  cohortMatches = [],
  studentNameOf,
}: {
  report: DetectionReport;
  cohortMatches?: CohortMatch[];
  studentNameOf?: (studentId: string) => string;
}) {
  const tone = verdictTone(report.verdict);

  return (
    <div className="ai-panel" data-testid="ai-detection-panel">
      <div className="ai-panel-head">
        <div className="ai-score-block">
          <span className={`ai-score-value tone-${tone}`}>
            {report.verdict === 'insufficient' ? '—' : `${report.score}%`}
          </span>
          <div>
            <strong>{report.verdictLabel}</strong>
            <small>
              Fiabilité : {report.confidenceLabel} · {report.stats.words} mot(s)
            </small>
          </div>
        </div>
        <Badge tone={tone}>
          {report.verdict === 'ai'
            ? 'Risque élevé'
            : report.verdict === 'suspect'
              ? 'Vérification'
              : report.verdict === 'human'
                ? 'Naturel'
                : 'Court'}
        </Badge>
      </div>

      {report.verdict !== 'insufficient' && (
        <div className="ai-meter" aria-hidden="true">
          <span
            className={`ai-meter-fill tone-${tone}`}
            style={{ width: `${report.score}%` }}
          />
        </div>
      )}

      {report.reasons.length > 0 && (
        <ul className="ai-reasons">
          {report.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}

      {cohortMatches.length > 0 && (
        <div className="ai-cohort-alert" role="alert">
          <div className="ai-cohort-head">
            <ShieldAlert size={14} />
            <strong>Similitude détectée</strong>
          </div>
          {cohortMatches.map((match) => (
            <div key={match.submissionId} className="ai-cohort-row">
              <span>{studentNameOf ? studentNameOf(match.studentId) : 'Autre élève'}</span>
              <strong>{match.similarity}%</strong>
            </div>
          ))}
        </div>
      )}

      {report.matchedMarkers.length > 0 && (
        <div className="ai-markers">
          {report.matchedMarkers.slice(0, 6).map((marker) => (
            <span key={`${marker.category}-${marker.phrase}`} className="ai-marker-tag">
              {marker.phrase}
              {marker.count > 1 ? ` ×${marker.count}` : ''}
            </span>
          ))}
        </div>
      )}

      {report.verdict !== 'insufficient' && (
        <div className="ai-signals">
          {report.signals.map((sig) => (
            <div key={sig.key} className="ai-signal-row">
              <div className="ai-signal-meta">
                <span>{sig.label}</span>
                <strong>{sig.score}%</strong>
              </div>
              <div className="ai-signal-bar" aria-hidden="true">
                <span
                  className={
                    sig.score >= 65
                      ? 'tone-danger'
                      : sig.score >= 42
                        ? 'tone-amber'
                        : 'tone-green'
                  }
                  style={{ width: `${sig.score}%` }}
                />
              </div>
              <small>{sig.detail}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AiAnalyzerModal({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const report = useMemo(() => analyzeSubmissionText(text), [text]);

  const handleFile = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setFileError(null);
    setFileName(file.name);
    void extractTextFromFile(file)
      .then((res) => {
        if (!res.text) {
          setFileError(res.reason ?? 'Texte illisible.');
          return;
        }
        setText(res.text);
      })
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="Analyse IA" onClose={onClose} wide>
      <div className="ai-modal-tools">
        <button
          type="button"
          className="btn btn-small"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={14} /> {busy ? 'Lecture…' : 'Importer TXT, DOCX ou PDF'}
        </button>
        {fileName && <span className="muted" style={{ fontSize: 12 }}>{fileName}</span>}
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.md,.csv,.tex,.py,.js,.ts,.docx,.pdf"
          hidden
          tabIndex={-1}
          aria-hidden="true"
          onChange={handleFile}
        />
      </div>

      {fileError && <div className="form-error" role="alert">{fileError}</div>}

      <label className="field">
        <span className="field-label">
          <span>Texte à vérifier</span>
          <em>{report.stats.words} mot(s)</em>
        </span>
        <textarea
          rows={6}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Collez la réponse d’un élève ou importez un fichier…"
        />
      </label>

      {text.trim().length > 0 ? (
        <AiDetectionPanel report={report} />
      ) : (
        <div className="ai-empty-hint">
          <FileSearch size={18} />
          <span>Collez un texte pour calculer le score IA.</span>
        </div>
      )}

      <div className="modal-actions">
        {text && (
          <button
            className="btn"
            type="button"
            onClick={() => {
              setText('');
              setFileName(null);
              setFileError(null);
            }}
          >
            Effacer
          </button>
        )}
        <button className="btn btn-primary" type="button" onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}
