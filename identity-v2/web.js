'use strict';

(() => {
  const configuredEndpoint = document.currentScript?.dataset.tossIdentityEndpoint || '';
  let endpoint = '/identity-v2-api';
  if (configuredEndpoint) {
    const candidate = new URL(configuredEndpoint);
    if (candidate.protocol !== 'https:' || !/^[a-z0-9-]+\.onrender\.com$/.test(candidate.hostname) ||
        candidate.port || candidate.username || candidate.password || candidate.search || candidate.hash ||
        candidate.pathname !== '/identity-v2-api') throw new Error('Invalid external identity endpoint');
    endpoint = candidate.href;
  }
  // External member sessions exist only in this script's memory. Never use local/session storage.
  let externalMemberSession = '';
  const feeRequests = new Map();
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
    if (configuredEndpoint && !token && externalMemberSession && !['/login','/reset','/visitor/register'].includes(path)) {
      headers['X-TOSS-Session'] = externalMemberSession;
    }
    if (configuredEndpoint && path === '/login') externalMemberSession = '';
    const response = await fetch(endpoint + path, {
      method: 'POST', headers, credentials: configuredEndpoint ? 'omit' : 'same-origin',
      cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', body: JSON.stringify(values)
    }).finally(() => { if (configuredEndpoint && ['/logout','/reset'].includes(path)) externalMemberSession = ''; });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
      if (configuredEndpoint && !token && response.status === 401) externalMemberSession = '';
      const error = new Error(result?.error || 'Identity service unavailable');
      error.status = response.status;
      throw error;
    }
    if (configuredEndpoint && path === '/login') {
      if (typeof result.session !== 'string' || !/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(result.session)) throw new Error('Invalid external session');
      externalMemberSession = result.session;
      return { user: result.user };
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

  function storedFeeRequest(actorId) {
    if (feeRequests.has(actorId)) return feeRequests.get(actorId);
    try {
      const value = JSON.parse(sessionStorage.getItem('toss-v2-fee-request:' + actorId) || 'null');
      if (value?.requestId && value.id && value.monthKey) {
        feeRequests.set(actorId, value);
        return value;
      }
    } catch {}
    return null;
  }

  function rememberFeeRequest(actorId, value) {
    if (value) feeRequests.set(actorId, value);
    else feeRequests.delete(actorId);
    try {
      const key = 'toss-v2-fee-request:' + actorId;
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
      else sessionStorage.removeItem(key);
    } catch {}
  }

  function feeEditor(area, status, user) {
    const details = element('details');
    details.append(element('summary', 'Family fee payment'));
    const paymentArea = element('section');
    let loadVersion = 0;
    const lookup = form(details, status, [
      field('Fee family ID', input('id', 'text', { required: '', maxlength: '11' })),
      field('Fee month', input('monthKey', 'month', { required: '' }))
    ], 'Load fees', async ({ id, monthKey }) => {
      paymentArea.replaceChildren();
      id = id.trim().toUpperCase();
      const version = ++loadVersion;
      const loaded = await api('/school/fees/read', { id, monthKey });
      if (!lookup.isConnected || version !== loadVersion) return;
      renderPayment(id, monthKey, loaded);
    });
    lookup.addEventListener('input', () => { loadVersion++; paymentArea.replaceChildren(); });
    details.append(paymentArea);
    area.append(details);

    function renderPayment(id, monthKey, loaded) {
      paymentArea.replaceChildren();
      const money = new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR' });
      paymentArea.append(element('p', 'Balance ' + money.format(loaded.row.balance / 100)));
      if (loaded.lockedReason) {
        paymentArea.append(element('p', loaded.lockedReason));
        return;
      }
      const savedRequest = storedFeeRequest(user.internalId);
      if (savedRequest && (savedRequest.id !== id || savedRequest.monthKey !== monthKey)) {
        paymentArea.append(element('p', 'Confirm the pending payment for ' + savedRequest.id + ' · ' +
          savedRequest.monthKey + ' before starting another payment'));
        return;
      }
      const amount = input('amount', 'text', { required: '', inputmode: 'decimal', value: '0', autocomplete: 'off' });
      const discount = input('discount', 'text', { required: '', inputmode: 'decimal',
        value: (loaded.row.discount / 100).toFixed(2), autocomplete: 'off' });
      const automatic = input('automatic', 'checkbox', { checked: '' });
      const correction = input('correction', 'checkbox');
      const feedback = element('p', null, { role: 'status' });
      const controls = [field('Amount PKR', amount), field('Discount PKR', discount),
        field('Save positive payment after 3 seconds', automatic)];
      if (user.adminEqualToOwner) controls.push(field('Correction', correction));
      let pending = savedRequest, saving = false, timer;
      if (pending) { amount.value = pending.amount; discount.value = pending.discount; }
      const paymentForm = form(paymentArea, feedback, controls, 'Save payment', async () => savePayment(false));
      if (pending) {
        for (const control of [amount, discount, automatic, correction]) control.disabled = true;
        feedback.textContent = 'Retry Save payment to confirm the pending request';
      }
      paymentArea.append(feedback, button('Cancel scheduled save', () => {
        clearTimeout(timer);
        feedback.textContent = 'Scheduled save cancelled';
      }));
      function schedule() {
        clearTimeout(timer);
        if (pending || saving || !automatic.checked || !/^\d+(?:\.\d{1,2})?$/.test(amount.value) ||
            Number(amount.value) <= 0 || correction.checked) return;
        feedback.textContent = 'Saving in 3 seconds';
        timer = setTimeout(() => {
          if (paymentForm.isConnected) void savePayment(true);
        }, 3000);
      }
      paymentForm.addEventListener('input', schedule);
      async function savePayment(auto) {
        clearTimeout(timer);
        if (saving || !paymentForm.isConnected) return;
        if (!pending && !auto && !window.confirm('Save this fee payment for ' + id + '?')) return;
        pending ??= { id, monthKey, amount: amount.value, discount: discount.value,
          expected: loaded.fingerprint, requestId: crypto.randomUUID(), correction: correction.checked };
        rememberFeeRequest(user.internalId, pending);
        saving = true;
        for (const control of [amount, discount, automatic, correction]) control.disabled = true;
        try {
          const result = await api('/school/fees/save', pending);
          pending = undefined;
          rememberFeeRequest(user.internalId, null);
          paymentArea.replaceChildren(element('p', 'Payment saved · Balance ' + money.format(result.row.balance / 100)));
          if (result.receipt) {
            paymentArea.append(element('p', 'Receipt ' + result.receipt.receiptNo),
              element('p', 'Payment ' + money.format(result.receipt.delta / 100)));
          }
        } catch (error) {
          if (error.status && error.status < 500) {
            pending = undefined;
            rememberFeeRequest(user.internalId, null);
            for (const control of [amount, discount, automatic, correction]) control.disabled = false;
          }
          feedback.textContent = error.message + (pending ? ' · Retry Save payment to confirm the same request' : '');
        } finally {
          saving = false;
        }
      }
    }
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
      if (user.adminEqualToOwner || user.permissions.includes('fees.write')) feeEditor(area, status, user);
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
      area.append(button('Create visitor account', openVisitorRegistration));
    }
  }

  function openVisitorRegistration() {
    const { area, status } = panel('Create temporary visitor account');
    const kind = element('select', null, { name: 'kind' });
    kind.append(element('option', 'Teacher Visitor', { value: 'TV' }),
      element('option', 'Parent Visitor', { value: 'PV' }));
    form(area, status, [
      field('Visitor type', kind),
      field('Full name', input('name', 'text', { required: '', maxlength: '160' })),
      field('Password (at least 12 characters)', input('password', 'password',
        { required: '', minlength: '12', autocomplete: 'new-password' }))
    ], 'Create visitor account', async values => {
      const result = await api('/visitor/register', values);
      area.replaceChildren(element('p', 'Your login ID: ' + result.id),
        element('p', 'Temporary access expires after 24 hours. Keep your ID and password safe.'),
        button('Sign in', openLogin));
      status.textContent = 'Visitor account created.';
    });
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

  function manageRecord(status, row, ownerCall, refresh, permissionOptions) {
    const card = element('details');
    card.append(element('summary', row.id + ' · ' + row.name));
    if (row.kind === 'EMP') {
      const designation = input('designation', 'text', { maxlength: '100', value: row.designation });
      const permissions = element('fieldset');
      permissions.append(element('legend', 'Permissions'));
      const choices = new Map(permissionOptions.map(option => [option.id, option.label]));
      for (const permission of row.permissions) {
        if (!choices.has(permission)) choices.set(permission, permission);
      }
      const selected = new Map();
      for (const [id, label] of choices) {
        const control = input('permission', 'checkbox', { value: id });
        control.checked = row.permissions.includes(id);
        selected.set(id, control);
        permissions.append(field(label, control));
      }
      const equal = input('equal', 'checkbox', row.adminEqualToOwner ? { checked: '' } : {});
      form(card, status, [field('Designation', designation), permissions,
        field('Admin Equal to Owner', equal)], 'Save permissions', async values => {
        await ownerCall('/owner/access', {
          internalId: row.internalId, designation: values.designation,
          permissions: [...selected].filter(([, control]) => control.checked).map(([id]) => id),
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
        ? 'Permanently delete ' + row.id + ', all linked children and their school records?'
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
      const [records, options] = await Promise.all([ownerCall('/owner/list'), ownerCall('/owner/access-options')]);
      if (!dialog.open || !area.isConnected) return;
      area.replaceChildren();
      createRecord(view, records, ownerCall, refresh);
      importLegacyFamily(view, ownerCall, refresh);
      importLegacyEmployee(view, ownerCall, refresh);
      for (const [kind, label] of Object.entries(limits)) {
        const rows = records.filter(row => row.kind === kind);
        if (rows.length === 0) continue;
        area.append(element('h3', label));
        for (const row of rows) area.append(manageRecord(status, row, ownerCall, refresh, options.permissions));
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

  function mountEmployeeForm(host) {
    if (!host || host.dataset.identityEmployeeMounted === '1') return;
    host.dataset.identityEmployeeMounted = '1';
    host.replaceChildren(element('h2', 'Add Employee'));
    const status = element('p', null, { role: 'status' });
    const area = element('section');
    host.append(status, area);
    if (!window.AdvanceIdentityOwnerToken?.available()) {
      status.textContent = 'Owner sign-in is required to register a Universal Employee ID.';
      return;
    }
    let ownerToken;
    const contactFields = window.AdvanceIdentityEmployeeFields;
    if (!Array.isArray(contactFields) || contactFields.length === 0 ||
        contactFields.some(field => !Array.isArray(field) || field[0] === 'designation')) {
      status.textContent = 'Employee form fields could not load. Refresh the school application.';
      return;
    }
    form(area, status, [field('Owner password', input('password', 'password', {
      required: '', autocomplete: 'current-password'
    }))], 'Verify Owner', async ({ password }) => {
      ownerToken = await window.AdvanceIdentityOwnerToken(password);
      if (!host.isConnected) return;
      await api('/owner/list', {}, ownerToken);
      area.replaceChildren();
      const controls = contactFields.map(([name, label, type, required]) => {
        const attrs = { maxlength: name === 'address' || name === 'experience' ? '1000' : '160' };
        if (required && name !== 'email') attrs.required = '';
        if (name === 'salary') { attrs.min = '0'; attrs.step = '0.01'; }
        return field(label, input(name, type, attrs));
      });
      form(area, status, controls, 'Create Employee', async values => {
        const { name, ...profile } = values;
        const employee = await api('/owner/create', { kind: 'EMP', name, profile }, ownerToken);
        ownerToken = undefined;
        area.replaceChildren(button('Employee Designation & Permissions', openOwner));
        status.textContent = 'Created ' + employee.id + ' · ' + employee.name;
      });
    });
  }

  function mount() {
    const employeeHost = document.querySelector('[data-identity-employee-entry]');
    if (employeeHost) mountEmployeeForm(employeeHost);
    const ownerSettings = document.querySelector('#owner-settings');
    const ownerToken = window.AdvanceIdentityOwnerToken;
    if (ownerSettings && ownerToken?.available() && !ownerSettings.querySelector('[data-identity-owner]')) {
      const entry = button('Employee Designation & Permissions', openOwner);
      entry.dataset.identityOwner = '';
      entry.className = 'toss-settings-tile';
      (ownerSettings.querySelector('.toss-settings-general') || ownerSettings).append(entry);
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
    if (info.edition !== 'master' || info.schoolId !== 'MASTER') {
      const activation = JSON.parse(document.getElementById('toss-identity-activation')?.textContent || 'null');
      if (info.edition !== 'school' || !/^S(?:0[1-9]|1[0-7])$/.test(info.schoolId) ||
          activation?.schema !== 1 || activation.schoolId !== info.schoolId ||
          typeof activation.projectId !== 'string' || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(activation.projectId) ||
          activation.projectId === 'advance-school-system-zwl-2026' ||
          activation.origin !== 'https://' + activation.projectId + '.web.app' ||
          location.origin !== activation.origin) return;
    }
  } catch {
    return;
  }
  window.AdvanceIdentityEmployees = { mount: mountEmployeeForm };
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


