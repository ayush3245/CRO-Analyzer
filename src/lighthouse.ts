import lighthouse from 'lighthouse';
import { launch as launchChrome } from 'chrome-launcher';
import { chromium } from 'playwright';
import os from 'os';
import fs from 'fs';
import path from 'path';
import { writeJson } from './utils/fs';

export type LHResultSummary = {
  formFactor: 'mobile' | 'desktop';
  scores: {
    performance?: number;
    accessibility?: number;
    seo?: number;
    bestPractices?: number;
    pwa?: number;
  };
  url: string;
};

async function runLH(url: string, formFactor: 'mobile' | 'desktop') {
  const chromeExecutablePath = chromium.executablePath();
  const userDataDir = path.join(
    os.tmpdir(),
    `lh-user-data-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
  fs.mkdirSync(userDataDir, { recursive: true });
  const chrome = await launchChrome({
    chromeFlags: ['--headless', '--no-sandbox', `--user-data-dir=${userDataDir}`],
    chromePath: chromeExecutablePath
  });
  const opts = {
    logLevel: 'error' as const,
    output: 'json' as const,
    port: chrome.port
  };
  const config = {
    extends: 'lighthouse:default',
    settings: {
      formFactor,
      screenEmulation: formFactor === 'mobile'
        ? { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false }
        : { mobile: false, width: 1366, height: 768, deviceScaleFactor: 1, disabled: false },
      emulatedUserAgent: formFactor === 'mobile' ? 'mobile' : 'desktop',
      onlyCategories: ['performance', 'accessibility', 'seo', 'best-practices'],
      throttlingMethod: 'provided',       // disable simulated throttling for stability
      maxWaitForLoad: 120000              // increase timeout to 120s
    }
  };

  try {
    const runnerResult = await lighthouse(url, opts, config as any);
    return { runnerResult, chrome, userDataDir };
  } catch (e) {
    try { await chrome.kill(); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    throw e;
  }
}

export async function runLighthouseReports(url: string, outDir: string) {
  const summaries: LHResultSummary[] = [];

  for (const formFactor of ['mobile', 'desktop'] as const) {
    const { runnerResult, chrome, userDataDir } = await runLH(url, formFactor);
    try {
      const reportJson = runnerResult!.report as unknown as string;
      const parsed = JSON.parse(reportJson);

      const file = path.join(outDir, `lighthouse-${formFactor}.json`);
      await writeJson(file, parsed);

      const categories = parsed.categories || {};
      const scores = {
        performance: categories.performance?.score,
        accessibility: categories.accessibility?.score,
        seo: categories.seo?.score,
        bestPractices: categories['best-practices']?.score,
        pwa: categories.pwa?.score
      };

      summaries.push({
        formFactor,
        scores,
        url: parsed.requestedUrl || url
      });
    } finally {
      try { await chrome.kill(); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    }
  }

  return summaries;
}





