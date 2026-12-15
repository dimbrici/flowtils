import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
const require = createRequire(import.meta.url);
const update = require('../actions/update-version-tags/update-version-tags.cjs');

function harness({ existing = false, annotated = false, status = 'ahead', error } = {}) {
  const mutations = [];
  const repo = { owner: 'example', repo: 'consumer' };
  const github = { rest: {
    git: {
      async getRef({ ref, ...actualRepo }) {
        assert.deepEqual(actualRepo, repo);
        if (error) throw error;
        if (ref === 'tags/v1.2.3') {
          return { data: { object: { type: annotated ? 'tag' : 'commit', sha: annotated ? 'annotation' : 'release' } } };
        }
        if (existing) return { data: { object: { type: 'commit', sha: 'old' } } };
        throw Object.assign(new Error('missing'), { status: 404 });
      },
      async getTag() { return { data: { object: { type: 'commit', sha: 'release' } } }; },
      async createRef(params) { mutations.push(['create', params]); },
      async updateRef(params) { mutations.push(['update', params]); },
    },
    repos: {
      async compareCommitsWithBasehead() { return { data: { status } }; },
    },
  } };
  const run = (tag = 'v1.2.3') => update({ github, context: { repo }, core: { info() {} }, tag });
  return { run, mutations, repo };
}
test('creates major and minor aliases at the immutable release commit', async () => {
  const { run, mutations, repo } = harness();
  await run();
  assert.deepEqual(mutations, [
    ['create', { ...repo, ref: 'refs/tags/v1', sha: 'release' }],
    ['create', { ...repo, ref: 'refs/tags/v1.2', sha: 'release' }],
  ]);
});
test('peels annotated release tags and moves existing aliases', async () => {
  const { run, mutations } = harness({ existing: true, annotated: true });
  await run();
  assert.deepEqual(mutations.map(([kind, p]) => [kind, p.ref, p.sha, p.force]), [
    ['update', 'tags/v1', 'release', true],
    ['update', 'tags/v1.2', 'release', true],
  ]);
});
test('refuses backwards and diverged moves', async () => {
  for (const status of ['behind', 'diverged']) {
    const { run, mutations } = harness({ existing: true, status });
    await assert.rejects(run, /refusing to move/);
    assert.deepEqual(mutations, []);
  }
});
test('invalid and prerelease tags never publish aliases', async () => {
  const { run, mutations } = harness();
  for (const tag of ['main', 'v01.2.3', 'v1.2.3-beta.1', 'v1.2', '1.2.3']) {
    await assert.rejects(() => run(tag), /stable release tag/);
  }
  assert.deepEqual(mutations, []);
});
test('permission failures propagate rather than being treated as missing refs', async () => {
  const error = Object.assign(new Error('forbidden'), { status: 403 });
  await assert.rejects(harness({ error }).run, /forbidden/);
});
