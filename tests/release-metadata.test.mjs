import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the lockfile, Android launcher and campaign clients share the release identity', async () => {
  const [manifest, project, browser, nativePage, packageJson, lockJson, presets] = await Promise.all([
    read('android/AndroidManifest.xml'),
    read('native3d/project.godot'),
    read('web/index.html'),
    read('web/campaign-native.html'),
    read('package.json'),
    read('package-lock.json'),
    read('native3d/export_presets.cfg'),
  ]);
  const displayName = '三国小城志';
  const metadata = JSON.parse(packageJson);
  const lock = JSON.parse(lockJson);
  const packageId = 'cn.chuanling.bingzhi';

  assert.equal(metadata.name, 'sanguo-xiaocheng-zhi');
  for (const entry of [lock, lock.packages['']]) {
    assert.equal(entry.name, metadata.name);
    assert.equal(entry.version, metadata.version);
  }
  assert.ok(manifest.includes(`package="${packageId}"`));
  assert.ok(manifest.includes(`android:versionName="${metadata.version}"`));
  const versionCode = manifest.match(/android:versionCode="(\d+)"/)?.[1];
  assert.ok(Number(versionCode) > 0, 'Android must declare a positive version code');
  const application = manifest.match(/<application\b[^>]*>/)?.[0];
  assert.ok(application?.includes(`android:label="${displayName}"`));
  const launcher = manifest.match(/<activity-alias\b[^>]*>[\s\S]*?android\.intent\.category\.LAUNCHER[\s\S]*?<\/activity-alias>/)?.[0];
  assert.ok(launcher?.includes('android:name=".GameActivity"'));
  assert.ok(launcher.includes('android:targetActivity="com.godot.game.GodotApp"'));

  // Match by preset name because the project also ships a separate historical field trial.
  const sections = presets.split(/(?=^\[preset\.)/m).map(section => section.split(/\r?\n/));
  const campaign = sections.find(lines => lines.includes('name="Android Campaign Scene"'));
  assert.ok(campaign, 'Missing Android campaign preset');
  const options = sections.find(lines => lines[0] === campaign[0].replace(']', '.options]'));
  assert.ok(options, 'Missing Android campaign export options');
  for (const line of [
    `version/code=${versionCode}`,
    `version/name="${metadata.version}"`,
    `package/name="${displayName}"`,
    `package/unique_name="${packageId}"`,
  ]) assert.ok(options.includes(line), `Campaign export must declare ${line}`);
  assert.ok(project.split(/\r?\n/).includes(`config/name="${displayName}"`));
  assert.ok(project.split(/\r?\n/).includes(`config/version="${metadata.version}"`));
  for (const page of [browser, nativePage]) {
    assert.ok(page.includes(`<title>${displayName}`));
  }
});
