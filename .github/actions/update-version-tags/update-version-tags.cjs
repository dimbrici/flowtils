'use strict';

module.exports = async function updateVersionTags({ github, context, core, tag }) {
  const match = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(tag);
  if (!match) throw new Error('expected a stable release tag: vX.Y.Z');
  const repo = context.repo;
  const { data: source } = await github.rest.git.getRef({ ...repo, ref: 'tags/' + tag });
  let object = source.object;
  while (object.type === 'tag') {
    const { data } = await github.rest.git.getTag({ ...repo, tag_sha: object.sha });
    object = data.object;
  }
  if (object.type !== 'commit') throw new Error('release tag must resolve to a commit');
  for (const alias of ['v' + match[1], 'v' + match[1] + '.' + match[2]]) {
    let existing;
    try {
      existing = await github.rest.git.getRef({ ...repo, ref: 'tags/' + alias });
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    if (existing) {
      const { data } = await github.rest.repos.compareCommitsWithBasehead({
        ...repo, basehead: alias + '...' + tag,
      });
      if (!['ahead', 'identical'].includes(data.status)) {
        throw new Error('refusing to move ' + alias + ' backwards or across diverged history');
      }
      await github.rest.git.updateRef({
        ...repo, ref: 'tags/' + alias, sha: object.sha, force: true,
      });
    } else {
      await github.rest.git.createRef({
        ...repo, ref: 'refs/tags/' + alias, sha: object.sha,
      });
    }
    core.info(alias + ' -> ' + tag);
  }
};
