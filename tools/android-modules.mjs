import {readFile, realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {init, parse} from 'es-module-lexer';

// Walk the same relative ES imports the offline WebView resolves at runtime.
export async function offlineModules(directory, entries) {
  await init;
  const root = await realpath(directory);
  const modules = new Set();

  async function visit(importer, specifier) {
    if (!specifier || !/^\.\.?\//.test(specifier) || /[?#%\\]/.test(specifier)) {
      throw new Error(`Expected a local module path in ${importer}: ${specifier ?? 'nonliteral import'}`);
    }
    const absolute = path.resolve(root, path.dirname(importer), specifier);
    const relative = path.relative(root, absolute);
    if (relative.startsWith('..' + path.sep) || !/\.m?js$/.test(relative)) {
      throw new Error(`Invalid offline module in ${importer}: ${specifier}`);
    }
    if (modules.has(relative)) return;
    if (await realpath(absolute) !== absolute) throw new Error(`Symlinked offline module: ${relative}`);
    modules.add(relative);
    const [imports] = parse(await readFile(absolute, 'utf8'), relative);
    for (const item of imports) {
      if (item.type === 'import-meta') continue;
      if (item.glob) throw new Error(`Computed offline import in ${relative}`);
      await visit(relative, item.specifier);
    }
  }

  for (const entry of entries) await visit('campaign-native.html', entry);
  return [...modules].map(file => file.split(path.sep).join('/')).sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const files = await offlineModules(process.argv[2], process.argv.slice(3));
  process.stdout.write(JSON.stringify(files));
}
