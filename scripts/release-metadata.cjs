// Generate release metadata from a validated version and its changelog section.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

function releaseMetadata(requested, packageVersion, changelog) {
  const match = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(requested);
  assert(typeof requested === 'string' && match && match[0] === requested && !match[1]?.split('.').some(part => /^0\d+$/.test(part)), 'Use a valid version without the leading v or build metadata');
  assert.equal(requested, packageVersion, 'Requested release version must match package.json');
  const tag = 'v' + requested;
  const lines = changelog.split(/\r?\n/);
  const sections = lines.map((line, index) => line.trim() === '## ' + tag ? index : -1).filter(index => index >= 0);
  assert.equal(sections.length, 1, 'Changelog must contain one exact heading for ' + tag);
  const start = sections[0] + 1;
  const next = lines.findIndex((line, index) => index >= start && /^## /.test(line));
  const notes = lines.slice(start, next < 0 ? lines.length : next).join('\n').trim();
  assert(notes, 'Release notes must not be empty');
  return {tag, prerelease: !!match[1], notes};
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const pkg = require('../package.json');
  const metadata = releaseMetadata(process.argv[2], pkg.version, fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'));
  if (process.env.GITHUB_OUTPUT) {
    const delimiter = 'notes-' + randomUUID();
    assert(!metadata.notes.split('\n').includes(delimiter));
    fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tag=' + metadata.tag + '\nprerelease=' + metadata.prerelease + '\nnotes<<' + delimiter + '\n' + metadata.notes + '\n' + delimiter + '\n');
  } else console.log(JSON.stringify(metadata, null, 2));
}
module.exports = {releaseMetadata};
