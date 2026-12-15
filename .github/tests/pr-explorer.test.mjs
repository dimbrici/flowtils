import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gitEnv } from './git-env.mjs';

const script = fileURLToPath(new URL('../scripts/pr-explorer.sh', import.meta.url));

function git(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: gitEnv() });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

// A pages checkout with one commit, and a source folder holding the explorer page.
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'flowtils-pr-explorer-'));
  const pages = join(root, 'pages');
  const source = join(root, 'source');
  mkdirSync(pages);
  mkdirSync(source);
  git(pages, 'init', '-q', '-b', 'gh-pages');
  git(pages, 'config', 'user.name', 'pages-bot');
  git(pages, 'config', 'user.email', 'pages-bot@example.invalid');
  writeFileSync(join(pages, '.nojekyll'), '');
  git(pages, 'add', '-A');
  git(pages, 'commit', '-q', '-m', 'chore: start');
  writeFileSync(join(source, 'index.html'), '<h1>first</h1>');
  const run = (...args) => spawnSync(script, args, { encoding: 'utf8', env: gitEnv() });
  const commits = () => Number(git(pages, 'rev-list', '--count', 'HEAD'));
  return { root, pages, source, run, commits };
}

test('publish copies the page to pr-<number>/ and commits it', () => {
  const { root, pages, source, run, commits } = fixture();
  try {
    writeFileSync(join(source, 'extra.css'), 'body{}');
    const result = run('publish', pages, source, '7');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(join(pages, 'pr-7/index.html'), 'utf8'), '<h1>first</h1>');
    assert.ok(existsSync(join(pages, 'pr-7/extra.css')));
    assert.equal(commits(), 2);
    assert.match(git(pages, 'log', '-1', '--format=%s'), /^chore: publish the explorer for pull request 7$/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('publish replaces the folder and skips the commit when nothing changed', () => {
  const { root, pages, source, run, commits } = fixture();
  try {
    run('publish', pages, source, '7');
    run('publish', pages, source, '7');
    assert.equal(commits(), 2);
    writeFileSync(join(source, 'index.html'), '<h1>second</h1>');
    rmSync(join(source, 'extra.css'), { force: true });
    run('publish', pages, source, '7');
    assert.equal(commits(), 3);
    assert.equal(readFileSync(join(pages, 'pr-7/index.html'), 'utf8'), '<h1>second</h1>');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('publish does nothing when the pull request has no page', () => {
  const { root, pages, source, run, commits } = fixture();
  try {
    rmSync(join(source, 'index.html'));
    const result = run('publish', pages, source, '7');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /nothing to publish/);
    assert.equal(commits(), 1);
    assert.equal(existsSync(join(pages, 'pr-7')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('remove deletes only that pull request and is safe to repeat', () => {
  const { root, pages, source, run, commits } = fixture();
  try {
    run('publish', pages, source, '7');
    run('publish', pages, source, '70');
    assert.equal(commits(), 3);
    assert.equal(run('remove', pages, '7').status, 0);
    assert.equal(existsSync(join(pages, 'pr-7')), false);
    assert.ok(existsSync(join(pages, 'pr-70/index.html')));
    assert.equal(commits(), 4);
    assert.equal(run('remove', pages, '7').status, 0);
    assert.equal(commits(), 4);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('refuses a pull request number that is not digits', () => {
  const { root, pages, source, run, commits } = fixture();
  try {
    for (const pr of ['', '7/../x', '../7', 'seven', '-1', '7 8']) {
      assert.equal(run('publish', pages, source, pr).status, 2, pr);
      assert.equal(run('remove', pages, pr).status, 2, pr);
    }
    assert.equal(commits(), 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('refuses unknown modes and missing arguments', () => {
  const { root, pages, run } = fixture();
  try {
    assert.equal(run().status, 2);
    assert.equal(run('publish', pages).status, 2);
    assert.equal(run('delete', pages, '7').status, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
