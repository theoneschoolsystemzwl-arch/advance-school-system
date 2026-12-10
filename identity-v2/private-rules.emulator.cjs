'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc } = require('firebase/firestore');

async function main() {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !/^(?:127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST)) {
    throw new Error('Local Firestore rules emulator required');
  }
  const environment = await initializeTestEnvironment({
    projectId: 'demo-advance-spark',
    firestore: { rules: readFileSync(process.env.TOSS_RULES_PATH || 'firestore-owner.rules', 'utf8') }
  });
  try {
    const paths = [
      'tossIdentityV2Records/fixture', 'tossIdentityV2Numbers/EMP1',
      'tossIdentityV2Attempts/fixture', 'tossIdentityV2Runtime/master'
    ];
    const contexts = [
      environment.unauthenticatedContext(),
      environment.authenticatedContext('tP8gZ1zpK4bXmF7b51UaO0U4utB2'),
      environment.authenticatedContext('fixture-employee', { role: 'Admin' })
    ];
    for (const context of contexts) {
      for (const path of paths) {
        await assertFails(getDoc(doc(context.firestore(), path)));
        await assertFails(setDoc(doc(context.firestore(), path), { fixture: true }));
      }
    }
    assert.equal(contexts.length * paths.length * 2, 24);
    console.log('Verified 24 private V2 credential, session, number and runtime rule boundaries');
  } finally {
    await environment.cleanup();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
