const test = require('node:test'),
  assert = require('node:assert/strict');
const {
  fields,
  groups,
  host,
  validDay,
  importAccounts,
  rankAccounts,
  exportReady,
  csvString,
} = require('./engine.js');
const csv = require('node:fs').readFileSync(require('node:path').join(__dirname, 'sample.csv'), 'utf8');
const sample = importAccounts(csv),
  day = '2026-05-18',
  list = rankAccounts(sample, day);
test('the review example is reproducible', () => {
  assert.deepEqual(
    groups.map((g) => list.filter((r) => r.group === g).length),
    [6, 3, 1, 5],
  );
  assert.deepEqual(
    list.slice(0, 3).map((r) => r.company),
    ['Studio Finch', 'Atlas Freight', 'Pine & Co'],
  );
});
test('callbacks take priority despite a lower score', () => {
  assert.ok(list[0].score < list[2].score);
  assert.equal(list[0].reason, 'Overdue callback');
  assert.equal(list[1].reason, 'Callback today');
  assert.equal(rankAccounts(sample, '2026-05-21')[2].company, 'Relays');
});
test('the requested day is inclusive and calendar-checked', () => {
  assert.equal(validDay('2024-02-29'), true);
  for (const bad of ['2026-02-29', '2026-04-31', '2026-01-00', '2026-1-01', ''])
    assert.throws(() => rankAccounts(sample, bad));
  assert.throws(() => importAccounts(csv.replace(day, '2026-02-29')), /callback/);
});
test('normalization is conservative', () => {
  assert.equal(host('HTTPS://WWW.Example.COM./'), 'example.com');
  assert.equal(host('sales.example.com'), 'sales.example.com');
  for (const raw of [
    'test',
    'example.com/path',
    'user@site.com',
    'file:///test',
    '127.0.0.1',
    'a..test',
    '-a.test',
  ])
    assert.throws(() => host(raw));
});
test('propagate opt-outs across both owners before filtering', () => {
  const changed = csv.replace('Maya,prospect,,1,1,1,Check', 'Maya,do_not_contact,,1,1,1,Check');
  const pair = rankAccounts(importAccounts(changed), day).filter((r) => r.domain === 'juniperevents.example');
  assert.equal(pair.length, 2);
  assert.ok(
    pair.every(
      (r) => r.group === 'Held' && r.reason.includes('Do not contact') && r.reason.includes('Duplicate'),
    ),
  );
});
test('an opt-out or missing assignment overrides a callback', () => {
  const q = rankAccounts(
    importAccounts(csv.replace('Maya,prospect,2026-05-17', ',prospect,2026-05-17')),
    day,
  );
  assert.ok(q.filter((r) => [1, 12].includes(r.id)).every((r) => r.group === 'Held'));
});
test('weights can change ranks without moving blocked accounts', () => {
  const changed = rankAccounts(sample, day, [1, 1, 0]);
  assert.equal(changed[2].company, 'Beacon Data');
  assert.ok(changed.every((r) => r.group === list.find((a) => a.id === r.id).group));
  assert.throws(() => rankAccounts(sample, day, [1, 1, 7]));
});
test('reject invalid rows atomically and guard spreadsheet cells', () => {
  for (const bad of [
    csv.replace('prospect', 'other'),
    csv.replace('prospect', 'toString'),
    csv.replace('1,0,0', '1,x,0'),
    csv.replace('company', 'owner'),
    csv.replace('Studio Finch', ''),
  ])
    assert.throws(() => importAccounts(bad));
  assert.ok(csvString([['=SUM(A1)', ' +1']]).includes("'=SUM"));
});
test('only ready rows reach an export even if the caller passes the whole queue', () => {
  const text = exportReady(list, day, [2, 1, 1]);
  assert.equal(text.split('\r\n').length, 7);
  assert.doesNotMatch(text, /Vector House|Juniper|Relays|Blueframe|Sable Press/);
});
test('support maximum size, embedded newlines and quotes', () => {
  const line = ['A, "Company"', 'firm.example', 'Sal', 'prospect', '', '1', '1', '0', 'note\ncontinued'];
  const text = csvString([fields, ...Array(2000).fill(line)]);
  const rows = importAccounts(text);
  assert.equal(rows[1999].notes, line[8]);
  assert.equal(rows[0].company, line[0]);
  assert.ok(rankAccounts(rows, day).every((r) => r.group === 'Held'));
  assert.throws(() => importAccounts(text + '\n' + csvString([line])), /2000/);
});
