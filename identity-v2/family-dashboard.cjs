'use strict';

const { createHash } = require('node:crypto');

const studentId = /^ST[1-9][0-9]{0,8}$/;
const month = /^\d{4}-(0[1-9]|1[0-2])$/;
const day = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const fields = ['due', 'paid', 'balance', 'discount', 'advance'];
const marks = new Set(['P', 'A', 'L', 'H', 'S', '']);

function familyDashboard(payload) {
  if (typeof payload !== 'string' || Buffer.byteLength(payload) > 850000) return null;
  let source;
  try {
    source = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!source || typeof source.sessionId !== 'string' || !source.sessionId ||
      !Array.isArray(source.children) || !Array.isArray(source.fees)) return null;
  const fees = [];
  for (const row of source.fees) {
    if (!row || typeof row.month !== 'string' || !month.test(row.month) || !fields.every(key => Number.isSafeInteger(row[key]))) return null;
    fees.push({ month: row.month, ...Object.fromEntries(fields.map(key => [key, row[key]])) });
  }
  const children = [];
  const seen = new Set();
  for (const child of source.children) {
    if (!child || typeof child.id !== 'string' || !studentId.test(child.id) || seen.has(child.id) ||
        typeof child.name !== 'string' || typeof child.className !== 'string') return null;
    const attendance = Object.entries(child.attendance || {}).sort(([a], [b]) => b.localeCompare(a));
    if (!attendance.every(([date, mark]) => day.test(date) && marks.has(mark))) return null;
    children.push({ id: child.id, name: child.name, className: child.className, attendance });
    seen.add(child.id);
  }
  children.sort((a, b) => a.id.localeCompare(b.id));
  fees.sort((a, b) => b.month.localeCompare(a.month));
  const dashboard = { sessionId: source.sessionId, children, fees };
  const digest = createHash('sha256').update(JSON.stringify(dashboard)).digest('hex');
  return { dashboard, digest };
}

module.exports = { familyDashboard };
