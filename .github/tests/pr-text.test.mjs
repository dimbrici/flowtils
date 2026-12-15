import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
const action = fileURLToPath(new URL('../actions/pr-text/', import.meta.url));
function check(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'flowtils-pr-'));
  try {
    writeFileSync(join(dir, 'event.json'), JSON.stringify({
      repository: { full_name: 'example/consumer' }, pull_request: { number: 42 },
    }));
    writeFileSync(join(dir, 'metadata.json'), JSON.stringify({
      title: 'feat: add a workflow', body: 'A clean description.', head: { ref: 'feat/workflows' },
      commits: 1 + (overrides.pages || []).flat().length,
      ...overrides.metadata,
    }));
    const commit = {
      commit: {
        message: 'feat: add a workflow', author: { name: 'Test Human', email: 'test@example.com' },
        committer: { name: 'Test Human', email: 'test@example.com' }, ...overrides.commit,
      },
    };
    writeFileSync(join(dir, 'commits.json'), JSON.stringify([[commit], ...(overrides.pages || [])]));
    writeFileSync(join(dir, 'gh'), '#!/bin/sh\ncase "$*" in\n  *commits*) cat "$FIXTURE/commits.json";;\n  *) cat "$FIXTURE/metadata.json";;\nesac\n');
    chmodSync(join(dir, 'gh'), 0o755);
    return spawnSync('bash', [join(action, 'check-pr.sh')], {
      cwd: dir, encoding: 'utf8',
      env: {
        ...process.env, PATH: dir + delimiter + process.env.PATH, ACTION_PATH: action,
        FIXTURE: dir, GITHUB_EVENT_PATH: join(dir, 'event.json'),
        CHECK_AUTHORSHIP: 'true', CHECK_COMMIT_MESSAGES: 'true', ...overrides.env,
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
test('checks fork metadata without a checkout of the consumer or its scripts', () => {
  const result = check();
  assert.equal(result.status, 0, result.stderr);
});
test('rejects codex branch prefixes and nonconventional titles', () => {
  assert.equal(check({ metadata: { head: { ref: 'codex/workflows' } } }).status, 1);
  assert.equal(check({ metadata: { title: 'Add a workflow' } }).status, 1);
});
test('rejects invalid commit messages and AI authors in later API pages', () => {
  assert.equal(check({ commit: { message: 'add a workflow' } }).status, 1);
  const commit = {
    commit: {
      message: 'fix: follow up',
      author: { name: 'Codex', email: 'agent@example.com' },
      committer: { name: 'Test Human', email: 'test@example.com' },
    },
  };
  assert.equal(check({ pages: [[commit]] }).status, 1);
});
test('allows authorship checks and individual commit convention checks to be disabled', () => {
  const result = check({
    commit: { message: 'a legacy commit', author: { name: 'Codex', email: 'agent@example.com' } },
    env: { CHECK_AUTHORSHIP: 'false', CHECK_COMMIT_MESSAGES: 'false' },
  });
  assert.equal(result.status, 0, result.stderr);
});
test('fails closed when the API does not return the full commit list', () => {
  const result = check({ metadata: { commits: 251 } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /cannot validate all 251 commits/);
});
