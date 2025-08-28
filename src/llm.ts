import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';

export type CROIssue = {
  id: string;
  title: string;
  description: string;
  evidence?: string;
  suggestion: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: 'low' | 'medium' | 'high';
  impactArea: 'clarity' | 'friction' | 'trust' | 'value' | 'technical' | 'other';
  device: 'desktop' | 'mobile' | 'both';
};

export type CROAnalysis = {
  summary: string;
  issues: CROIssue[];
  quickWins: string[];
  hypotheses: string[];
};

function toDataUrl(imagePath: string) {
  const ext = path.extname(imagePath).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
  const buf = fs.readFileSync(imagePath);
  const b64 = buf.toString('base64');
  return `data:${mime};base64,${b64}`;
}

export async function analyzeWithLLM(params: {
  openaiApiKey: string;
  model: string;
  language?: string;
  url: string;
  imagePaths: string[];
  lighthouseSummary: Array<{
    formFactor: 'mobile' | 'desktop';
    scores: Record<string, number | undefined>;
  }>;
}): Promise<CROAnalysis> {
  const client = new OpenAI({ apiKey: params.openaiApiKey });
  const language = params.language || 'en';

  const lhText = params.lighthouseSummary.map(s => {
    const sc = Object.entries(s.scores)
      .filter(([, v]) => typeof v === 'number')
      .map(([k, v]) => `${k}:${Math.round((v as number) * 100)}`)
      .join(', ');
    return `${s.formFactor} => ${sc}`;
  }).join(' | ');

  const system = `You are a senior CRO analyst. Output must be in ${language}. Combine visual analysis and Lighthouse scores to produce actionable, prioritized findings that improve conversions.`;

  const userPrompt = [
    `URL: ${params.url}`,
    `Lighthouse scores (0-100): ${lhText}`,
    `Instructions:`,
    `- Focus on above-the-fold clarity, CTA prominence, trust/credibility, message hierarchy, form friction, perceived load, mobile ergonomics.`,
    `- Identify issues, rate severity and confidence, and propose concrete suggestions.`,
    `- Include 3-7 quick wins and 2-5 testable hypotheses.`,
    `- Prefer high-signal guidance over generic advice.`,
    `Output JSON with shape:`,
    `{
  "summary": string,
  "issues": Array<{
    "id": string,
    "title": string,
    "description": string,
    "evidence": string,
    "suggestion": string,
    "severity": "low"|"medium"|"high"|"critical",
    "confidence": "low"|"medium"|"high",
    "impactArea": "clarity"|"friction"|"trust"|"value"|"technical"|"other",
    "device": "desktop"|"mobile"|"both"
  }>,
  "quickWins": string[],
  "hypotheses": string[]
}`
  ].join('\n');

  const content: any[] = [{ type: 'text', text: userPrompt }];
  for (const imgPath of params.imagePaths) {
    content.push({
      type: 'image_url',
      image_url: { url: toDataUrl(imgPath) }
    });
  }

  const resp = await client.chat.completions.create({
    model: params.model,
    temperature: 0,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content }
    ]
  });

  const raw = resp.choices[0]?.message?.content || '';
  const jsonStr = (() => {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) return raw.slice(start, end + 1);
    return raw;
  })();

  let parsed: CROAnalysis;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    parsed = {
      summary: raw.slice(0, 800),
      issues: [],
      quickWins: [],
      hypotheses: []
    };
  }
  return parsed;
}





