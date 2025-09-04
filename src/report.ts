import type { CROAnalysis } from './llm';
import { writeText } from './utils/fs';

export function toMarkdown(params: {
  url: string;
  analysis: CROAnalysis;
  lhScores: Array<{ formFactor: 'mobile' | 'desktop'; scores: Record<string, number | undefined> }>;
  imageMap: Record<string, string>;
  variant?: 'desktop' | 'mobile';
}) {
  const { url, analysis, lhScores, imageMap, variant } = params;

  const scoreLine = lhScores.map(s => {
    const sc = Object.entries(s.scores)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => `${k}:${Math.round((v as number) * 100)}`)
      .join(', ');
    return `${s.formFactor}: ${sc}`;
  }).join(' | ');

  const issues = analysis.issues.map(i => {
    return [
      `- ${i.title} (${i.severity}, ${i.confidence})`,
      `  - Impact: ${i.impactArea}, Device: ${i.device}`,
      i.description ? `  - Details: ${i.description}` : '',
      i.evidence ? `  - Evidence: ${i.evidence}` : '',
      `  - Suggestion: ${i.suggestion}`
    ].filter(Boolean).join('\n');
  }).join('\n');

  const quickWins = analysis.quickWins.map(w => `- ${w}`).join('\n');
  const hyps = analysis.hypotheses.map(h => `- ${h}`).join('\n');

  const variantLabel = variant ? ` (${variant})` : '';

  return [
    `# CRO Analysis${variantLabel}: ${url}`,
    ``,
    `## Technical signals (Lighthouse)`,
    `${scoreLine}`,
    ``,
    `## Visual references`,
    imageMap.desktopAbove ? `![Desktop Above-the-fold](${imageMap.desktopAbove})` : '',
    imageMap.desktopFull ? `![Desktop Full Page](${imageMap.desktopFull})` : '',
    imageMap.mobileAbove ? `![Mobile Above-the-fold](${imageMap.mobileAbove})` : '',
    imageMap.mobileFull ? `![Mobile Full Page](${imageMap.mobileFull})` : '',
    ``,
    `## Summary`,
    analysis.summary || 'No summary produced.',
    ``,
    `## Prioritized Issues`,
    issues || '_No issues parsed from model output._',
    ``,
    `## Quick Wins`,
    quickWins || '_No quick wins parsed._',
    ``,
    `## Testable Hypotheses`,
    hyps || '_No hypotheses parsed._'
  ].filter(Boolean).join('\n');
}

export async function writeMarkdownReport(filePath: string, markdown: string) {
  await writeText(filePath, markdown);
}





