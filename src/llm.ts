import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';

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
  return { mime, b64, dataUrl: `data:${mime};base64,${b64}` };
}

export async function analyzeWithLLM(params: {
  openaiApiKey?: string;
  anthropicApiKey?: string;
  googleApiKey?: string;
  model: string;
  language?: string;
  url: string;
  imagePaths: string[];
  lighthouseSummary: Array<{
    formFactor: 'mobile' | 'desktop';
    scores: Record<string, number | undefined>;
  }>;
}): Promise<CROAnalysis> {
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

  const modelName = params.model.trim().toLowerCase();

  // If Gemini model requested, use Google Generative AI SDK
  if (modelName.startsWith('gemini')) {
    const genAI = new GoogleGenerativeAI(params.googleApiKey || process.env.GOOGLE_API_KEY || '');
    const model = genAI.getGenerativeModel({ model: params.model });

    const imageParts = params.imagePaths.map(imgPath => {
      const { mime, b64 } = toDataUrl(imgPath);
      return {
        inlineData: {
          data: b64,
          mimeType: mime
        }
      };
    });

    const prompt = `${system}\n\n${userPrompt}`;

    const result = await model.generateContent([prompt, ...imageParts]);
    const raw = result.response.text();
    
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
      parsed = { summary: raw.slice(0, 800), issues: [], quickWins: [], hypotheses: [] };
    }
    return parsed;
  }

  // If Claude model requested, use Anthropic SDK
  if (modelName.startsWith('claude')) {
    const anthropic = new Anthropic({ apiKey: params.anthropicApiKey || process.env.ANTHROPIC_API_KEY });

    const content: any[] = [{ type: 'text', text: userPrompt }];
    for (const imgPath of params.imagePaths) {
      const { mime, b64 } = toDataUrl(imgPath);
      const mediaType = mime === 'image/png' ? 'image/png' : 'image/jpeg';
      content.push({
        type: 'image',
        source: { type: 'base64', media_type: mediaType, data: b64 }
      });
    }

    const resp = await anthropic.messages.create({
      model: params.model,
      system,
      max_tokens: 2000,
      messages: [
        { role: 'user', content }
      ]
    } as any);

    const textBlocks = (resp as any).content?.filter((b: any) => b.type === 'text').map((b: any) => b.text) || [];
    const raw = textBlocks.join('\n');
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
      parsed = { summary: raw.slice(0, 800), issues: [], quickWins: [], hypotheses: [] };
    }
    return parsed;
  }

  // OpenAI path
  const openai = new OpenAI({ apiKey: params.openaiApiKey || process.env.OPENAI_API_KEY });
  const enforcesDefaultTemp = modelName.startsWith('gpt-5') || modelName.startsWith('gpt-4.1');
  const content: any[] = [{ type: 'text', text: userPrompt }];
  for (const imgPath of params.imagePaths) {
    const { dataUrl } = toDataUrl(imgPath);
    content.push({
      type: 'image_url',
      image_url: { url: dataUrl }
    });
  }
  const req: any = {
    model: params.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content }
    ]
  };
  if (!enforcesDefaultTemp) req.temperature = 0;
  const resp = await openai.chat.completions.create(req);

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





