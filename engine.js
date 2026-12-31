// A strict CSV reader. Preserve quoted commas, escaped quotes, and line breaks.
function records(raw, required, limit = 2000) {
  if (typeof raw !== 'string' || raw.length > 1000000) throw Error('Choose a CSV smaller than 1 MB.');
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  let field = '',
    row = [],
    quoted = false,
    closed = false,
    rows = [];
  for (let i = 0; i <= text.length; i++) {
    const ch = text[i] ?? '\n';
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += ch;
    } else if (ch === ',' || ch === '\n') {
      row.push(field.trim());
      field = '';
      closed = false;
      if (row.length > 60) throw Error('Too many columns.');
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (rows.length > limit + 1) throw Error('Use up to ' + limit + ' data rows.');
      }
    } else if (ch === '"' && !field && !closed) quoted = true;
    else if (closed || ch === '"') throw Error('Unexpected quote near record ' + (rows.length + 1) + '.');
    else field += ch;
  }
  if (quoted) throw Error('An opening quote is missing its closing quote.');
  const headers = (rows.shift() || []).map((v) => v.toLowerCase());
  const missing = required.filter((v) => !headers.includes(v));
  if (missing.length) throw Error('Missing columns — ' + missing.join(', '));
  if (headers.includes('') || new Set(headers).size !== headers.length)
    throw Error('Use distinct, nonempty column names.');
  if (!rows.length) throw Error('Include at least one row after the header.');
  return rows.map((r, i) => {
    if (r.length !== headers.length)
      throw Error('Record ' + (i + 1) + ' has ' + r.length + ' columns. Expected ' + headers.length + '.');
    return Object.fromEntries(required.map((h) => [h, r[headers.indexOf(h)]]));
  });
}
function csvString(rows) {
  return rows
    .map((r) =>
      r
        .map((val) => {
          let s = String(val ?? '');
          if (typeof val === 'string' && /^[\s\uFEFF]*[=+@\-]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        })
        .join(','),
    )
    .join('\r\n');
}
// Keep policy decisions separate from sorting and UI filters.
const fields = [
  'company',
  'domain',
  'owner',
  'status',
  'callback',
  'task',
  'decision_maker',
  'signal',
  'notes',
];
const groups = ['Ready', 'Research', 'Waiting', 'Held'];
const weights = [2, 1, 1];
const evidence = ['Specific task', 'Decision maker', 'Recent change'];
const holds = { customer: 'Existing customer', open: 'Open opportunity', do_not_contact: 'Do not contact' };
function validDay(s) {
  if (!/^[1-9]\d{3}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function host(domain) {
  // Conservative syntax. Don't guess a parent domain or fetch a website.
  const name = domain
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
    .replace(/\.$/, '')
    .replace(/^www\./, '');
  if (name.length > 253 || !/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(name))
    throw Error('Enter a domain without a path, such as example.com.');
  return name;
}
function importAccounts(raw) {
  return records(raw, fields).map((r, i) => {
    try {
      if (!r.company || r.company.length > 120 || r.owner.length > 80 || r.notes.length > 1000)
        throw Error('Use a company name up to 120 characters, owner up to 80 and notes up to 1,000.');
      const domain = host(r.domain),
        status = r.status.toLowerCase();
      if (status !== 'prospect' && !Object.hasOwn(holds, status))
        throw Error('Status must be prospect, customer, open or do_not_contact.');
      if (r.callback && !validDay(r.callback))
        throw Error('Check the callback date. Use YYYY-MM-DD or leave it blank.');
      const flags = ['task', 'decision_maker', 'signal'].map((k) => {
        if (!/^[01]$/.test(r[k])) throw Error('Set ' + k + ' to 1 or 0.');
        return Number(r[k]);
      });
      return { ...r, domain, status, flags, id: i + 1 };
    } catch (e) {
      throw Error('Record ' + (i + 1) + ' — ' + e.message);
    }
  });
}
function rankAccounts(records, day, w = weights) {
  if (!validDay(day)) throw Error('Choose a valid working date.');
  if (w.length !== 3 || !w.every((x) => Number.isInteger(x) && x >= 0 && x <= 5))
    throw Error('Use three weights from 0 to 5.');
  const buckets = new Map();
  for (const row of records) {
    if (!buckets.has(row.domain)) buckets.set(row.domain, { ids: [], reasons: new Set() });
    const b = buckets.get(row.domain);
    b.ids.push(row.id);
    if (row.status !== 'prospect') b.reasons.add(holds[row.status]);
  }
  const queue = records.map((row) => {
    const { ids, reasons } = buckets.get(row.domain);
    const flags = row.flags;
    const score = flags.reduce((s, f, i) => s + f * w[i], 0);
    const issues = [...reasons];
    if (ids.length > 1) issues.push('Duplicate domain (' + ids.length + ' rows)');
    if (!row.owner) issues.push('No assigned rep');
    const due = !!row.callback && row.callback <= day;
    let group, reason, action;
    if (issues.length) {
      group = 'Held';
      reason = issues.join(' · ');
      action =
        'Keep out of outreach. Check the account record and resolve ownership or status with the team.';
    } else if (due) {
      group = 'Ready';
      reason = row.callback === day ? 'Callback today' : 'Overdue callback';
      action = 'Start with the agreed follow-up. Confirm what changed and agree on one next step.';
    } else if (row.callback) {
      group = 'Waiting';
      reason = 'Future callback';
      action = 'Wait until ' + row.callback + '. Check the last conversation before following up.';
    } else if (!flags[0] || !flags[1]) {
      group = 'Research';
      reason = !flags[0] ? 'Task unknown' : 'Decision maker unknown';
      action = !flags[0]
        ? 'Find a specific job the team needs to do. Check the account notes and public materials.'
        : 'Confirm who owns this task and can approve a change before calling.';
    } else {
      group = 'Ready';
      reason = flags[2] ? 'Task, buyer and timing' : 'Task and buyer verified';
      action = flags[2]
        ? 'Lead with the recent change. Ask how it affects the task and what needs to happen next.'
        : 'Use the known task as the opener. Ask about timing before proposing a meeting.';
    }
    return { ...row, score, due, group, reason, action };
  });
  return queue.sort(
    (a, b) =>
      groups.indexOf(a.group) - groups.indexOf(b.group) ||
      Number(b.due) - Number(a.due) ||
      (a.callback || '9999-12-31').localeCompare(b.callback || '9999-12-31') ||
      b.score - a.score ||
      a.company.localeCompare(b.company, 'en') ||
      a.id - b.id,
  );
}
function exportReady(queue, day, w) {
  const ready = queue.filter((r) => r.group === 'Ready');
  return csvString([
    [
      'rank',
      'as_of',
      'company',
      'domain',
      'owner',
      'callback',
      'reason',
      'score',
      'weights_task_buyer_signal',
      'notes',
      'next_step',
    ],
    ...ready.map((r, i) => [
      i + 1,
      day,
      r.company,
      r.domain,
      r.owner,
      r.callback,
      r.reason,
      r.score,
      w.join('/'),
      r.notes,
      r.action,
    ]),
  ]);
}
if (typeof module !== 'undefined')
  module.exports = {
    fields,
    groups,
    weights,
    validDay,
    host,
    importAccounts,
    rankAccounts,
    exportReady,
    csvString,
  };
