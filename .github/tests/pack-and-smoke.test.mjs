import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const script = fileURLToPath(new URL('../actions/pack-and-smoke/pack-and-smoke.sh', import.meta.url));
function fixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'flowtils-pack-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({
      name: 'flowtils-test-cli', version: '1.2.3', bin: { demo: 'cli.cjs' }, files: ['cli.cjs'],
    }));
    writeFileSync(join(dir, 'cli.cjs'), '#!/usr/bin/env node\nconsole.log("1.2.3 (fixture)");\n');
    chmodSync(join(dir, 'cli.cjs'), 0o755);
    writeFileSync(join(dir, 'LICENSE'), 'MIT\n');
    const run = (extra = {}) => spawnSync('bash', [script], {
      cwd: dir, encoding: 'utf8', timeout: 30000,
      env: {
        ...process.env, VERSION: '1.2.3', BINARY: 'demo', REQUIRED_FILES: 'package.json\nLICENSE\ncli.cjs',
        STABLE_NAME: 'demo.tgz', GITHUB_OUTPUT: join(dir, 'output'),
        npm_config_cache: join(dir, 'cache'), npm_config_offline: 'true', ...extra,
      },
    });
    fn({ dir, run });
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
}
test('packs and installs a consumer CLI without Flowtils files in its checkout', () => fixture(({ dir, run }) => {
  const result = run();
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.ok(existsSync(join(dir, 'demo.tgz')));
  const output = readFileSync(join(dir, 'output'), 'utf8');
  assert.match(output, /versioned=flowtils-test-cli-1\.2\.3\.tgz/);
  const tarball = output.match(/^tarball=(.+)$/m)[1];
  assert.equal(realpathSync(tarball), realpathSync(join(dir, 'demo.tgz')));
}));
test('rejects a package with missing required files', () => fixture(({ run }) => {
  const result = run({ REQUIRED_FILES: 'missing.js' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /missing from tarball/);
}));
test('rejects a version mismatch and unsafe executable names', () => fixture(({ run }) => {
  assert.notEqual(run({ VERSION: '9.9.9' }).status, 0);
  assert.equal(run({ BINARY: '../demo' }).status, 2);
}));
