'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { familyDashboard } = require('./family-dashboard.cjs');

test('family dashboard exposes the published school fields required by Fees and Attendance', () => {
  const source = {
    sessionId: 'fixture-2026',
    children: [{
      id: 'ST1', name: 'Fictional student', className: 'Class One',
      attendance: { '2026-12-03': 'P', '2026-12-01': 'A' },
      privateProfile: 'Excluded fixture'
    }],
    fees: [{ month: '2026-12', due: 50000, paid: 20000, balance: 30000, discount: 0, advance: 0,
      items: [['private fixture', 1, 2]] }],
    parents: [{ phone: 'Excluded fixture' }]
  };
  const projection = familyDashboard(JSON.stringify(source));
  assert.deepEqual(projection.dashboard, {
    sessionId: 'fixture-2026',
    children: [{
      id: 'ST1', name: 'Fictional student', className: 'Class One',
      attendance: [['2026-12-03', 'P'], ['2026-12-01', 'A']]
    }],
    fees: [{ month: '2026-12', due: 50000, paid: 20000, balance: 30000, discount: 0, advance: 0 }]
  });
  const normalized = familyDashboard(JSON.stringify({ ...source, parents: [] }));
  assert.equal(normalized.digest, projection.digest);
  source.fees[0].balance = 20000;
  assert.notEqual(familyDashboard(JSON.stringify(source)).digest, projection.digest);
  source.children[0].attendance['2026-12-03'] = 'unknown';
  assert.equal(familyDashboard(JSON.stringify(source)), null);
});
