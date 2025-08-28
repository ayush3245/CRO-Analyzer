import { describe, it, expect } from 'vitest';
import { toMarkdown } from '../src/report';

describe('report markdown', () => {
  it('renders minimal report', () => {
    const md = toMarkdown({
      url: 'https://example.com',
      analysis: {
        summary: 'Test summary',
        issues: [
          {
            id: '1',
            title: 'Weak CTA contrast',
            description: 'CTA blends with background',
            evidence: 'Low contrast observed in header section',
            suggestion: 'Increase contrast and add hover state',
            severity: 'high',
            confidence: 'high',
            impactArea: 'clarity',
            device: 'both'
          }
        ],
        quickWins: ['Add social proof near CTA'],
        hypotheses: ['If we increase CTA contrast, CTR will improve']
      },
      lhScores: [{ formFactor: 'desktop', scores: { performance: 0.9, accessibility: 0.8, seo: 0.95, bestPractices: 0.85 } }],
      imageMap: {}
    });

    expect(md).toContain('CRO Analysis');
    expect(md).toContain('Weak CTA contrast');
    expect(md).toContain('Quick Wins');
    expect(md).toContain('Test summary');
  });
});





