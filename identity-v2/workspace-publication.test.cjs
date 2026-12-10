'use strict';

const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const { test } = require('node:test');
const { publishAttendanceWorkspace } = require('./school-attendance.cjs');

function fixture() {
  const stored = new Map();
  const writes = [];
  let maximumChunkRequest = 0;
  let active = 0;
  let maximumActive = 0;
  let transactions = 0;
  let chunkFailure = false;
  const firestore = {
    async runTransaction(operation) {
      transactions++;
      active++;
      maximumActive = Math.max(active, maximumActive);
      const pending = [];
      try {
        await operation({
          get: async ref => {
            await new Promise(resolve => setImmediate(resolve));
            return { exists: stored.has(ref.id), data: () => stored.get(ref.id) };
          },
          create: (ref, value) => pending.push({ ref, value })
        });
        if (chunkFailure) throw new Error('Synthetic chunk write failed');
        for (const { ref, value } of pending) {
          const size = Buffer.byteLength(JSON.stringify(value));
          maximumChunkRequest = Math.max(maximumChunkRequest, size);
          assert(size < 900000, 'Each chunk must fit in a single Firestore document');
          assert(!stored.has(ref.id), 'Existing immutable chunks must be reused');
          stored.set(ref.id, value);
          writes.push(ref.id);
        }
      } finally {
        active--;
      }
    }
  };
  const root = {
    firestore,
    collection: name => {
      assert.equal(name, 'chunks');
      return { doc: id => ({ id }) };
    }
  };
  const publications = [];
  const outer = {
    set: (ref, value) => {
      assert.equal(ref, root);
      assert(Buffer.byteLength(JSON.stringify(value)) < 700100);
      publications.push(value);
    },
    create: () => assert.fail('Chunks must be prepared outside the manifest transaction'),
    getAll: () => assert.fail('The manifest transaction must not lock unpublished chunks')
  };
  return { root, outer, stored, writes, publications,
    failChunks: value => { chunkFailure = value; },
    stats: () => ({ maximumChunkRequest, maximumActive, active, transactions }) };
}

test('workspace larger than 10 MiB publishes bounded immutable chunks and a revision manifest', async () => {
  const data = fixture();
  const snapshot = { school: { theme: 'retained-theme' },
    academic: { fixtureRecord: randomBytes(9 * 1024 * 1024).toString('base64') } };
  const serialized = JSON.stringify(snapshot);
  assert(Buffer.byteLength(serialized) > 10 * 1024 * 1024);
  const updatedAt = new Date('2026-12-10T12:00:00Z');
  await publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 41 }, updatedAt);

  assert.equal(data.publications.length, 1);
  const manifest = data.publications[0];
  assert.equal(manifest.revision, 42);
  assert.equal(manifest.format, 3);
  assert.equal(manifest.updatedAt, updatedAt);
  assert.equal(manifest.chunkIds.map(id => data.stored.get(id).content).join(''), serialized);
  assert(data.stats().maximumActive <= 8);
  assert(data.stats().maximumChunkRequest < 900000);
  assert(data.stored.size > 10);
  for (const [id, { content }] of data.stored) {
    assert.equal(id, 'g' + createHash('sha256').update(content).digest('hex').slice(0, 32) + '-0');
  }

  const chunkCount = data.writes.length;
  await publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 42 }, updatedAt);
  assert.equal(data.publications[1].revision, 43);
  assert.equal(data.writes.length, chunkCount, 'A retry must reuse confirmed immutable chunks');
});

test('failed chunk preparation prevents manifest publication and can be retried', async () => {
  const data = fixture();
  const snapshot = { academic: { fixtureRecord: randomBytes(1024 * 1024).toString('base64') } };
  data.failChunks(true);
  await assert.rejects(publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 7 }, new Date()),
    /Synthetic chunk write failed/);
  assert.equal(data.publications.length, 0);
  data.failChunks(false);
  await publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 7 }, new Date());
  assert.equal(data.publications[0].revision, 8);
  assert.equal(data.publications[0].chunkIds.map(id => data.stored.get(id).content).join(''), JSON.stringify(snapshot));
});

test('corrupted immutable content stops root publication', async () => {
  const data = fixture();
  const snapshot = { academic: { fixtureRecord: 'synthetic'.repeat(100000) } };
  await publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 1 }, new Date());
  const first = data.publications[0].chunkIds[0];
  data.stored.set(first, { content: 'unexpected' });
  await assert.rejects(publishAttendanceWorkspace(data.outer, data.root, { snapshot, revision: 2 }, new Date()),
    /chunk mismatch/);
  assert.equal(data.publications.length, 1);
});
