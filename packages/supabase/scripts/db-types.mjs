import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(packageDir, '../..');
const outFile = resolve(packageDir, 'src/database.generated.ts');
const cliPath = resolve(repoRoot, 'node_modules/supabase/dist/supabase.js');

/**
 * Builds Supabase CLI arguments for type generation. Uses SUPABASE_DB_URL or
 * SUPABASE_PROJECT_ID when provided, otherwise targets the local stack.
 */
function buildArgs() {
  const args = ['gen', 'types', 'typescript', '--schema', 'public'];
  if (process.env.SUPABASE_DB_URL) {
    args.push('--db-url', process.env.SUPABASE_DB_URL);
  } else if (process.env.SUPABASE_PROJECT_ID) {
    args.push('--project-id', process.env.SUPABASE_PROJECT_ID);
  } else {
    args.push('--local');
  }
  return args;
}

/** Generates database types into a separate file so the curated schema types stay intact. */
function main() {
  const result = spawnSync(process.execPath, [cliPath, ...buildArgs()], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || 'Failed to generate database types\n');
    process.exit(result.status ?? 1);
  }
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, result.stdout, 'utf8');
  console.log(`Wrote ${outFile}`);
}

main();
