import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {offlineModules} from '../tools/android-modules.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'sanguo-offline-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  return root;
}

test('offline APK follows nested imports, re-exports and literal lazy modules', async t => {
  const root = await fixture(t);
  await mkdir(path.join(root, 'domain'));
  await writeFile(path.join(root, 'app.js'), `export * from './domain/battle.js'; import('./report.js');`);
  await writeFile(path.join(root, 'domain/battle.js'), `import '../app.js';`);
  await writeFile(path.join(root, 'report.js'), `export const url = import.meta.url;`);
  await writeFile(path.join(root, 'browser-only.js'), `import './not-packaged.js';`);
  assert.deepEqual(await offlineModules(root, ['./app.js']), ['app.js', 'domain/battle.js', 'report.js']);
});

test('offline APK rejects missing, external, variable and escaping module imports', async t => {
  const root = await fixture(t);
  for (const source of [`import './missing.js'`, `import 'https://example.invalid/remote.js'`,
    `import(window.module)`, `import '../outside.js'`]) {
    await writeFile(path.join(root, 'app.js'), source);
    await assert.rejects(offlineModules(root, ['./app.js']));
  }
});
