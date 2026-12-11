'use strict';

const EMP = /^EMP[1-9][0-9]{0,8}$/;
const ROLE = /^[ATE][1-9][0-9]{0,8}$/;
const ALIAS = /^school-[a-f0-9]{48}@[a-z0-9-]+\.firebaseapp\.com$/;

function employeeAliasPlan({ employeeId, roleId, registry, account, projectId }) {
  if (!EMP.test(employeeId || '') || employeeId === 'EMP1' || !ROLE.test(roleId || '') ||
      registry?.ids?.[roleId] !== employeeId ||
      Object.entries(registry.ids).some(([key,value]) => key !== roleId && value === employeeId) ||
      !account || account.id !== roleId || account.role !== ({A:'Admin',T:'Teacher',E:'Employee'}[roleId[0]]) ||
      !['pending','active'].includes(account.status) ||
      (account.status === 'active' && (typeof account.uid !== 'string' || !account.uid)) ||
      typeof account.alias !== 'string' || !ALIAS.test(account.alias) ||
      !account.alias.endsWith('@' + projectId + '.firebaseapp.com')) {
    throw new Error('Employee login binding needs review');
  }
  return { publicRoute: { alias: account.alias }, privateBinding: { roleId, alias: account.alias } };
}

function canResolveEmployee({ employeeId, registry, route, binding, account, user, now = Date.now() }) {
  if (!EMP.test(employeeId || '') || employeeId === 'EMP1' || !user ||
      typeof user.uid !== 'string' || !user.uid || user.email !== route?.alias ||
      binding?.alias !== route?.alias || !ROLE.test(binding?.roleId || '') ||
      registry?.ids?.[binding.roleId] !== employeeId ||
      account?.id !== binding.roleId || account.alias !== route.alias ||
      account.role !== ({A:'Admin',T:'Teacher',E:'Employee'}[binding.roleId[0]])) return false;
  return account.status === 'active' && account.uid === user.uid ||
    account.status === 'pending' && account.uid === '' && Number.isFinite(account.expiresAt) && account.expiresAt > now;
}

module.exports = { employeeAliasPlan, canResolveEmployee };
