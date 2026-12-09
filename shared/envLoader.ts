import fs from 'node:fs';
import path from 'node:path';

function parseEnvLine(rawLine: string): { key: string; value: string } | null {
  const trimmed = rawLine.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
  const eqIdx = withoutExport.indexOf('=');
  if (eqIdx <= 0) return null;

  const key = withoutExport.slice(0, eqIdx).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return null;

  let val = withoutExport.slice(eqIdx + 1).trim();
  if (
    (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
    (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
  ) {
    val = val.slice(1, -1);
  }
  return { key, value: val };
}

/**
 * Loads `.env` and `.env.local` files from candidate directories into `process.env`.
 * Pre-existing environment variables are never overwritten, while `.env.local` overrides `.env`
 * loaded during the same call.
 */
export function loadLocalEnvFiles(dirs: string[]): string[] {
  const loadedFiles: string[] = [];
  const preExistingKeys = new Set(Object.keys(process.env));
  const seenDirs = new Set<string>();

  for (const dir of dirs) {
    if (!dir) continue;
    const resolvedDir = path.resolve(dir);
    if (seenDirs.has(resolvedDir)) continue;
    seenDirs.add(resolvedDir);

    if (!fs.existsSync(resolvedDir)) continue;

    for (const filename of ['.env', '.env.local']) {
      const filePath = path.join(resolvedDir, filename);
      if (!fs.existsSync(filePath)) continue;
      let content = '';
      try {
        content = fs.readFileSync(filePath, 'utf-8');
      } catch {
        continue;
      }
      loadedFiles.push(filePath);
      for (const line of content.split(/\r?\n/)) {
        const parsed = parseEnvLine(line);
        if (!parsed) continue;
        if (preExistingKeys.has(parsed.key)) continue;
        process.env[parsed.key] = parsed.value;
      }
    }
  }

  return loadedFiles;
}
