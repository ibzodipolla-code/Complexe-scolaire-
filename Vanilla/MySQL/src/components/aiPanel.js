import { h, replaceContent } from '../core/dom.js';
import { ChevronDown, CopyCheck, Loader2, ScanSearch, ShieldAlert, ShieldCheck, Sparkles } from '../core/icons.js';
import { analyzeSubmissionText, verdictTone } from '../lib/aiDetector.js';
import { extractTextFromFile, extractTextFromStoredAttachment } from '../lib/submissionText.js';

export function AiDetectionPanel({
  note = null,
  attachmentUrl = null,
  cohortMatches = [],
  studentNameById = () => '',
  initialExpanded = false,
}) {
  let manualText = '';
  let extractedText = null;
  let extractNote = null;
  let extractBusy = false;
  let autoAttempted = false;
  let expanded = initialExpanded;

  const trimmedNote = note?.trim() ?? '';
  const hasStoredFile = Boolean(attachmentUrl && attachmentUrl.trim().length > 0);
  const initialWordCount = trimmedNote ? trimmedNote.split(/\s+/).filter(Boolean).length : 0;

  const root = h('div', { className: 'ai-panel' });

  const renderPanel = () => {
    const analyzedText = [trimmedNote, extractedText?.trim(), manualText.trim()].filter(Boolean).join('\n\n');
    const report = analyzedText.length > 0 ? analyzeSubmissionText(analyzedText) : null;
    const tone = report ? verdictTone(report.verdict) : 'gray';

    const statusBadge = () => {
      if (extractBusy) {
        return h('span', { className: 'badge badge-gray' }, Loader2({ size: 12, className: 'spin' }), ' Analyse du fichier…');
      }
      if (report && report.verdict !== 'insufficient') {
        const ic = report.verdict === 'ai' ? ShieldAlert({ size: 12 }) : report.verdict === 'suspect' ? Sparkles({ size: 12 }) : ShieldCheck({ size: 12 });
        return h('span', { className: `badge badge-${tone}` }, ic, ` ${report.verdictLabel} (${report.score}%)`);
      }
      if (report?.verdict === 'insufficient') {
        return h('span', { className: 'badge badge-gray' }, 'Texte trop court');
      }
      return h('span', { className: 'badge badge-gray' }, hasStoredFile ? 'Fichier à analyser' : 'Aucun texte');
    };

    const head = h(
      'div',
      { className: 'ai-panel-head' },
      h(
        'button',
        {
          type: 'button',
          className: 'ai-panel-toggle',
          'aria-expanded': expanded ? 'true' : 'false',
          onClick: () => {
            expanded = !expanded;
            renderPanel();
          },
        },
        ScanSearch({ size: 15 }),
        h('span', null, 'Vérification stylométrique'),
        statusBadge(),
        cohortMatches.length > 0
          ? h('span', { className: 'badge badge-amber' }, CopyCheck({ size: 12 }), ` Similitude ${cohortMatches[0].similarity}%`)
          : null,
        ChevronDown({ size: 15, className: expanded ? 'chev open' : 'chev' }),
      ),
    );

    if (!expanded) {
      replaceContent(root, head);
      return;
    }

    const extractButton = hasStoredFile && !extractedText
      ? h(
          'button',
          {
            type: 'button',
            className: 'btn btn-small',
            disabled: extractBusy,
            onClick: async () => {
              if (!attachmentUrl) return;
              extractBusy = true;
              extractNote = null;
              renderPanel();
              const res = await extractTextFromStoredAttachment(attachmentUrl);
              extractedText = res.text;
              extractNote = res.reason ?? null;
              extractBusy = false;
              renderPanel();
            },
          },
          extractBusy ? Loader2({ size: 13, className: 'spin' }) : null,
          extractBusy ? ' Extraction…' : 'Extraire le texte du document',
        )
      : null;

    const fileInput = h('input', {
      type: 'file',
      accept: '.txt,.md,.csv,.tex,.py,.docx,.pdf,text/plain',
      hidden: true,
      onChange: async (e) => {
        const file = e.currentTarget.files?.[0];
        if (!file) return;
        extractBusy = true;
        extractNote = null;
        renderPanel();
        const res = await extractTextFromFile(file);
        if (res.text) extractedText = res.text;
        extractNote = res.reason ?? null;
        extractBusy = false;
        e.currentTarget.value = '';
        renderPanel();
      },
    });

    const bodyNodes = [
      h(
        'div',
        { className: 'ai-panel-actions' },
        extractButton,
        h('label', { className: 'btn btn-small file-pick' }, fileInput, 'Analyser un fichier local (DOCX, TXT, PDF)'),
      ),
    ];

    if (extractNote) bodyNodes.push(h('p', { className: 'ai-note-hint' }, extractNote));
    if (extractedText) {
      bodyNodes.push(h('p', { className: 'ai-note-ok' }, `Texte extrait automatiquement (${extractedText.split(/\s+/).length} mots).`));
    }

    bodyNodes.push(
      h(
        'div',
        { className: 'ai-manual-box' },
        h('label', null, 'Texte du devoir à analyser (coller ou compléter si PDF scanné / photo) :'),
        h('textarea', {
          rows: 3,
          value: manualText,
          placeholder: 'Collez ici le contenu du rendu pour lancer la détection stylométrique…',
          onInput: (e) => {
            manualText = e.currentTarget.value;
            // Recompute report node only below textarea to keep focus inside textarea!
            const reportSlot = root.querySelector('.ai-report-slot');
            if (reportSlot) renderReportSlot(reportSlot);
          },
        }),
      ),
    );

    const reportSlot = h('div', { className: 'ai-report-slot' });
    renderReportSlot(reportSlot);
    bodyNodes.push(reportSlot);

    if (cohortMatches.length > 0) {
      bodyNodes.push(
        h(
          'div',
          { className: 'ai-cohort-box' },
          h('strong', null, 'Similitudes détectées avec d’autres rendus de la classe :'),
          ...cohortMatches.slice(0, 3).map((m) =>
            h(
              'div',
              { className: 'ai-cohort-row' },
              h(
                'span',
                null,
                studentNameById(m.studentId) || 'Autre élève',
                m.sharedPhrases.length > 0 ? ` — « ${m.sharedPhrases[0]} »` : '',
              ),
              h('span', { className: `badge badge-${m.similarity >= 65 ? 'red' : 'amber'}` }, `${m.similarity}%`),
            ),
          ),
        ),
      );
    }

    bodyNodes.push(
      h(
        'p',
        { className: 'ai-disclaimer' },
        'Indice statistique d’aide à l’évaluation (8 signaux : marqueurs discursifs, Markdown/LaTeX, burstiness, entropie, symétrie, Unicode, N-grammes, mots-outils) : ne constitue pas une preuve disciplinaire absolue.',
      ),
    );

    replaceContent(root, head, h('div', { className: 'ai-panel-body' }, ...bodyNodes));
  };

  function renderReportSlot(slot) {
    const analyzedText = [trimmedNote, extractedText?.trim(), manualText.trim()].filter(Boolean).join('\n\n');
    const report = analyzedText.length > 0 ? analyzeSubmissionText(analyzedText) : null;
    if (!report) {
      replaceContent(slot);
      return;
    }
    const tone = verdictTone(report.verdict);
    replaceContent(
      slot,
      h(
        'div',
        { className: 'ai-report' },
        h(
          'div',
          { className: 'ai-score-head' },
          h(
            'div',
            null,
            h('strong', null, `Probabilité IA estimée : ${report.score}%`),
            h('span', { className: 'ai-confidence' }, `Confiance : ${report.confidenceLabel} · ${report.stats.words} mots · ${report.stats.sentences} phrases`),
          ),
          h('span', { className: `badge badge-${tone}` }, report.verdictLabel),
        ),
        h(
          'div',
          { className: 'ai-meter', 'aria-hidden': 'true' },
          h('div', { className: `ai-meter-fill tone-${tone}`, style: { width: `${report.score}%` } }),
        ),
        report.reasons.length > 0
          ? h('ul', { className: 'ai-reasons' }, ...report.reasons.map((r) => h('li', null, r)))
          : null,
        report.matchedMarkers.length > 0
          ? h(
              'div',
              { className: 'ai-markers' },
              h('span', { className: 'ai-markers-label' }, 'Signatures relevées :'),
              ...report.matchedMarkers.slice(0, 6).map((m) =>
                h('span', { className: 'ai-marker-chip' }, m.phrase, m.count > 1 ? ` ×${m.count}` : ''),
              ),
            )
          : null,
        h(
          'div',
          { className: 'ai-signals-grid' },
          ...report.signals.map((sig) =>
            h(
              'div',
              { className: 'ai-signal-row' },
              h('div', { className: 'ai-signal-meta' }, h('span', null, sig.label), h('strong', null, `${sig.score}%`)),
              h(
                'div',
                { className: 'ai-signal-bar' },
                h('div', {
                  className: 'ai-signal-bar-fill',
                  style: {
                    width: `${sig.score}%`,
                    background: sig.score >= 65 ? '#dc2626' : sig.score >= 42 ? '#d97706' : '#0e6248',
                  },
                }),
              ),
              h('small', null, sig.detail),
            ),
          ),
        ),
      ),
    );
  }

  if (hasStoredFile && initialWordCount < 20 && !autoAttempted) {
    autoAttempted = true;
    extractBusy = true;
    void extractTextFromStoredAttachment(attachmentUrl).then((res) => {
      if (!root.isConnected) return;
      extractedText = res.text;
      extractNote = res.reason ?? null;
      extractBusy = false;
      renderPanel();
    });
  }

  renderPanel();
  return root;
}
