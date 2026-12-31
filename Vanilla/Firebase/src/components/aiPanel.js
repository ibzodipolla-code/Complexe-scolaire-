import { h, replaceContent } from '../core/dom.js';
import { FileSearch, ShieldAlert, Upload } from '../core/icons.js';
import { analyzeSubmissionText, verdictTone } from '../lib/aiDetector.js';
import { extractTextFromFile } from '../lib/submissionText.js';
import { Badge, openModal } from './ui.js';

export function AiVerdictBadge({ report, cohortCount = 0 }) {
  if (!report || report.verdict === 'insufficient') {
    return cohortCount > 0 ? Badge({ tone: 'red', children: 'Similitude' }) : Badge({ tone: 'gray', children: '—' });
  }
  const tone = verdictTone(report.verdict);
  return h(
    'span',
    { className: 'ai-badge-group' },
    Badge({ tone, children: `${report.score}% · ${report.verdictLabel}` }),
    cohortCount > 0 ? Badge({ tone: 'red', children: 'Copié' }) : null,
  );
}

export function AiDetectionPanel({
  report,
  cohortMatches = [],
  studentNameOf = () => 'Autre élève',
}) {
  const tone = verdictTone(report.verdict);

  return h(
    'div',
    { className: 'ai-panel', dataset: { testid: 'ai-detection-panel' } },
    h(
      'div',
      { className: 'ai-panel-head' },
      h(
        'div',
        { className: 'ai-score-block' },
        h(
          'span',
          { className: `ai-score-value tone-${tone}` },
          report.verdict === 'insufficient' ? '—' : `${report.score}%`,
        ),
        h(
          'div',
          null,
          h('strong', null, report.verdictLabel),
          h('small', null, `Fiabilité : ${report.confidenceLabel} · ${report.stats.words} mot(s)`),
        ),
      ),
      Badge({
        tone,
        children:
          report.verdict === 'ai'
            ? 'Risque élevé'
            : report.verdict === 'suspect'
              ? 'Vérification'
              : report.verdict === 'human'
                ? 'Naturel'
                : 'Court',
      }),
    ),
    report.verdict !== 'insufficient'
      ? h(
          'div',
          { className: 'ai-meter', 'aria-hidden': 'true' },
          h('span', { className: `ai-meter-fill tone-${tone}`, style: { width: `${report.score}%` } }),
        )
      : null,
    report.reasons.length > 0
      ? h('ul', { className: 'ai-reasons' }, ...report.reasons.map((reason) => h('li', null, reason)))
      : null,
    cohortMatches.length > 0
      ? h(
          'div',
          { className: 'ai-cohort-alert', role: 'alert' },
          h('div', { className: 'ai-cohort-head' }, ShieldAlert({ size: 14 }), h('strong', null, 'Similitude détectée')),
          ...cohortMatches.map((match) =>
            h(
              'div',
              { className: 'ai-cohort-row' },
              h('span', null, studentNameOf(match.studentId) || 'Autre élève'),
              h('strong', null, `${match.similarity}%`),
            ),
          ),
        )
      : null,
    report.matchedMarkers.length > 0
      ? h(
          'div',
          { className: 'ai-markers' },
          ...report.matchedMarkers.slice(0, 6).map((marker) =>
            h('span', { className: 'ai-marker-tag' }, `${marker.phrase}${marker.count > 1 ? ` ×${marker.count}` : ''}`),
          ),
        )
      : null,
    report.verdict !== 'insufficient'
      ? h(
          'div',
          { className: 'ai-signals' },
          ...report.signals.map((sig) =>
            h(
              'div',
              { className: 'ai-signal-row' },
              h('div', { className: 'ai-signal-meta' }, h('span', null, sig.label), h('strong', null, `${sig.score}%`)),
              h(
                'div',
                { className: 'ai-signal-bar', 'aria-hidden': 'true' },
                h('span', {
                  className: sig.score >= 65 ? 'tone-danger' : sig.score >= 42 ? 'tone-amber' : 'tone-green',
                  style: { width: `${sig.score}%` },
                }),
              ),
              h('small', null, sig.detail),
            ),
          ),
        )
      : null,
  );
}

