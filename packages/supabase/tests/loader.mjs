import { existsSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const sharedEntry = resolvePath(
  dirname(fileURLToPath(import.meta.url)),
  '../../shared/src/index.ts',
);

/**
 * Resolves extensionless relative TypeScript imports and the workspace
 * `@agriconnect/shared` package for Node's native type-stripping test runner.
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@agriconnect/shared') {
    return { url: pathToFileURL(sharedEntry).href, shortCircuit: true };
  }
  const hasExtension = /\.(?:[cm]?[jt]sx?|json)$/i.test(specifier);
  if (specifier.startsWith('.') && !hasExtension && context.parentURL) {
    const parentDir = dirname(fileURLToPath(context.parentURL));
    for (const suffix of ['.ts', '/index.ts']) {
      const candidate = resolvePath(parentDir, `${specifier}${suffix}`);
      if (existsSync(candidate)) {
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}
