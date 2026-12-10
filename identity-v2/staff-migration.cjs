'use strict';

const { createHash } = require('node:crypto');

const roles = { A: 'Admin', T: 'Teacher', E: 'Employee' };

function legacyEmployee(workspace, registry, account, roleId, ownerUid) {
  if (typeof roleId !== 'string' || !/^[ATE][1-9][0-9]{0,8}$/.test(roleId)) return null;
  const role = roles[roleId[0]];
  const id = registry?.ids?.[roleId];
  const staff = workspace.snapshot.employeeDirectory?.records?.[roleId];
  if (typeof id !== 'string' || !/^EMP[1-9][0-9]{0,8}$/.test(id) || id === 'EMP1' ||
      staff?.id !== roleId || staff.role !== role || (staff.employeeId && staff.employeeId !== id) ||
      account?.role !== role || account.status !== 'active' || typeof account.uid !== 'string' || !account.uid || account.uid === ownerUid ||
      typeof staff.name !== 'string' || !staff.name.trim() || staff.name.length > 160 ||
      Object.entries(registry.ids).some(([key, value]) => key !== roleId && value === id)) return null;
  const name = staff.name.trim();
  const digest = createHash('sha256').update(JSON.stringify([
    workspace.sha256, workspace.revision, roleId, id, role, account.uid, account.status
  ])).digest('hex');
  return { roleId, id, name, role, digest };
}

module.exports = { legacyEmployee };
