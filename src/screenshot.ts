import { chromium, devices } from 'playwright';
import path from 'path';
import { ensureDir } from './utils/fs';

export type ScreenshotOptions = {
  url: string;
  outDir: string;
  waitAfterLoadMs?: number;
  fullPage?: boolean;
  mobile?: boolean;
  desktop?: boolean;
  scrollBeforeShot?: boolean;
  hideSelectors?: string[];
  clickSelectors?: string[];
};

async function safeHide(page: any, selectors: string[]) {
  for (const sel of selectors) {
    try {
      await page.locator(sel).evaluateAll((els: HTMLElement[]) => {
        els.forEach(el => (el.style.visibility = 'hidden'));
      });
    } catch {}
  }
}

async function safeClick(page: any, selectors: string[]) {
  for (const sel of selectors) {
    try {
      const el = page.locator(sel);
      if (await el.first().isVisible()) {
        await el.first().click({ timeout: 2000 });
      }
    } catch {}
  }
}

async function doScroll(page: any) {
  await page.evaluate(async () => {
    await new Promise<void>(resolve => {
      let total = 0;
      const distance = 800;
      const timer = setInterval(() => {
        const { scrollHeight } = document.documentElement;
        window.scrollBy(0, distance);
        total += distance;
        if (total >= scrollHeight - window.innerHeight - 50) {
          clearInterval(timer);
          resolve();
        }
      }, 200);
    });
  });
}

export async function captureScreenshots(opts: ScreenshotOptions) {
  const {
    url,
    outDir,
    waitAfterLoadMs = 1000,
    fullPage = true,
    mobile = true,
    desktop = true,
    scrollBeforeShot = true,
    hideSelectors = [],
    clickSelectors = []
  } = opts;

  await ensureDir(outDir);

  const browser = await chromium.launch({ headless: true });
  const results: Record<string, string> = {};

  try {
    if (desktop) {
      const context = await browser.newContext({
        viewport: { width: 1366, height: 768 }
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
      await safeClick(page, clickSelectors);
      await safeHide(page, hideSelectors);
      if (waitAfterLoadMs) await page.waitForTimeout(waitAfterLoadMs);
      if (scrollBeforeShot) await doScroll(page);

      const aboveFold = path.join(outDir, 'desktop-above-the-fold.png');
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.screenshot({ path: aboveFold, fullPage: false });
      results['desktopAbove'] = aboveFold;

      const full = path.join(outDir, 'desktop-full.png');
      await page.screenshot({ path: full, fullPage });
      results['desktopFull'] = full;

      await context.close();
    }

    if (mobile) {
      const iPhone = devices['iPhone 14'];
      const context = await browser.newContext({
        ...iPhone
      });
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
      await safeClick(page, clickSelectors);
      await safeHide(page, hideSelectors);
      if (waitAfterLoadMs) await page.waitForTimeout(waitAfterLoadMs);

      const aboveFold = path.join(outDir, 'mobile-above-the-fold.png');
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: aboveFold, fullPage: false });
      results['mobileAbove'] = aboveFold;

      const full = path.join(outDir, 'mobile-full.png');
      await page.screenshot({ path: full, fullPage });
      results['mobileFull'] = full;

      await context.close();
    }
  } finally {
    await browser.close();
  }

  return results;
}





