import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolves the EduSphere repository root regardless of whether modules execute
 * via `tsx` from `<root>/` or `<root>/server/`, or from the compiled production
 * bundle at `<root>/dist/server.mjs`.
 */
export function resolveProjectRoot(fromDir: string): string {
  let cursor = path.resolve(fromDir);
  for (let depth = 0; depth < 6; depth += 1) {
    if (fs.existsSync(path.join(cursor, 'package.json'))) {
      return cursor;
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      break;
    }
    cursor = parent;
  }

  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'package.json'))) {
    return cwd;
  }

  return cwd;
}
