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
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const language = process.env.LANGUAGE || 'en';

  if (!openaiApiKey) {
    console.error('Missing OPENAI_API_KEY in environment. Create a .env file.');
    process.exit(1);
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

  const imagePaths = ['desktopAbove', 'mobileAbove']
    .map(k => (shots as any)[k])
    .filter(Boolean);
  const analysis = await analyzeWithLLM({
    openaiApiKey,
    model,
    language,
    url,
    imagePaths,
    lighthouseSummary: lh
  });

  await writeJson(path.join(baseDir, 'analysis.json'), analysis);
  await writeJson(path.join(baseDir, 'meta.json'), { url, createdAt: new Date().toISOString() });
  await writeJson(path.join(baseDir, 'lighthouse-summary.json'), lh);

  const md = toMarkdown({
    url,
    analysis,
    lhScores: lh,
    imageMap: shots
  });
  await writeMarkdownReport(path.join(baseDir, 'analysis.md'), md);

  console.log('Done.');
  console.log(`- Screenshots & reports written to: ${baseDir}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});




