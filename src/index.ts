import 'dotenv/config';
import path from 'path';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { ensureDir, timestampDir, writeJson } from './utils/fs';
import { captureScreenshots } from './screenshot';
import { runLighthouseReports } from './lighthouse';
import { analyzeWithLLM } from './llm';
import { toMarkdown, writeMarkdownReport } from './report';

const argv = yargs(hideBin(process.argv))
  .usage('Usage: $0 --url <url> [options]\n       $0 <url> [options]')
  .option('url', { type: 'string', describe: 'URL to analyze' })
  .positional('url', { type: 'string', describe: 'URL to analyze (positional)' })
  .option('outDir', { type: 'string', default: 'reports', describe: 'Base output directory' })
  .option('noMobile', { type: 'boolean', default: false, describe: 'Disable mobile screenshots' })
  .option('noDesktop', { type: 'boolean', default: false, describe: 'Disable desktop screenshots' })
  .option('waitAfterLoadMs', { type: 'number', default: 1000, describe: 'Wait after load before screenshot' })
  .option('hideSelectors', { type: 'array', describe: 'CSS selectors to hide before screenshots' })
  .option('clickSelectors', { type: 'array', describe: 'CSS selectors to click (e.g., cookie accept)' })
  .help()
  .parseSync();

async function main() {
  const url = (argv as any).url || (Array.isArray((argv as any)._ ) && (argv as any)._ [0] ? String((argv as any)._ [0]) : undefined);
  if (!url) {
    console.error('Missing URL. Use --url "https://example.com" or positional: cro-analyzer https://example.com');
    process.exit(1);
  }
  const baseDir = timestampDir(argv.outDir as string);
  await ensureDir(baseDir);

  const openaiApiKey = process.env.OPENAI_API_KEY;
  const anthropicApiKey = process.env.ANTHROPIC_API_KEY;
  const googleApiKey = process.env.GOOGLE_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gemini-2.5-flash';
  const language = process.env.LANGUAGE || 'en';

  const modelName = model.trim().toLowerCase();
  if (modelName.startsWith('claude')) {
    if (!anthropicApiKey) {
      console.error('Missing ANTHROPIC_API_KEY in environment for Claude model. Create a .env file.');
      process.exit(1);
    }
  } else if (modelName.startsWith('gemini')) {
    if (!googleApiKey) {
      console.error('Missing GOOGLE_API_KEY in environment for Gemini model. Create a .env file.');
      process.exit(1);
    }
  } else {
    if (!openaiApiKey) {
      console.error('Missing OPENAI_API_KEY in environment. Create a .env file.');
      process.exit(1);
    }
  }

  console.log(`Analyzing ${url}...`);
  console.log(`Output: ${baseDir}`);

  const shots = await captureScreenshots({
    url,
    outDir: baseDir,
    waitAfterLoadMs: argv.waitAfterLoadMs as number,
    mobile: !(argv.noMobile as boolean),
    desktop: !(argv.noDesktop as boolean),
    hideSelectors: (argv.hideSelectors as string[] | undefined) || [],
    clickSelectors: (argv.clickSelectors as string[] | undefined) || []
  });

  const lh = await runLighthouseReports(url, baseDir);

  const lhDesktop = lh.find(s => s.formFactor === 'desktop');
  const lhMobile = lh.find(s => s.formFactor === 'mobile');

  const desktopImagePaths = [(shots as any)['desktopAbove']].filter(Boolean);
  const mobileImagePaths = [(shots as any)['mobileAbove']].filter(Boolean);

  // Analyze desktop
  if (desktopImagePaths.length && lhDesktop) {
    const analysisDesktop = await analyzeWithLLM({
      openaiApiKey,
      anthropicApiKey,
      googleApiKey,
      model,
      language,
      url,
      imagePaths: desktopImagePaths,
      lighthouseSummary: [lhDesktop]
    });
    await writeJson(path.join(baseDir, 'analysis-desktop.json'), analysisDesktop);
    const desktopImages: Record<string, string> = {};
    if ((shots as any)['desktopAbove']) desktopImages['desktopAbove'] = (shots as any)['desktopAbove'];
    if ((shots as any)['desktopFull']) desktopImages['desktopFull'] = (shots as any)['desktopFull'];
    const mdDesktop = toMarkdown({
      url,
      analysis: analysisDesktop,
      lhScores: [lhDesktop],
      imageMap: desktopImages,
      variant: 'desktop'
    });
    await writeMarkdownReport(path.join(baseDir, 'analysis-desktop.md'), mdDesktop);
  }

  // Analyze mobile
  if (mobileImagePaths.length && lhMobile) {
    const analysisMobile = await analyzeWithLLM({
      openaiApiKey,
      anthropicApiKey,
      googleApiKey,
      model,
      language,
      url,
      imagePaths: mobileImagePaths,
      lighthouseSummary: [lhMobile]
    });
    await writeJson(path.join(baseDir, 'analysis-mobile.json'), analysisMobile);
    const mobileImages: Record<string, string> = {};
    if ((shots as any)['mobileAbove']) mobileImages['mobileAbove'] = (shots as any)['mobileAbove'];
    if ((shots as any)['mobileFull']) mobileImages['mobileFull'] = (shots as any)['mobileFull'];
    const mdMobile = toMarkdown({
      url,
      analysis: analysisMobile,
      lhScores: [lhMobile],
      imageMap: mobileImages,
      variant: 'mobile'
    });
    await writeMarkdownReport(path.join(baseDir, 'analysis-mobile.md'), mdMobile);
  }
  await writeJson(path.join(baseDir, 'meta.json'), { url, createdAt: new Date().toISOString() });
  await writeJson(path.join(baseDir, 'lighthouse-summary.json'), lh);

  console.log('Done.');
  console.log(`- Screenshots & reports written to: ${baseDir}`);
  console.log('  - analysis-desktop.md/json and analysis-mobile.md/json available when respective screenshots exist.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});




