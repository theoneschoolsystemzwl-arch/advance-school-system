'use strict';

const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { validateArtifact } = require('./deploy-master-backend.cjs');

const project = 'advance-school-system-zwl-2026';
const owner = 'tP8gZ1zpK4bXmF7b51UaO0U4utB2';

test('Master runtime deployment requires the exact reviewed Master-only artifact and Owner project', () => {
  const directory = mkdtempSync(join(tmpdir(), 'toss-master-artifact-'));
  const previousSha = process.env.GITHUB_SHA;
  process.env.GITHUB_SHA = 'a'.repeat(40);
  function fixture(release = {}, config = {}, ownerUid = owner) {
    const info = { edition: 'master', schoolId: 'MASTER', masterOnly: true, version: process.env.GITHUB_SHA, ...release };
    writeFileSync(join(directory, 'release-version.json'), JSON.stringify(info));
    writeFileSync(join(directory, 'index.html'), '<script type="application/json" id="advance-installed-release">' +
      JSON.stringify(info) + '</script>');
    writeFileSync(join(directory, 'bootstrap.js'), "const OWNER_UID='" + ownerUid + "';\nconst config=" +
      JSON.stringify({ projectId: project, authDomain: project + '.firebaseapp.com', ...config }) + ';');
  }
  try {
    fixture();
    assert.doesNotThrow(() => validateArtifact(directory));
    for (const foreignRelease of [
      { masterOnly: false }, { edition: 'school', schoolId: 'S01' },
      { version: 'b'.repeat(40) }, { version: '<invalid>' }
    ]) {
      fixture(foreignRelease);
      assert.throws(() => validateArtifact(directory), /does not match/);
    }
    fixture({}, { projectId: 'toss-school-one' });
    assert.throws(() => validateArtifact(directory), /does not match/);
    fixture({}, {}, 'different-owner');
    assert.throws(() => validateArtifact(directory), /does not match/);
  } finally {
    if (previousSha === undefined) delete process.env.GITHUB_SHA;
    else process.env.GITHUB_SHA = previousSha;
    rmSync(directory, { recursive: true, force: true });
  }
});
