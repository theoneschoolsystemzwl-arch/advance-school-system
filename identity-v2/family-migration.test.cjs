'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { legacyFamily } = require('./family-migration.cjs');

function workspace() {
  return { revision: 7, sha256: 'fictional-hash', snapshot: { academic: {
    familyRegistry: {
      parents: { AC1: { number: 'AC1', name: 'Family One' }, AC2: { number: 'AC2', name: 'Family Two' } },
      students: {
        ST3: { ad: 'ST3', name: 'Older student', account: 'AC1' },
        ST1: { ad: 'ST1', name: 'First student', account: 'AC1' },
        ST2: { ad: 'ST2', name: 'Other student', account: 'AC2' }
      }
    },
    sessions: [
      { familyEnrollments: { ST1: { account: 'AC1' }, ST2: { account: 'AC2' } } },
      { familyEnrollments: { ST3: { account: 'AC1' } } }
    ]
  } } };
}

test('migration previews the complete project roster with a revision-bound digest', () => {
  const fixture = workspace();
  const plan = legacyFamily(fixture, 'AC1');
  assert.deepEqual(plan.students.map(student => student.id), ['ST1', 'ST3']);
  assert.equal(plan.name, 'Family One');
  assert.notEqual(plan.digest, legacyFamily({ ...fixture, revision: 8 }, 'AC1').digest);
  assert.notEqual(plan.digest, legacyFamily(fixture, 'AC2').digest);
});

test('migration rejects unverified student references and malformed records', () => {
  const fixture = workspace();
  fixture.snapshot.academic.sessions[0].familyEnrollments.ST1.account = 'AC2';
  assert.equal(legacyFamily(fixture, 'AC1'), null);
  const missing = workspace();
  delete missing.snapshot.academic.familyRegistry.students.ST3;
  assert.equal(legacyFamily(missing, 'AC1'), null);
  assert.equal(legacyFamily(workspace(), 'AC0'), null);
});
