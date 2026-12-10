'use strict';

const { createHash } = require('node:crypto');

const familyId = /^AC[1-9][0-9]{0,8}$/;
const studentId = /^ST[1-9][0-9]{0,8}$/;
const validName = name => typeof name === 'string' && name.trim().length > 0 && name.length <= 160;
const dictionary = value => value && typeof value === 'object' && !Array.isArray(value);

function legacyFamily(workspace, id) {
  if (typeof id !== 'string' || !familyId.test(id)) return null;
  const academic = workspace.snapshot.academic;
  const registry = academic?.familyRegistry;
  if (!dictionary(registry?.parents) || !dictionary(registry.students)) return null;
  const source = Object.hasOwn(registry.parents, id) && registry.parents[id];
  if (!source || source.number !== id) return null;
  const name = source.name || source.father?.name || source.mother?.name;
  if (!validName(name)) return null;

  const students = [];
  for (const [childId, child] of Object.entries(registry.students)) {
    if (child?.account !== id) continue;
    if (!studentId.test(childId) || child.ad !== childId || !validName(child.name)) return null;
    students.push({ id: childId, name: child.name.trim() });
  }
  const linked = new Set(students.map(student => student.id));
  for (const session of academic.sessions || []) {
    for (const [childId, enrollment] of Object.entries(session.familyEnrollments || {})) {
      if (enrollment?.account === id && !linked.has(childId)) return null;
      if (linked.has(childId) && enrollment?.account !== id) return null;
    }
  }
  students.sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2)));
  const digest = createHash('sha256').update(JSON.stringify([workspace.sha256, workspace.revision, id])).digest('hex');
  return { id, name: name.trim(), students, revision: workspace.revision, digest };
}

module.exports = { legacyFamily };
