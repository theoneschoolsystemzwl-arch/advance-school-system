'use strict';

(() => {
  const endpoint = '/identity-v2-api';
  const limits = { EMP: 'Employee', AC: 'Family', ST: 'Student', TV: 'Teacher visitor', PV: 'Parent visitor' };

  function element(tag, content, attrs = {}) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
  }

  function button(text, action) {
    const node = element('button', text, { type: 'button' });
    node.addEventListener('click', action);
    return node;
  }

  function input(name, type, attrs = {}) {
    return element('input', null, { name, type, ...attrs });
  }

  function field(label, control) {
    const wrapper = element('label', label);
    control.setAttribute('aria-label', label);
    wrapper.append(control);
    return wrapper;
  }

  async function api(path, values = {}, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(endpoint + path, {
      method: 'POST', headers, credentials: 'same-origin', cache: 'no-store', body: JSON.stringify(values)
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      const error = new Error(result?.error || 'Identity service unavailable');
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function panel(title) {
    let dialog = document.getElementById('toss-identity-dialog');
    if (!dialog) {
      dialog = element('dialog', null, { id: 'toss-identity-dialog', 'aria-labelledby': 'toss-identity-title' });
      document.body.append(dialog);
    }
    const status = element('p', null, { role: 'status' });
    const area = element('section');
    dialog.replaceChildren(element('h2', title, { id: 'toss-identity-title' }), status, area,
      button('Close', () => dialog.close()));
    if (!dialog.open) dialog.showModal();
    return { dialog, area, status };
  }

  function form(area, status, controls, submit, action) {
    const node = element('form', null, { class: 'form' });
    const save = element('button', submit, { type: 'submit', class: 'primary' });
    node.append(...controls, save);
    node.addEventListener('submit', async event => {
      event.preventDefault();
      save.disabled = true;
      status.textContent = '';
      const payload = Object.fromEntries(new FormData(node));
      try {
        await action(payload);
      } catch (error) {
        status.textContent = error.message;
      } finally {
        for (const secret of node.querySelectorAll('input[type=password]')) secret.value = '';
        save.disabled = false;
      }
    });
    area.append(node);
    return node;
  }

  function dashboardTable(headers, rows) {
    const table = element('table');
    const head = element('thead');
    const header = element('tr');
    for (const label of headers) header.append(element('th', label, { scope: 'col' }));
    head.append(header);
    const body = element('tbody');
    for (const values of rows) {
      const row = element('tr');
      for (const value of values) row.append(element('td', String(value)));
      body.append(row);
    }
    table.append(head, body);
    return table;
  }

  function renderFamilyDashboard(area, dashboard) {
    const amount = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR' });
    area.append(element('h3', 'Family fees'),
      dashboardTable(['Month', 'Due', 'Paid', 'Balance', 'Discount', 'Advance'],
        dashboard.fees.map(({ month, due, paid, balance, discount, advance }) =>
          [month, ...[due, paid, balance, discount, advance].map(value => amount.format(value / 100))])));
    area.append(element('h3', 'Attendance'));
    const marks = { P: 'Present', A: 'Absent', L: 'Leave', H: 'Holiday', S: 'Sunday', '': 'Unmarked' };
    for (const child of dashboard.children) {
      const details = element('details');
      details.append(element('summary', child.id + ' · ' + child.name + ' · ' + child.className),
        dashboardTable(['Date', 'Status'], child.attendance.map(([date, mark]) => [date, marks[mark] || mark])));
      area.append(details);
    }
  }

  function attendanceEditor(area, status) {
    const details = element('details');
    details.append(element('summary', 'Student attendance'));
    const markArea = element('div');
    let revision = 0;
    const loader = form(details, status, [
      field('Attendance student ID', input('id', 'text', { required: '', maxlength: '12' })),
      field('Attendance date', input('date', 'date', { required: '' }))
    ], 'Load attendance', async ({ id, date }) => {
      const request = ++revision;
      markArea.replaceChildren();
      id = id.trim().toUpperCase();
      const loaded = await api('/school/attendance/read', { id, date });
      if (request !== revision) return;
      const select = element('select', null, { name: 'mark' });
      for (const [value, label] of [['', 'Not marked'], ['P', 'Present'], ['A', 'Absent'], ['L', 'Leave']]) {
        select.append(element('option', label, { value }));
      }
      select.value = loaded.mark;
      let expected = loaded.mark;
      form(markArea, status, [field('Attendance mark', select)], 'Save attendance', async ({ mark }) => {
        const result = await api('/school/attendance/save', { id, date, mark, expected });
        expected = result.mark;
        status.textContent = 'Attendance saved for ' + id + ' on ' + date;
      });
    });
    loader.addEventListener('input', () => {
      revision++;
      markArea.replaceChildren();
    });
    details.append(markArea);
    area.append(details);
  }

  function renderProfile({ user, children }) {
    const { area, status, dialog } = panel(limits[user.kind] + ' · ' + user.id);
    area.append(element('p', user.name));
    if (user.designation) area.append(element('p', user.designation));
    if (user.kind === 'AC') {
      const list = element('ul');
      for (const child of children) list.append(element('li', child.id + ' · ' + child.name));
      area.append(element('h3', 'Children'), list);
      const dashboard = element('section');
      area.append(button('Fees and attendance', async () => {
        dashboard.replaceChildren();
        status.textContent = '';
        try {
          renderFamilyDashboard(dashboard, await api('/family/dashboard'));
        } catch (error) {
          status.textContent = error.message;
        }
      }), dashboard);
    }
    if (user.kind === 'EMP') {
      const result = element('p', null, { 'aria-live': 'polite' });
      form(area, status, [field('School record ID', input('recordId', 'text', {
        required: '', maxlength: '12', autocomplete: 'off'
      }))], 'Find record', async ({ recordId }) => {
        result.textContent = '';
        const record = await api('/school/record', { id: recordId.trim().toUpperCase() });
        result.textContent = record.id + ' · ' + record.name +
          (record.designation ? ' · ' + record.designation : '');
      });
      area.append(result);
      if (user.adminEqualToOwner || user.permissions.some(permission => permission.startsWith('attendance.write:'))) {
        attendanceEditor(area, status);
      }
    }
    area.append(button('Sign out', async () => {
      try {
        await api('/logout');
        dialog.close();
      } catch (error) {
        status.textContent = error.message;
      }
    }));
  }

  async function openLogin() {
    try {
      renderProfile(await api('/profile'));
    } catch (error) {
      const { area, status } = panel('Universal ID login');
      if (error.status !== 401) status.textContent = error.message;
      form(area, status, [
        field('Universal ID', input('id', 'text', { required: '', autocomplete: 'username', maxlength: '12' })),
        field('Password', input('password', 'password', { required: '', autocomplete: 'current-password' }))
      ], 'Sign in', async values => {
        values.id = values.id.trim().toUpperCase();
        await api('/login', values);
        renderProfile(await api('/profile'));
      });
    }
  }

  function openReset(params) {
    const { area, status } = panel('Set Universal ID password');
    form(area, status, [field('New password (at least 12 characters)',
      input('password', 'password', { required: '', minlength: '12', autocomplete: 'new-password' }))],
    'Save password', async ({ password }) => {
      await api('/reset', { password, internalId: params.get('internalId'), token: params.get('token') });
      area.replaceChildren(button('Sign in', openLogin));
      status.textContent = 'Password saved.';
    });
  }

  function createRecord({ area, status }, records, ownerCall, refresh) {
    const kind = element('select', null, { name: 'kind' });
    for (const [value, label] of Object.entries(limits)) kind.append(element('option', label, { value }));
    const families = element('select', null, { name: 'familyInternalId' });
    families.append(element('option', 'Select family', { value: '' }));
    for (const record of records.filter(row => row.kind === 'AC')) {
      families.append(element('option', record.id + ' · ' + record.name, { value: record.internalId }));
    }
    const familyField = field('Family', families);
    familyField.hidden = true;
    families.disabled = true;
    kind.addEventListener('change', () => {
      familyField.hidden = kind.value !== 'ST';
      families.disabled = familyField.hidden;
      families.required = !familyField.hidden;
    });
    form(area, status, [field('Record type', kind), field('Name', input('name', 'text', {
      required: '', maxlength: '160'
    })), familyField], 'Create identity', async values => {
      const record = await ownerCall('/owner/create', values);
      await refresh('Created ' + record.id);
    });
  }

  function manageRecord(status, row, ownerCall, refresh) {
    const card = element('details');
    card.append(element('summary', row.id + ' · ' + row.name));
    if (row.kind === 'EMP') {
      const designation = input('designation', 'text', { maxlength: '100', value: row.designation });
      const permissions = input('permissions', 'text', { value: row.permissions.join(', ') });
      const equal = input('equal', 'checkbox', row.adminEqualToOwner ? { checked: '' } : {});
      form(card, status, [field('Designation', designation), field('Permission IDs (comma separated)', permissions),
        field('Admin Equal to Owner', equal)], 'Save permissions', async values => {
        await ownerCall('/owner/access', {
          internalId: row.internalId, designation: values.designation,
          permissions: values.permissions.split(',').map(value => value.trim()).filter(Boolean),
          adminEqualToOwner: equal.checked
        });
        await refresh('Access saved for ' + row.id);
      });
    }
    if (row.kind === 'AC') {
      const preview = element('section');
      card.append(button('Review school dashboard', async () => {
        preview.replaceChildren();
        status.textContent = '';
        try {
          const { dashboard, digest } = await ownerCall('/owner/family-dashboard/preview', { internalId: row.internalId });
          renderFamilyDashboard(preview, dashboard);
          preview.append(button('Approve this dashboard for ' + row.id, async () => {
            try {
              await ownerCall('/owner/family-dashboard/approve', { internalId: row.internalId, digest });
              preview.replaceChildren();
              status.textContent = 'Dashboard approved for ' + row.id;
            } catch (error) {
              status.textContent = error.message;
            }
          }));
        } catch (error) {
          status.textContent = error.message;
        }
      }), preview);
    }
    if (row.kind !== 'ST') card.append(button('Generate password reset link', async () => {
      try {
        const { link } = await ownerCall('/owner/reset', { internalId: row.internalId });
        card.querySelector('[data-identity-reset-link]')?.remove();
        const output = input('resetLink', 'url', { value: link, readonly: '', 'aria-label': 'Password reset link',
          'data-identity-reset-link': '' });
        card.append(output);
        output.focus();
        output.select();
      } catch (error) {
        status.textContent = error.message;
      }
    }));
    card.append(button('Permanently delete', async event => {
      const message = row.kind === 'AC'
        ? 'Permanently delete ' + row.id + ' and all linked V2 student records?'
        : 'Permanently delete ' + row.id + '?';
      if (!window.confirm(message)) return;
      const control = event.currentTarget;
      control.disabled = true;
      try {
        await ownerCall('/owner/delete', { internalId: row.internalId });
        await refresh('Deleted ' + row.id);
      } catch (error) {
        status.textContent = error.message;
        control.disabled = false;
      }
    }));
    return card;
  }

  function importLegacyFamily({ area, status }, ownerCall, refresh) {
    const section = element('details');
    section.append(element('summary', 'Import existing family'));
    const preview = element('section');
    const lookup = form(section, status, [field('Existing family ID', input('id', 'text', {
      required: '', maxlength: '11'
    }))], 'Review family import', async ({ id }) => {
      preview.replaceChildren();
      const plan = await ownerCall('/owner/migration/family/preview', { id: id.trim().toUpperCase() });
      const list = element('ul');
      for (const child of plan.students) list.append(element('li', child.id + ' · ' + child.name));
      preview.append(element('h3', plan.id + ' · ' + plan.name), list);
      const apply = button('Import ' + plan.id + ' into V2', async () => {
        apply.disabled = true;
        try {
          await ownerCall('/owner/migration/family/import', { id: plan.id, digest: plan.digest });
          await refresh('Imported ' + plan.id + ' with ' + plan.students.length + ' student record(s)');
        } catch (error) {
          status.textContent = error.message;
        } finally {
          apply.disabled = false;
        }
      });
      preview.append(apply);
    });
    lookup.addEventListener('input', () => preview.replaceChildren());
    section.append(preview);
    area.append(section);
  }

  function importLegacyEmployee({ area, status }, ownerCall, refresh) {
    const section = element('details');
    section.append(element('summary', 'Import existing employee'));
    const preview = element('section');
    const lookup = form(section, status, [field('Legacy employee ID', input('roleId', 'text', {
      required: '', maxlength: '10'
    }))], 'Review employee import', async ({ roleId }) => {
      preview.replaceChildren();
      const plan = await ownerCall('/owner/migration/employee/preview', { roleId: roleId.trim().toUpperCase() });
      preview.append(element('p', plan.roleId + ' → ' + plan.id + ' · ' + plan.name + ' · ' + plan.role));
      const apply = button('Import ' + plan.id + ' into V2', async () => {
        apply.disabled = true;
        try {
          await ownerCall('/owner/migration/employee/import', { roleId: plan.roleId, digest: plan.digest });
          await refresh('Imported ' + plan.id);
        } catch (error) {
          status.textContent = error.message;
        } finally {
          apply.disabled = false;
        }
      });
      preview.append(apply);
    });
    lookup.addEventListener('input', () => preview.replaceChildren());
    section.append(preview);
    area.append(section);
  }

  function openOwner() {
    const view = panel('Universal ID settings');
    const { dialog, area, status } = view;
    let token;
    dialog.addEventListener('close', () => { token = undefined; area.replaceChildren(); }, { once: true });
    const ownerCall = (path, values) => {
      if (!token) throw new Error('Verify Owner password again');
      return api(path, values, token);
    };
    const refresh = async message => {
      const records = await ownerCall('/owner/list');
      if (!dialog.open || !area.isConnected) return;
      area.replaceChildren();
      createRecord(view, records, ownerCall, refresh);
      importLegacyFamily(view, ownerCall, refresh);
      importLegacyEmployee(view, ownerCall, refresh);
      for (const [kind, label] of Object.entries(limits)) {
        const rows = records.filter(row => row.kind === kind);
        if (rows.length === 0) continue;
        area.append(element('h3', label));
        for (const row of rows) area.append(manageRecord(status, row, ownerCall, refresh));
      }
      status.textContent = message || '';
    };
    form(area, status, [field('Owner password', input('password', 'password', {
      autocomplete: 'current-password', required: ''
    }))], 'Verify Owner', async ({ password }) => {
      const freshToken = await window.AdvanceIdentityOwnerToken(password);
      if (!dialog.open || !area.isConnected) return;
      token = freshToken;
      await refresh();
    });
  }

  function mount() {
    const ownerSettings = document.querySelector('#owner-settings');
    const ownerToken = window.AdvanceIdentityOwnerToken;
    if (ownerSettings && ownerToken?.available() && !ownerSettings.querySelector('[data-identity-owner]')) {
      const entry = button('Universal ID settings', openOwner);
      entry.dataset.identityOwner = '';
      ownerSettings.append(entry);
    }
    const login = document.querySelector('header.top [data-action="login"]');
    if (login && !login.parentElement.querySelector('[data-identity-login]')) {
      const entry = button('Universal ID login', openLogin);
      entry.dataset.identityLogin = '';
      login.after(entry);
    }
  }

  const release = document.getElementById('advance-installed-release');
  try {
    const info = JSON.parse(release.textContent);
    if (info.edition !== 'master' || info.schoolId !== 'MASTER') return;
  } catch {
    return;
  }
  const reset = new URL(location.href);
  if (reset.searchParams.has('identityReset')) {
    const params = new URLSearchParams(reset.hash.slice(1));
    reset.searchParams.delete('identityReset');
    reset.hash = '';
    history.replaceState(null, '', reset.pathname + reset.search);
    openReset(params);
  }
  const root = document.getElementById('root');
  if (root) {
    new MutationObserver(mount).observe(root, { childList: true, subtree: true });
    mount();
  }
})();
