import fs from 'fs';
import path from 'path';

export async function ensureDir(dir: string) {
  await fs.promises.mkdir(dir, { recursive: true });
}

export async function writeJson(filePath: string, data: unknown) {
  await ensureDir(path.dirname(filePath));
  await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
}

export async function writeText(filePath: string, text: string) {
  await ensureDir(path.dirname(filePath));
  await fs.promises.writeFile(filePath, text, 'utf8');
}

export function timestampDir(base = 'reports') {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  return path.join(base, ts);
}





