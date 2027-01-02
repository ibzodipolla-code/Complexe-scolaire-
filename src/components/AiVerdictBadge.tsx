import { Badge } from '@/components/ui';
import { verdictTone, type DetectionReport } from '@/lib/aiDetector';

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
