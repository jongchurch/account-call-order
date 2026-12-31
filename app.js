const $ = (s) => document.getElementById(s);
const escapeText = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const num = (value, digits = 0) =>
  value == null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: digits });
const money = (value) => (value == null ? '—' : (value < 0 ? '−' : '') + '$' + num(Math.abs(value), 2));
const pct = (v, n = 1) => (v == null ? '—' : num(v * 100, n) + '%');
const sign = (v) => (v > 0 ? '+' : '');
function download(name, txt) {
  const file = URL.createObjectURL(
    new Blob([txt], { type: name.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = file;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(file), 3000);
}
function importPanel(load, example, filename) {
  const dialog = $('importer'),
    input = $('source');
  const message = (msg) => ($('error').textContent = msg);
  $('load').onclick = () => {
    message('');
    input.value = '';
    $('file').value = '';
    dialog.showModal();
  };
  $('cancel').onclick = () => dialog.close();
  $('template').onclick = () => download(filename, example);
  $('pasteExample').onclick = () => {
    input.value = example;
    message('');
  };
  $('file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      if (file.size > 1000000) throw Error('Use a file smaller than 1 MB.');
      input.value = await file.text();
      message('');
    } catch (err) {
      input.value = '';
      message(err.message);
    }
  };
  $('apply').onclick = () => {
    try {
      load(input.value);
      dialog.close();
    } catch (e) {
      message(e.message);
    }
  };
}
const demoCSV = `company,domain,owner,status,callback,task,decision_maker,signal,notes
Studio Finch,studiofinch.example,Maya,prospect,2026-05-17,1,0,0,The team asked for a call after the new intake form went live. Ask who reviews demo requests.
Atlas Freight,atlasfreight.example,Sam,prospect,2026-05-18,1,1,0,The sales lead agreed to review how quote requests get assigned.
Pine & Co,pineco.example,Maya,prospect,,1,1,1,The growth lead is adding paid search in two markets. Ask how regional teams track sales from ads.
Beacon Data,beacondata.example,Sam,prospect,,1,1,0,Marketing ops still reconciles event leads by hand each week.
Rook Software,rooksoftware.example,Maya,prospect,,1,1,1,A new self-serve trial launched. The head of growth owns activation.
Vista Printworks,vistaprintworks.example,Sam,prospect,,1,1,0,The sales director reviews new account assignments on Mondays.
Northline Media,northline.example,Maya,prospect,,1,0,1,The team posted an opening for a paid media analyst. Who signs off on reporting?
Parcel Logic,parcellogic.example,Sam,prospect,,0,1,1,New regional lead announced. Find a concrete problem before sending a pitch.
Blueframe,blueframe.example,Maya,prospect,,1,0,0,The inbound team needs a better handoff. Check which team owns routing.
Relays,relays.example,Sam,prospect,2026-05-21,1,1,1,Requested a follow-up after the budget review.
Folio Digital,foliodigital.example,Maya,open,,1,1,1,An evaluation is already underway.
Vector House,vectorhouse.example,Sam,do_not_contact,2026-05-18,1,1,1,Contact preference changed since the original booking.
Sable Press,sablepress.example,Maya,customer,,1,1,1,Account belongs to the retention team.
Juniper Events,juniperevents.example,Maya,prospect,,1,1,1,Check the company record before assigning.
Juniper Events US,https://www.juniperevents.example/,Sam,prospect,,1,1,1,Second record with another owner.`;
const demoDay = '2026-05-18',
  size = 7;
const titles = ['Call list', 'Find the missing detail', 'Scheduled for later', 'Keep out of outreach'];
let rows = [],
  w = [...weights],
  group = 'Ready',
  selection,
  page = 0,
  ready = [];
function localDay() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
function start(raw = demoCSV, sample = false) {
  rows = importAccounts(raw);
  $('owner').innerHTML =
    '<option value="">All reps</option>' +
    Array.from(new Set(rows.map((x) => x.owner).filter(Boolean)))
      .sort()
      .map((x) => '<option>' + escapeText(x) + '</option>')
      .join('');
  $('find').value = '';
  $('day').value = sample ? demoDay : localDay();
  $('mode').textContent = sample ? 'Sample · 15 accounts' : 'Imported · ' + rows.length + ' rows';
  w = [...weights];
  sliders();
  group = 'Ready';
  refresh(true, true);
}
function sliders() {
  $('tuning').innerHTML = evidence
    .map(
      (e, i) =>
        `<label><span class="row">${e}<output id="v${i}">${w[i]}</output></span><input aria-label="${e}" type="range" min="0" max="5" step="1" value="${w[i]}" data-factor="${i}"></label>`,
    )
    .join('');
}
function refresh(clear = false, initial = false) {
  const date = $('day').value;
  if (!validDay(date)) {
    $('day').setAttribute('aria-invalid', 'true');
    $('count').textContent = 'Choose a valid date';
    $('list').replaceChildren();
    $('inspector').hidden = true;
    $('dist').replaceChildren();
    $('groups').replaceChildren();
    $('export').disabled = true;
    $('pager').hidden = true;
    return;
  }
  $('day').removeAttribute('aria-invalid');
  const term = $('find').value.trim().toLowerCase(),
    rep = $('owner').value;
  const all = rankAccounts(rows, date, w).filter(
    (r) => (!rep || r.owner === rep) && (r.company + ' ' + r.domain).toLowerCase().includes(term),
  );
  if (initial && all.length) group = all[0].group;
  ready = all.filter((r) => r.group === 'Ready');
  $('export').disabled = !ready.length;
  $('export').textContent = 'Save CSV (' + ready.length + ')';
  const totals = groups.map((g) => all.filter((r) => r.group === g).length);
  $('dist').innerHTML = totals.map((n, i) => `<span class="c${i}" style="flex:${n}"></span>`).join('');
  const active = document.activeElement?.dataset.group;
  $('groups').innerHTML = groups
    .map(
      (g, i) =>
        `<button class="c${i}" data-group="${g}" aria-pressed="${g === group}"><i></i>${g} <b>${totals[i]}</b></button>`,
    )
    .join('');
  if (active)
    $('groups')
      .querySelector('[data-group="' + active + '"]')
      .focus({ preventScroll: true });
  $('groupTitle').textContent = titles[groups.indexOf(group)];
  const q = all.filter((r) => r.group === group);
  if (clear) {
    selection = null;
    page = 0;
  }
  const totalPages = Math.ceil(q.length / size);
  page = Math.min(page, Math.max(0, totalPages - 1));
  const batch = q.slice(page * size, (page + 1) * size);
  const r = batch.find((x) => x.id === selection) || batch[0];
  selection = r?.id;
  $('count').textContent = q.length + ' account' + (q.length === 1 ? '' : 's');
  $('pager').hidden = totalPages <= 1;
  $('page').textContent = page + 1 + ' of ' + totalPages;
  $('next').disabled = page + 1 >= totalPages;
  $('prev').disabled = page === 0;
  const restore = document.activeElement?.dataset.id;
  $('list').innerHTML =
    batch
      .map(
        (a, i) =>
          `<button class="entry" data-id="${a.id}" aria-pressed="${a === r}"><span class="rank">${String(i + 1 + page * size).padStart(2, '0')}</span><span><strong>${escapeText(a.company)}</strong><small>${escapeText(a.owner || 'Unassigned')} · ${escapeText(a.reason)}</small></span><span class="point ${a.due && group === 'Ready' ? 'due' : ''}">${a.callback && group !== 'Held' ? a.callback.slice(5).replace('-', '/') : a.score + ' pts'}</span><span aria-hidden="true">›</span></button>`,
      )
      .join('') || '<p class="empty">No accounts here. Check the other lists or change the filters.</p>';
  if (restore)
    $('list')
      .querySelector('[data-id="' + restore + '"]')
      ?.focus({ preventScroll: true });
  const pane = $('inspector');
  pane.hidden = !r;
  if (!r) return;
  const cap = w.reduce((a, b) => a + b, 0);
  pane.innerHTML = `<div><span class="over">Account brief · #${r.id}</span><h2>${escapeText(r.company)}</h2><p class="sub">${escapeText(r.domain)} · ${escapeText(r.owner || 'Unassigned')}</p></div>
 <div class="tile ${group === 'Held' ? 'blocked' : ''}"><h3>${escapeText(r.reason)}${r.callback && group === 'Ready' ? ' · ' + r.callback : ''}</h3><p class="sub">${r.action}</p></div>
 <div class="stack evidence"><div class="row"><h3>Evidence</h3><strong>${r.score} / ${cap} pts</strong></div>
 ${evidence.map((label, i) => `<div class="row fact"><span><b class="${r.flags[i] ? 'yes' : 'no'}">${r.flags[i] ? '✓' : '–'}</b> ${label}</span><span>+${w[i] * r.flags[i]}</span></div>`).join('')}</div>
 <div class="rule"><span class="over">Rep notes</span><p class="sub note">${escapeText(r.notes || 'No notes yet.')}</p></div>
 <div class="row"><button id="saveBrief">Save brief ↓</button><button id="back" class="quiet">Back to list ↑</button></div>`;
  $('saveBrief').onclick = () =>
    download(
      r.domain + '-brief.txt',
      [
        r.company + ' / ' + r.domain,
        'Working date: ' + date,
        'Rep: ' + (r.owner || 'Unassigned'),
        'Queue: ' + r.group + ' — ' + r.reason,
        'Callback: ' + (r.callback || 'None'),
        'Next step: ' + r.action,
        '',
        ...evidence.map((e, i) => e + ': ' + (r.flags[i] ? 'Yes' : 'No') + ' (+' + w[i] * r.flags[i] + ')'),
        'Score: ' + r.score + ' of ' + cap,
        '',
        r.notes,
      ].join('\n'),
    );
  $('back').onclick = () => $('list').querySelector('[aria-pressed=true]').focus();
}
$('list').onclick = (e) => {
  const button = e.target.closest('[data-id]');
  if (!button) return;
  selection = Number(button.dataset.id);
  refresh();
  $('inspector').focus({ preventScroll: true });
  if (matchMedia('(max-width:920px)').matches) $('inspector').scrollIntoView({ block: 'start' });
};
$('groups').onclick = (e) => {
  const key = e.target.closest('button')?.dataset.group;
  if (key) {
    group = key;
    refresh(true);
  }
};
$('tuning').oninput = (e) => {
  const i = e.target.dataset.factor;
  w[i] = Number(e.target.value);
  $('v' + i).textContent = w[i];
  refresh();
};
$('standard').onclick = () => {
  w = [...weights];
  sliders();
  refresh();
};
$('find').oninput = $('owner').onchange = () => refresh(true, true);
$('day').onchange = () => refresh(true);
$('prev').onclick = () => {
  page--;
  refresh();
};
$('next').onclick = () => {
  page++;
  refresh();
};
$('export').onclick = () =>
  download('ready-' + $('day').value + '.csv', exportReady(ready, $('day').value, w));
$('reset').onclick = () => start(demoCSV, true);
importPanel((raw) => start(raw), demoCSV, 'call-order-sample.csv');
start(demoCSV, true);