export function openAiAnalyzerModal() {
  let text = '';
  let fileError = null;
  let fileName = null;
  let busy = false;

  openModal({
    title: 'Analyse IA',
    wide: true,
    render: (close) => {
      const container = h('div');
      const textarea = h('textarea', {
        rows: 6,
        value: text,
        placeholder: 'Collez la réponse d’un élève ou importez un fichier…',
        onInput: (e) => {
          text = e.currentTarget.value;
          updateDynamic();
        },
      });
      const wordCountEl = h('em', null, '0 mot(s)');
      const errorSlot = h('div');
      const fileLabelSlot = h('span', { className: 'muted', style: { fontSize: '12px' } });
      const panelSlot = h('div');
      const clearBtn = h('button', {
        className: 'btn',
        type: 'button',
        style: { display: 'none' },
        onClick: () => {
          text = '';
          fileName = null;
          fileError = null;
          textarea.value = '';
          updateDynamic();
        },
      }, 'Effacer');

      const fileInput = h('input', {
        type: 'file',
        accept: '.txt,.md,.csv,.tex,.py,.js,.ts,.docx,.pdf',
        hidden: true,
        tabIndex: -1,
        'aria-hidden': 'true',
        onChange: (e) => {
          const file = e.currentTarget.files?.[0] ?? null;
          e.currentTarget.value = '';
          if (!file) return;
          busy = true;
          fileError = null;
          fileName = file.name;
          updateDynamic();
          void extractTextFromFile(file)
            .then((res) => {
              if (!res.text) {
                fileError = res.reason ?? 'Texte illisible.';
                return;
              }
              text = res.text;
              textarea.value = res.text;
            })
            .finally(() => {
              busy = false;
              updateDynamic();
            });
        },
      });

      const uploadBtn = h(
        'button',
        {
          type: 'button',
          className: 'btn btn-small',
          onClick: () => fileInput.click(),
        },
        Upload({ size: 14 }),
        ' Importer TXT, DOCX ou PDF',
      );

      function updateDynamic() {
        const report = analyzeSubmissionText(text);
        wordCountEl.textContent = `${report.stats.words} mot(s)`;
        uploadBtn.disabled = busy;
        uploadBtn.replaceChildren(Upload({ size: 14 }), ` ${busy ? 'Lecture…' : 'Importer TXT, DOCX ou PDF'}`);
        fileLabelSlot.textContent = fileName ?? '';
        fileLabelSlot.style.display = fileName ? 'inline' : 'none';
        if (fileError) {
          replaceContent(errorSlot, h('div', { className: 'form-error', role: 'alert' }, fileError));
        } else {
          replaceContent(errorSlot);
        }
        clearBtn.style.display = text ? 'inline-flex' : 'none';
        if (text.trim().length > 0) {
          replaceContent(panelSlot, AiDetectionPanel({ report }));
        } else {
          replaceContent(
            panelSlot,
            h('div', { className: 'ai-empty-hint' }, FileSearch({ size: 18 }), h('span', null, 'Collez un texte pour calculer le score IA.')),
          );
        }
      }

      container.append(
        h('div', { className: 'ai-modal-tools' }, uploadBtn, fileLabelSlot, fileInput),
        errorSlot,
        h(
          'label',
          { className: 'field' },
          h('span', { className: 'field-label' }, h('span', null, 'Texte à vérifier'), wordCountEl),
          textarea,
        ),
        panelSlot,
        h(
          'div',
          { className: 'modal-actions' },
          clearBtn,
          h('button', { className: 'btn btn-primary', type: 'button', onClick: close }, 'Fermer'),
        ),
      );

      updateDynamic();
      return container;
    },
  });
}
