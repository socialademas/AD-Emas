import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
        const candidate = resolve(parentDir, `${specifier}${ext}`);
        if (existsSync(candidate) && (candidate.endsWith('.ts') || candidate.endsWith('.tsx'))) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
