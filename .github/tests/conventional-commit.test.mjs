import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const script = fileURLToPath(new URL('../scripts/check-conventional-commit.sh', import.meta.url));
test('Conventional Commits accept scopes, breaking changes, and multiline messages', () => {
  for (const message of ['feat: publish actions', 'fix(ci)!: change an input', 'docs: explain usage\n\nBody.']) {
    const result = spawnSync(script, ['--text', message], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
});
test('Conventional Commits reject missing types, subjects, and unsupported types', () => {
  for (const message of ['', 'add actions', 'feature: actions', 'feat: ', 'fix:  ']) {
    assert.equal(spawnSync(script, ['--text', message]).status, 1, message);
  }
});
