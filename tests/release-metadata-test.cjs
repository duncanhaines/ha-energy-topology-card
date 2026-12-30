'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {releaseMetadata} = require('../scripts/release-metadata.cjs');

test('beta release tag and its own changelog notes', () => {
  const result = releaseMetadata('1.0.0-beta.1', '1.0.0-beta.1',
    '# Changelog\n\n## v1.0.0-beta.1\n\nFirst beta.\n\n- HACS\n\n## v0.9.0\nOlder notes.\n');
  assert.deepEqual(result, {tag:'v1.0.0-beta.1', prerelease:true, notes:'First beta.\n\n- HACS'});
});
test('stable releases are not marked as pre-releases', () => {
  assert.deepEqual(releaseMetadata('1.0.0', '1.0.0', '## v1.0.0\nReady.\n'),
    {tag:'v1.0.0', prerelease:false, notes:'Ready.'});
});
test('rejects wrong and invalid versions', () => {
  for (const version of ['v1.0.0', '1.0', '01.0.0', '1.0.0-beta.01', '1.0.0+build', '1.0.0\n']) {
    assert.throws(() => releaseMetadata(version, version, '## v'+version+'\nNotes.'));
  }
  assert.throws(() => releaseMetadata('1.0.1','1.0.0','## v1.0.1\nNotes.'));
});
test('requires unique, non-empty release notes', () => {
  for (const changelog of ['# Changelog', '## v1.0.0\n\n## v0.9.0\nOlder.', '## v1.0.0\nOne.\n## v1.0.0\nTwo.']) {
    assert.throws(() => releaseMetadata('1.0.0','1.0.0',changelog));
  }
});
