/* ---------- v17: new look, command palette, new dashboard, visual question builder, insights, presentation mode ----------
   Loaded LAST (it also starts the app). Every feature here works with the existing database: no SQL update needed. */
let APP_VERSION = 18;                                     // raised by later modules
PREF_DEFAULTS.qmode = 'vis';                                    // question editor: visual or text

/* ----- small helpers ----- */
const UI = {
  search:'<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  check:'<path d="M20 6L9 17l-5-5"/>', warn:'<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', x:'<path d="M18 6L6 18M6 6l12 12"/>',
  up:'<path d="M12 19V5M5 12l7-7 7 7"/>', down:'<path d="M12 5v14M19 12l-7 7-7-7"/>', copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash:'<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  users:ICON.Users, file:ICON.Surveys, cam:ICON.Scan, chart:ICON.Results, clock:ICON.Activity, ok:ICON.Verify,
  globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  bolt:'<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>', play:'<path d="M5 3l14 9-14 9z"/>', spark:'<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  left:'<path d="M15 18l-6-6 6-6"/>', right:'<path d="M9 18l6-6-6-6"/>', expand:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  undo:'<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>', redo:'<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/>',
  book:'<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>', pause:'<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', print:'<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  star:'<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>', megaphone:'<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1zM16 8a5 5 0 0 1 0 8"/>', list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  key:ICON.Keyboard, gift:'<path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>'
};
const svgI = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI[n] || ICON[n] || ''}</svg>`;
const wait = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(sel, ms = 8000) { for (let t = 0; t < ms; t += 80) { const e = $(sel); if (e) return e; await wait(80) } return null }
const isDark = () => document.documentElement.dataset.theme === 'dark';
function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  if (s < 2592000) return `${Math.floor(s / 86400)} days ago`;
  return day(d);
}
const nameOf = email => { const w = String(email || '').split('@')[0].split(/[._\-+0-9]+/).filter(Boolean)[0] || ''; return w ? w[0].toUpperCase() + w.slice(1) : '' };
const initials = email => { const p = String(email || '?').split('@')[0].split(/[._\-+]+/).filter(Boolean); return ((p[0]?.[0] || '?') + (p[1]?.[0] || '')).toUpperCase() };
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

/* ----- Toasts with an icon and a kind ----- */
toast = function (msg, kind) {
  $$('.toast').forEach(x => x.remove());
  kind ||= /could not|not allowed|error|failed|offline|wrong/i.test(msg) ? 'bad' : /^(no |nothing|there are no)/i.test(msg) ? 'info' : 'ok';
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.setAttribute('role', 'status');
  t.innerHTML = svgI(kind === 'bad' ? 'warn' : kind === 'info' ? 'info' : 'check') + '<span></span>';
  t.querySelector('span').textContent = msg;
  document.body.append(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 2900);
};

/* ----- Modal dialog ----- */
function modal(title, html, cls = '') {
  $$('.modal-back').forEach(m => m.close?.());
  const back = document.createElement('div'); back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h3>${esc(title)}</h3><button class="ghost icon" data-x aria-label="Close">${svgI('x')}</button></div><div class="modal-body">${html}</div></div>`;
  const prev = document.activeElement;
  const close = () => { back.remove(); removeEventListener('keydown', esc_); prev?.focus?.() };
  const esc_ = e => { if (e.key === 'Escape') { e.stopPropagation(); close() } };
  back.close = close;
  back.onclick = e => { if (e.target === back || e.target.closest('[data-x]')) close() };
  addEventListener('keydown', esc_);
  document.body.append(back);
  setTimeout(() => (back.querySelector('[autofocus]') || back.querySelector('[data-x]'))?.focus(), 30);
  return back;
}

/* ----- One tooltip for every chart: bars carry data-v (value) and data-l (label) ----- */
const tip = document.createElement('div'); tip.className = 'vtip'; tip.hidden = true; tip.innerHTML = '<b></b><span></span>';
document.body.append(tip);
function showTip(el, x, y) {
  tip.querySelector('b').textContent = el.dataset.v; tip.querySelector('span').textContent = el.dataset.l || '';
  tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px';
  tip.style.top = Math.max(6, y - h - 12) + 'px';
}
addEventListener('pointermove', e => { const el = e.target.closest?.('[data-v]'); if (el) showTip(el, e.clientX, e.clientY); else tip.hidden = true }, {passive:true});
addEventListener('focusin', e => { const el = e.target.closest?.('[data-v]'); if (el) { const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top) } else tip.hidden = true });
addEventListener('scroll', () => tip.hidden = true, {passive:true});

/* Vertical bar chart (one series). data: [{v, label, tick}] */
function vbars(data, {h = 150, unit = 'response(s)', every = 1} = {}) {
  const max = Math.max(1, ...data.map(d => d.v)), nice = max <= 4 ? max : Math.ceil(max / 4) * 4;
  return `<div class="vchart" style="--h:${h}px"><div class="vgrid" aria-hidden="true"><span><em>${nice}</em></span><span><em>${nice / 2}</em></span><span><em>0</em></span></div>
    <div class="vbars">${data.map((d, k) => `<div class="vcol" tabindex="0" data-v="${d.v} ${unit}" data-l="${esc(d.label)}" aria-label="${esc(d.label)}: ${d.v}"><i style="height:${d.v / nice * 100}%"></i><small>${k % every === 0 || k === data.length - 1 ? esc(d.tick ?? '') : ''}</small></div>`).join('')}</div></div>
    <details class="asTable"><summary>Show as table</summary><div class="tbl"><table><tr><th>When</th><th>Count</th></tr>${data.map(d => `<tr><td>${esc(d.label)}</td><td>${d.v}</td></tr>`).join('')}</table></div></details>`;
}
const DAYNAME = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const lastDays = n => Array.from({length:n}, (_, k) => { const d = new Date(); d.setDate(d.getDate() - n + 1 + k); return day(d) });

/* ----- Donut (categorical, validated colour order) ----- */
function donut(t) {
  const surf = 'var(--card)'; let at = 0;
  const gap = t.lines.filter(l => l.Votes).length > 1 ? .6 : 0;
  const stops = t.lines.map((l, i) => { const from = at; at += t.votes ? l.Votes / t.votes * 100 : 0; return l.Votes ? `var(--c${i + 1}) ${from}% ${Math.max(from, at - gap)}%, ${surf} ${Math.max(from, at - gap)}% ${at}%` : '' }).filter(Boolean).join(',');
  return `<div class="donut-wrap"><div class="donut" role="img" aria-label="Doughnut chart of ${esc(t.q.text)}" style="background:${t.votes ? `conic-gradient(${stops})` : 'var(--line)'}"><span><b>${t.base}</b><small>people</small></span></div>
    <div class="legend2">${t.lines.map((l, i) => `<div><i style="background:var(--c${i + 1})"></i><span>${esc(l.Answer)}</span><b>${l.Votes}</b><small>${l.Percentage}%</small></div>`).join('')}</div></div>`;
}

/* ----- Navigation helpers ----- */
const goPage = n => $(`nav button[data-n="${n}"]`)?.click();
async function openResults(surveyId, find) {
  let old = null; try { old = localStorage.getItem('pref:survey'); localStorage.setItem('pref:survey', JSON.stringify(surveyId)) } catch {}
  if (find) window.pendingFind = find;
  goPage('Results');
  await waitFor('#s');
  try { old === null ? localStorage.removeItem('pref:survey') : localStorage.setItem('pref:survey', old) } catch {}
}

/* ---------- Dashboard ---------- */
dashboard = async function () {
  await load();
  const all = await allResponses(), now = new Date(), today = day(now); window.dashAll = all;
  const live = surveys.filter(x => !x.archived), countOf = id => all.filter(r => r.survey_id === id).length;
  const byDay = {}; all.forEach(r => { const d = day(r.created_at); byDay[d] = (byDay[d] || 0) + 1 });
  const d30 = lastDays(30), last7 = d30.slice(23).reduce((a, d) => a + (byDay[d] || 0), 0), prev7 = d30.slice(16, 23).reduce((a, d) => a + (byDay[d] || 0), 0);
  const tdy = byDay[today] || 0, yst = byDay[d30[28]] || 0, partial = all.filter(r => r.answers.includes(null)).length, online = all.filter(r => r.source === 'online').length;
  const hr = now.getHours(), greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
  const delta = (a, b, word) => { if (!a && !b) return `<span class="delta flat">No change ${word}</span>`; if (!b) return `<span class="delta up">${svgI('up')}New ${word}</span>`; const p = Math.round((a - b) / b * 100); return `<span class="delta ${p > 0 ? 'up' : p < 0 ? 'down' : 'flat'}">${p ? svgI(p > 0 ? 'up' : 'down') : ''}${p > 0 ? '+' : ''}${p}% ${word}</span>` };
  const stale = role === 'admin' && all.length && +pref('backup') > 0 && Date.now() - (+localStorage.getItem('lastBackup') || 0) > +pref('backup') * 864e5 && Date.now() > (+localStorage.getItem('snoozeBackup') || 0);
  const acts = [['Scan', 'Scan sheets', 'cam'], ['Surveys', 'New survey', 'plus'], ['Results', 'View results', 'chart']].filter(([n]) => $(`nav button[data-n="${n}"]`));
  const kpi = (icon, label, value, sub, tone = '') => `<section class="kpi ${tone}"><div class="kpi-i">${svgI(icon)}</div><div><small>${label}</small><b>${value}</b>${sub}</div></section>`;
  const recent = [...all].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 7);
  main.innerHTML = `<section class="hero2"><div><p class="eyebrow">${now.toLocaleDateString(pref('lang') === 'fil' ? 'fil-PH' : undefined, {weekday:'long', day:'numeric', month:'long', year:'numeric'})}</p>
      <h2>${greet}${nameOf(me.email) ? ', ' + esc(nameOf(me.email)) : ''}</h2>
      <p class="lead">${tdy ? `<b>${tdy}</b> sheet(s) saved today.` : 'No sheets saved yet today.'} ${live.filter(x => x.online).length ? `${live.filter(x => x.online).length} survey(s) are taking answers online.` : ''}</p></div>
      <div class="hero-actions">${acts.map(([n, t, i]) => `<button data-go="${n}">${svgI(i)}${t}</button>`).join('')}</div>
      <label class="hero-find">${svgI('search')}<input id="fsheet" placeholder="Find a sheet: type its ID, e.g. Purok1-007, then press Enter" autocomplete="off" aria-label="Find a sheet"></label></section>
    ${stale ? `<section class="flag notice"><div class="notice-i">${svgI('warn')}</div><div><b>Back up your data</b><p class="muted">No backup was downloaded in the last ${pref('backup')} days. A backup file lets you restore everything if something goes wrong.</p><div class="row"><button data-go="Results">Go to Results to back up</button><button class="ghost" id="snz">Remind me tomorrow</button></div></div></section>` : ''}
    <div class="kpis">
      ${kpi('chart', 'Saved responses', all.length, `<span class="delta flat">${last7} in the last 7 days</span>`)}
      ${kpi('clock', 'Saved today', tdy, delta(tdy, yst, 'vs yesterday'))}
      ${kpi('bolt', 'Last 7 days', last7, delta(last7, prev7, 'vs the week before'))}
      ${kpi('file', 'Active surveys', live.length, `<span class="delta flat">${surveys.reduce((n, x) => n + x.questions.length, 0)} question(s) in all</span>`)}
      ${kpi('ok', 'Complete sheets', all.length ? pct(all.length - partial, all.length) + '%' : '—', partial ? `<span class="delta warn">${svgI('warn')}${partial} partly scanned</span>` : '<span class="delta up">' + svgI('check') + 'Nothing missing</span>', partial ? 'warn' : '')}
      ${kpi('globe', 'Online answers', online, `<span class="delta flat">${pct(online, all.length)}% of all answers</span>`)}
    </div>
    <div class="grid2">
      <section><div class="sec-head"><h3>Responses over time</h3><div class="tabs mini" role="group" aria-label="Range"><button data-rng="14" class="on">14 days</button><button data-rng="30">30 days</button></div></div><div id="dchart"></div></section>
      <section><div class="sec-head"><h3>Latest sheets</h3></div>${recent.length ? `<ul class="feed">${recent.map(r => { const s = surveys.find(x => x.id === r.survey_id); return `<li><button class="feed-row" data-find="${esc(r.sheet_id)}" data-sv="${r.survey_id}"><span class="av ${r.source === 'online' ? 'web' : ''}">${svgI(r.source === 'online' ? 'globe' : 'file')}</span><span class="feed-t"><b>${esc(r.sheet_id)}</b><small>${esc(s?.title || 'Deleted survey')}</small></span><span class="feed-m"><small>${ago(r.created_at)}</small>${r.answers.includes(null) ? '<span class="badge warn">Partial</span>' : r.source === 'online' ? '<span class="badge online">Online</span>' : ''}</span></button></li>` }).join('')}</ul>` : `<div class="empty">${svgI('file')}<p>No sheets saved yet.</p></div>`}</section>
    </div>
    <section><div class="sec-head"><h3>Surveys</h3><small class="muted">Tap a survey to see its results</small></div>
      ${live.length ? `<div class="svgrid">${live.map(x => { const n = countOf(x.id), last = all.filter(r => r.survey_id === x.id).reduce((m, r) => r.created_at > m ? r.created_at : m, ''); return `<button class="svcard" data-sv="${x.id}"><span class="svt">${esc(x.title)}</span><span class="svm">${x.online ? '<span class="badge online">Online</span>' : ''}<small>${x.questions.length} question(s)</small></span><span class="svn"><b>${n}</b> response(s)${x.target ? ` of ${x.target}` : ''}</span>${x.target ? `<span class="meter" role="progressbar" aria-valuenow="${pct(n, x.target)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, pct(n, x.target))}%"></i></span><small class="muted">${Math.min(100, pct(n, x.target))}% of target</small>` : ''}<small class="muted">${last ? 'Last answer ' + ago(last) : 'No answers yet'}</small></button>` }).join('')}</div>` : `<div class="empty">${svgI('file')}<p>No surveys yet.</p>${role === 'admin' ? '<button data-go="Surveys">Create your first survey</button>' : ''}</div>`}</section>
    <div id="crew"></div>
    ${surveys.length ? `<section><div class="sec-head"><h3>Answers by question</h3></div><select id="ds" aria-label="Survey">${options(surveys)}</select></section><div id="dc" class="donuts"></div>` : ''}`;
  const chart = n => { const ds = lastDays(n); $('#dchart').innerHTML = vbars(ds.map(d => { const x = new Date(d + 'T12:00'); return {v:byDay[d] || 0, label:`${DAYNAME[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}`, tick:String(x.getDate())} }), {every:n > 14 ? 3 : 1}) };
  chart(14);
  main.querySelector('[aria-label="Range"]').onclick = e => { const b = e.target.closest('[data-rng]'); if (!b) return; $$('[data-rng]').forEach(x => x.classList.toggle('on', x === b)); chart(+b.dataset.rng) };
  $$('[data-go]').forEach(b => b.onclick = () => goPage(b.dataset.go));
  $$('.svcard').forEach(b => b.onclick = () => openResults(b.dataset.sv));
  $$('.feed-row').forEach(b => b.onclick = () => openResults(b.dataset.sv, b.dataset.find));
  if ($('#snz')) $('#snz').onclick = () => { try { localStorage.setItem('snoozeBackup', Date.now() + 864e5) } catch {} $('#snz').closest('section').remove(); toast('OK, I will remind you tomorrow') };
  $('#fsheet').onkeydown = e => { const v = e.target.value.trim(); if (e.key === 'Enter' && v) { const r = all.find(x => x.sheet_id.toLowerCase() === v.toLowerCase()); openResults(r?.survey_id || pref('survey'), v) } };
  const draw = () => {
    const sv = surveys.find(x => x.id === $('#ds')?.value); if (!sv) return;
    const t = tally(sv, all.filter(r => r.survey_id === sv.id)).filter(x => x.q.type !== 'text');
    $('#dc').innerHTML = t.map(x => `<section><b class="qtitle"><span class="qn">${x.n}</span>${esc(x.q.text)}</b>${donut(x)}</section>`).join('') || '<section class="muted">This survey has only written questions.</section>';
  };
  if ($('#ds')) { $('#ds').onchange = draw; draw() }
  if (role === 'admin') {
    const people = await db.from('profiles').select('id,email'), names = {online:'Online form (shared link)', ...Object.fromEntries((people.data || []).map(p => [p.id, p.email]))};
    const by = {}; all.forEach(r => { const k = r.source === 'online' ? 'online' : r.verified_by || 'unknown'; by[k] = (by[k] || 0) + 1 });
    const list = Object.entries(by).sort((a, b) => b[1] - a[1]), top = Math.max(1, ...list.map(x => x[1]));
    if ($('#crew')) $('#crew').innerHTML = `<section><div class="sec-head"><h3>Sheets saved by each person</h3></div>${list.map(([k, n]) => `<div class="crew"><span class="av">${k === 'online' ? svgI('globe') : esc(initials(names[k]))}</span><div><div class="crew-t"><span>${esc(names[k] || 'Unknown user')}</span><b>${n}</b></div><div class="meter"><i style="width:${n / top * 100}%"></i></div></div></div>`).join('') || '<p class="muted">Nothing yet.</p>'}</section>`;
  }
};

/* ---------- Surveys page: list toolbar, status chips, tidy actions, collapsible "new survey" form ---------- */
const baseManage17 = manage;
manage = async function (edit) {
  await baseManage17(edit);
  if (!$('#q')) return;
  questionBuilder();
  if (edit) return;
  const form = main.querySelector('section'), cards = $$('main > section').filter(s => s.querySelector('[data-p]'));
  if (cards.length) {
    form.classList.add('newform', 'collapsed');
    form.insertAdjacentHTML('beforebegin', `<div class="pagehead"><div><h2>Surveys</h2><p class="muted">${cards.length} survey(s). Print sheets, share links and edit questions.</p></div><button id="nfopen">${svgI('plus')}New survey</button></div>`);
    $('#nfopen').onclick = () => { form.classList.toggle('collapsed'); if (!form.classList.contains('collapsed')) { form.scrollIntoView({behavior:'smooth', block:'start'}); setTimeout(() => $('#t')?.focus(), 250) } };
  }
  if (!cards.length) return;
  cards[0].insertAdjacentHTML('beforebegin', `<div class="listbar"><label class="searchbox">${svgI('search')}<input id="sfind" placeholder="Search surveys" aria-label="Search surveys"></label><div class="tabs" role="group" aria-label="Show">${[['all', 'All'], ['active', 'Active'], ['online', 'Online'], ['archived', 'Archived']].map(([k, v], i) => `<button data-sf="${k}" class="${i ? '' : 'on'}">${v}</button>`).join('')}</div></div><p id="snone" class="muted" hidden>No survey matches.</p>`);
  let lastBy = {}; try {                                          // when each survey last got an answer (light query)
    for (let from = 0;; from += 1000) { const r = await db.from('responses').select('survey_id,created_at').order('created_at').range(from, from + 999); if (r.error) break; r.data.forEach(x => lastBy[x.survey_id] = x.created_at); if (r.data.length < 1000) break }
  } catch {}
  cards.forEach(card => {
    const s = surveys.find(x => x.id === card.querySelector('[data-p]').dataset.p); if (!s) return;
    card.classList.add('scard'); card.dataset.status = s.archived ? 'archived' : 'active'; card.dataset.online = s.online ? '1' : ''; card.dataset.title = s.title.toLowerCase();
    const closed = s.closes_at && new Date(s.closes_at) < new Date();
    const b = card.querySelector('b'); b.classList.add('sc-title');
    b.insertAdjacentHTML('afterend', `<span class="sc-chips">${s.archived ? '<span class="badge">Archived</span>' : ''}${s.online && !closed ? '<span class="badge online">Taking answers online</span>' : ''}${closed ? '<span class="badge warn">Closed</span>' : ''}${s.results_public ? '<span class="badge">Live results</span>' : ''}<small class="muted">${lastBy[s.id] ? 'Last answer ' + ago(lastBy[s.id]) : 'No answers yet'}</small></span>`);
    card.querySelector(':scope > .badge.online')?.remove();
    for (let n = card.querySelector('.sc-chips').nextSibling; n && n.nodeName !== 'SMALL'; ) { const nx = n.nextSibling; if (n.nodeType === 3 || n.nodeName === 'BR') n.remove(); n = nx }
    const more = document.createElement('details'); more.className = 'kebab';
    more.innerHTML = `<summary class="btn ghost">More…</summary><div class="menu"></div>`;
    ['[data-c]', '[data-a]', '[data-d]'].forEach(sel => { const x = card.querySelector(sel); if (x) more.lastChild.append(x) });
    const res = document.createElement('button'); res.className = 'ghost'; res.innerHTML = svgI('chart') + 'Results'; res.onclick = () => openResults(s.id);
    const ed = card.querySelector('[data-e]'); ed.classList.add('ghost'); ed.after(res); res.after(more);
  });
  const filter = () => {
    const q = $('#sfind').value.trim().toLowerCase(), f = $('[data-sf].on').dataset.sf; let shown = 0;
    cards.forEach(c => { const v = c.dataset.title?.includes(q) && (f === 'all' || (f === 'online' ? c.dataset.online : c.dataset.status === f)); c.hidden = !v; shown += v });
    $('#snone').hidden = !!shown;
  };
  $('#sfind').oninput = filter;
  $$('[data-sf]').forEach(b => b.onclick = () => { $$('[data-sf]').forEach(x => x.classList.toggle('on', x === b)); filter() });
};
document.addEventListener('click', e => { $$('details.kebab[open]').forEach(d => { if (!d.contains(e.target)) d.open = false }) });

/* ---------- Visual question builder (keeps the text box as the single source of truth) ---------- */
const TLABEL = {single:'One answer', multi:'Several answers', yesno:'Yes / No', rating:'Rating 1 to 5', likert:'Agree / Disagree', text:'Written answer'};
function looseParse(text) {
  const out = [];
  text.split('\n').filter(l => l.trim()).forEach(line0 => {
    let line = line0, cond = null; const m = line.match(IF_RE); if (m) { cond = {n:+m[1], c:m[2]}; line = line.slice(0, m.index) }
    let [type, qt = '', c = ''] = line.split('|').map(x => x.trim());
    if (!TYPES.includes(type)) { if (line.includes('|')) type = 'single'; else { qt = line.trim(); type = 'text' } }
    const q = {type, text:qt, choices:PRESET[type] ? [...PRESET[type]] : type === 'text' ? [] : c.split(';').map(x => x.trim()).filter(Boolean)};
    if (cond) { const par = out[cond.n - 1]; if (par && par.type !== 'text') { const ci = /^\d+$/.test(cond.c) ? +cond.c - 1 : par.choices.findIndex(x => x.toLowerCase() === cond.c.toLowerCase()); if (ci >= 0) q.cond = {p:par, c:ci} } }
    out.push(q);
  });
  return out;
}
const cleanT = s => String(s ?? '').replace(/[|\n\r]/g, '/').replace(/\{/g, '(').replace(/\}/g, ')').trim();
const cleanC = s => cleanT(s).replace(/;/g, ',');
const builderText = Q => Q.map((q, i) => {
  let l = `${q.type} | ${cleanT(q.text)}`;
  if (q.type === 'single' || q.type === 'multi') l += ' | ' + q.choices.map(cleanC).filter(Boolean).join('; ');
  if (q.cond) { const pi = Q.indexOf(q.cond.p); if (pi >= 0 && pi < i && q.cond.p.choices[q.cond.c] != null) l += ` {if ${pi + 1}: ${cleanC(q.cond.p.choices[q.cond.c])}}` }
  return l;
}).join('\n');

function questionBuilder() {
  const ta = $('#q'), sec = ta.closest('section');
  const help = [...sec.querySelectorAll('p')].find(p => !p.className && !p.id && (p.compareDocumentPosition(ta) & Node.DOCUMENT_POSITION_FOLLOWING));
  const host = document.createElement('div'); host.className = 'qb';
  host.innerHTML = `<div class="qb-bar"><b>Questions</b><div class="qb-right"><span class="qb-hist"><button class="ghost icon" id="qbundo" title="Undo (Ctrl+Z)" aria-label="Undo">${svgI('undo')}</button><button class="ghost icon" id="qbredo" title="Redo (Ctrl+Y)" aria-label="Redo">${svgI('redo')}</button></span><div class="tabs mini" role="group" aria-label="Editor"><button data-qm="vis">Visual editor</button><button data-qm="txt">Type as text</button></div></div></div>
    <div id="qbl"></div><div class="qb-add" id="qbadd"><span class="muted"><small>Add a question:</small></span>${TYPES.map(t => `<button class="ghost" data-add="${t}">${svgI('plus')}${TLABEL[t]}</button>`).join('')}<button class="ghost" id="qblib">${svgI('book')}From my library</button></div><p id="qbmsg" class="qb-msg" role="status"></p>`;
  ta.before(host);
  const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
  let Q = looseParse(ta.value), quiet = false, mode = pref('qmode');
  Object.defineProperty(ta, 'value', {configurable:true, get() { return desc.get.call(this) }, set(v) { desc.set.call(this, v); if (!quiet) { Q = looseParse(v); render(); record() } }});
  let hist = [ta.value], hi = 0, lastT = 0;                                    // undo / redo history of the whole question list
  const updHist = () => { const u = $('#qbundo'), r = $('#qbredo'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1 };
  const record = typing => {
    const v = desc.get.call(ta); if (v === hist[hi]) return;
    const now = Date.now();
    if (typing && lastT && now - lastT < 1200 && hi === hist.length - 1) hist[hi] = v;
    else { hist = hist.slice(0, hi + 1); hist.push(v); if (hist.length > 100) hist.shift(); hi = hist.length - 1 }
    lastT = typing ? now : 0; updHist();
  };
  const travel = d => { const j = hi + d; if (j < 0 || j >= hist.length) return; hi = j; lastT = 0; quiet = true; ta.value = hist[hi]; quiet = false; Q = looseParse(hist[hi]); render(); updHist(); toast(d < 0 ? 'Undone' : 'Redone', 'info') };
  const push = typing => { quiet = true; ta.value = builderText(Q); quiet = false; check(); record(typing === true) };
  const check = () => {
    const p = parseQuestions(ta.value), m = $('#qbmsg'), bad = p.error && Q.length;
    m.className = 'qb-msg ' + (bad ? 'bad' : Q.length ? 'good' : '');
    m.innerHTML = (bad ? svgI('warn') : Q.length ? svgI('check') : '') + '<span></span>';
    m.querySelector('span').textContent = !Q.length ? 'No questions yet. Add one below, start from a template, or import a Word file.' : p.error || `${Q.length} question(s) · ${Math.ceil(Q.length / 10)} printed page(s) per sheet. Ready to save.`;
    $$('.qb-q').forEach(r => r.classList.remove('bad'));
    const ln = p.error?.match(/^Line (\d+)/); if (ln) $(`.qb-q[data-i="${+ln[1] - 1}"]`)?.classList.add('bad');
  };
  const fixConds = () => { let dropped = 0; Q.forEach((q, i) => { if (!q.cond) return; const pi = Q.indexOf(q.cond.p); if (pi < 0 || pi >= i || Math.floor(pi / 10) !== Math.floor(i / 10) || q.cond.p.type === 'text' || q.cond.c >= q.cond.p.choices.length) { delete q.cond; dropped++ } }); if (dropped) toast('A skip rule no longer fit and was removed', 'info') };
  const row = (q, i) => {
    const custom = q.type === 'single' || q.type === 'multi', parents = Q.slice(Math.floor(i / 10) * 10, i).filter(p => p.type !== 'text');
    return `${i && i % 10 === 0 ? `<div class="qb-page"><span>Printed page ${i / 10 + 1} starts here</span></div>` : ''}<div class="qb-q" data-i="${i}">
      <div class="qb-head"><span class="qn">${i + 1}</span><select data-f="type" aria-label="Question type">${TYPES.map(t => `<option value="${t}" ${t === q.type ? 'selected' : ''}>${TLABEL[t]}</option>`).join('')}</select>
        <div class="qb-tools"><button class="ghost icon" data-a="up" title="Move up" aria-label="Move up" ${i ? '' : 'disabled'}>${svgI('up')}</button><button class="ghost icon" data-a="down" title="Move down" aria-label="Move down" ${i < Q.length - 1 ? '' : 'disabled'}>${svgI('down')}</button><button class="ghost icon" data-a="lib" title="Save to my question library" aria-label="Save to my question library">${svgI('book')}</button><button class="ghost icon" data-a="dup" title="Duplicate" aria-label="Duplicate">${svgI('copy')}</button><button class="ghost icon danger-i" data-a="del" title="Delete" aria-label="Delete question">${svgI('trash')}</button></div></div>
      <input data-f="text" value="${esc(q.text)}" placeholder="Type the question" maxlength="200" aria-label="Question ${i + 1}">
      ${custom ? `<div class="qb-ch">${q.choices.map((c, j) => `<div class="qb-c"><span class="mark ${q.type === 'multi' ? 'sq' : ''}"></span><input data-f="ch" data-j="${j}" value="${esc(c)}" placeholder="Choice ${j + 1}" maxlength="60" aria-label="Choice ${j + 1}"><button class="ghost icon" data-a="rmc" data-j="${j}" title="Remove choice" aria-label="Remove choice">${svgI('x')}</button></div>`).join('')}${q.choices.length < 6 ? `<button class="ghost small" data-a="addc">${svgI('plus')}Add choice</button>` : '<small class="muted">Up to 6 choices fit on the printed sheet.</small>'}</div>`
        : q.type === 'text' ? '<div class="qb-line">A line for a written answer</div>' : `<div class="qb-preset">${q.choices.map(c => `<span>${esc(c)}</span>`).join('')}</div>`}
      ${parents.length || q.cond ? `<details class="qb-if" ${q.cond ? 'open' : ''}><summary>${q.cond ? `Asked only if Q${Q.indexOf(q.cond.p) + 1} = ${esc(q.cond.p.choices[q.cond.c] ?? '')}` : 'Ask only if… (skip logic)'}</summary><div class="row"><label>Earlier question <select data-f="cp"><option value="">Always ask this</option>${parents.map(p => `<option value="${Q.indexOf(p)}" ${q.cond?.p === p ? 'selected' : ''}>${Q.indexOf(p) + 1}. ${esc((p.text || '(no text yet)').slice(0, 50))}</option>`).join('')}</select></label>${q.cond ? `<label>was answered <select data-f="cc">${q.cond.p.choices.map((c, j) => `<option value="${j}" ${j === q.cond.c ? 'selected' : ''}>${esc(c || 'Choice ' + (j + 1))}</option>`).join('')}</select></label>` : ''}</div></details>` : ''}
    </div>`;
  };
  const render = () => {
    const open = $$('.qb-if[open]').map(d => d.closest('.qb-q').dataset.i);
    $('#qbl').innerHTML = Q.map(row).join('') || `<div class="empty">${svgI('file')}<p>No questions yet.</p></div>`;
    open.forEach(i => { const d = $(`.qb-q[data-i="${i}"] .qb-if`); if (d) d.open = true });
    check();
  };
  const setMode = m => {
    mode = m; setPref('qmode', m);
    if (m === 'vis') { Q = looseParse(ta.value); render() }
    $$('[data-qm]').forEach(b => b.classList.toggle('on', b.dataset.qm === m));
    ta.hidden = m === 'vis'; if (help) help.hidden = m === 'vis'; $('#qbl').hidden = $('#qbadd').hidden = m !== 'vis';
  };
  host.querySelector('[aria-label="Editor"]').onclick = e => { const b = e.target.closest('[data-qm]'); if (b) { e.preventDefault(); setMode(b.dataset.qm) } };
  ta.addEventListener('input', check);
  $('#qbadd').onclick = e => {
    const b = e.target.closest('[data-add]'); if (!b) return; const t = b.dataset.add;
    Q.push({type:t, text:'', choices:PRESET[t] ? [...PRESET[t]] : t === 'text' ? [] : ['', '']}); push(); render();
    const inp = $(`.qb-q[data-i="${Q.length - 1}"] [data-f="text"]`); inp?.focus(); inp?.scrollIntoView({behavior:'smooth', block:'center'});
  };
  const qOf = e => { const r = e.target.closest('.qb-q'); return r ? [Q[+r.dataset.i], +r.dataset.i] : [] };
  $('#qbl').addEventListener('input', e => {
    const [q] = qOf(e), f = e.target.dataset.f; if (!q || !f) return;
    if (f === 'text') q.text = e.target.value;
    if (f === 'ch') q.choices[+e.target.dataset.j] = e.target.value;
    if (f === 'text' || f === 'ch') push(true);
  });
  $('#qbl').addEventListener('change', e => {
    const [q] = qOf(e), f = e.target.dataset.f; if (!q || !f || f === 'text' || f === 'ch') return;
    if (f === 'type') {
      const t = e.target.value, wasCustom = q.type === 'single' || q.type === 'multi';
      if (wasCustom) q.custom = q.choices;
      q.choices = PRESET[t] ? [...PRESET[t]] : t === 'text' ? [] : (wasCustom ? q.choices : q.custom || (q.choices.length ? [...q.choices] : ['', '']));
      q.type = t; fixConds();
    }
    if (f === 'cp') { if (e.target.value === '') delete q.cond; else q.cond = {p:Q[+e.target.value], c:0} }
    if (f === 'cc') q.cond.c = +e.target.value;
    push(); render();
  });
  $('#qbl').addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return; e.preventDefault();
    const [q, i] = qOf(e), a = b.dataset.a;
    if (a === 'up' || a === 'down') { const j = a === 'up' ? i - 1 : i + 1; [Q[i], Q[j]] = [Q[j], Q[i]]; fixConds() }
    if (a === 'lib') { if (!q.text.trim()) return toast('Type the question first', 'info'); const line = builderText([{...q, cond:undefined}]), L = qLib(); if (L.includes(line)) return toast('Already in your library', 'info'); setQLib([line, ...L].slice(0, 200)); return toast('Saved to your question library') }
    if (a === 'dup') { const c = {...q, choices:[...q.choices]}; Q.splice(i + 1, 0, c); fixConds() }
    if (a === 'del') { if ((q.text.trim() || q.choices.some(Boolean)) && !confirm(`Delete question ${i + 1}?`)) return; Q.splice(i, 1); Q.forEach(x => { if (x.cond?.p === q) delete x.cond }); fixConds() }
    if (a === 'addc') q.choices.push('');
    if (a === 'rmc') { const j = +b.dataset.j; if (q.choices.length <= 2) return toast('A question needs at least 2 choices', 'info'); q.choices.splice(j, 1); Q.forEach(x => { if (x.cond?.p === q) { if (x.cond.c === j) delete x.cond; else if (x.cond.c > j) x.cond.c-- } }) }
    push(); render();
    if (a === 'addc') $(`.qb-q[data-i="${i}"] [data-j="${q.choices.length - 1}"][data-f="ch"]`)?.focus();
    if (a === 'up' || a === 'down') $(`.qb-q[data-i="${a === 'up' ? i - 1 : i + 1}"] [data-a="${a}"]:not(:disabled)`)?.focus();
  });
  $('#qbundo').onclick = e => { e.preventDefault(); travel(-1) }; $('#qbredo').onclick = e => { e.preventDefault(); travel(1) };
  host.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); travel(-1) } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); travel(1) }
  });
  $('#qblib').onclick = e => { e.preventDefault(); libraryPicker(lines => { lines.forEach(l => { const q = looseParse(l)[0]; if (q) Q.push(q) }); push(); render(); toast(`${lines.length} question(s) added`) }) };
  setMode(mode === 'txt' ? 'txt' : 'vis'); updHist();
}
/* Personal question library: questions you reuse, kept on this device */
const qLib = () => { try { return JSON.parse(localStorage.getItem('qlib')) || [] } catch { return [] } };
const setQLib = v => { try { localStorage.setItem('qlib', JSON.stringify(v)) } catch {} };
function libraryPicker(add) {
  const m = modal('My question library', `<p class="muted"><small>Questions you saved with the bookmark button. They stay on this device. Tick the ones to add.</small></p><label class="searchbox">${svgI('search')}<input id="lq" placeholder="Search the library" autofocus aria-label="Search the library"></label><div id="ll" class="liblist"></div><div class="row"><button id="ladd" disabled>Add selected</button><button class="ghost" data-x>Cancel</button></div>`);
  const draw = () => {
    const f = $('#lq').value.trim().toLowerCase(), L = qLib();
    $('#ll').innerHTML = L.map((l, k) => [l, k]).filter(([l]) => l.toLowerCase().includes(f)).map(([l, k]) => { const q = looseParse(l)[0]; return `<div class="libitem"><label><input type="checkbox" value="${k}"><span><b>${esc(q.text)}</b><small class="muted">${TLABEL[q.type]}${q.choices.length && (q.type === 'single' || q.type === 'multi') ? ': ' + esc(q.choices.join(', ')) : ''}</small></span></label><button class="ghost icon" data-rm="${k}" title="Remove from library" aria-label="Remove from library">${svgI('trash')}</button></div>` }).join('')
      || `<div class="empty">${svgI('book')}<p>${L.length ? 'Nothing matches.' : 'Your library is empty. In the visual editor, press the bookmark button on a question to save it here.'}</p></div>`;
    $('#ladd').disabled = !$$('#ll input:checked').length;
  };
  $('#lq').oninput = draw;
  $('#ll').onchange = () => $('#ladd').disabled = !$$('#ll input:checked').length;
  $('#ll').onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; const L = qLib(); L.splice(+b.dataset.rm, 1); setQLib(L); draw() };
  $('#ladd').onclick = () => { const L = qLib(), picked = $$('#ll input:checked').map(x => L[+x.value]); m.close(); add(picked) };
  draw();
}

/* ---------- Results: Insights tab and Presentation mode ---------- */
// The Results page keeps its filtered list private. "Print report" receives it, so we borrow that path.
let grabView = null;
const basePrintReport = printReport;
printReport = function (sv, rows, t, note) { if (grabView) { const g = grabView; grabView = null; return g({sv, rows, t, note}) } return basePrintReport(sv, rows, t, note) };
const currentView = () => new Promise(res => { grabView = res; $('#rep')?.click(); if (grabView) { grabView = null; res(null) } });

const baseResults17 = results;
results = async function () {
  await baseResults17();
  const tabs = $('.tabs'); if (!tabs) return;
  tabs.insertAdjacentHTML('beforeend', `<button data-ins data-xtab="ins">${svgI('spark')}Insights</button>`);
  tabs.insertAdjacentHTML('afterend', `<button class="ghost present-btn" id="present">${svgI('play')}Present</button>`);
  // Only ONE extra tab (Insights, Periods, ...) is active at a time: window.resTab holds which.
  window.resTab = null;
  const render = async () => {
    const v = await currentView(); if (window.resTab !== 'ins') return;
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.hasAttribute('data-ins')));
    $('#r').innerHTML = `<div data-insights>${v ? insights(v) : '<section>No surveys yet.</section>'}</div>`;
  };
  tabs.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; window.resTab = b.dataset.xtab || null; if (window.resTab === 'ins') render() }, true);
  new MutationObserver(() => { if (window.resTab === 'ins' && !$('#r [data-insights]')) render() }).observe($('#r'), {childList:true});
  $('#present').onclick = async () => { const v = await currentView(); if (v) present(v); else toast('No surveys yet', 'info') };
};

function wordCloud(texts) {
  const n = {}; texts.join(' ').toLowerCase().match(/[\p{L}']{3,}/gu)?.forEach(w => { if (!STOP.has(w)) n[w] = (n[w] || 0) + 1 });
  const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 28); if (!top.length) return '<p class="muted">No common words yet.</p>';
  const max = top[0][1];
  return `<div class="cloud">${top.sort((a, b) => a[0].localeCompare(b[0])).map(([w, c]) => `<span data-v="${c}×" data-l="${esc(w)}" tabindex="0" style="font-size:${(.85 + c / max * 1.5).toFixed(2)}em;opacity:${(.55 + c / max * .45).toFixed(2)}">${esc(w)}</span>`).join('')}</div>`;
}
const DIV = ['var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)', 'var(--d5)'];
function divBar(x) {                                                       // 5-point scale as one stacked bar: low (red) to high (blue)
  return `<div class="dbar" role="img" aria-label="${x.lines.map(l => `${l.Answer} ${l.Percentage}%`).join(', ')}">${x.lines.map((l, j) => l.Votes ? `<i style="flex:${l.Votes};background:${DIV[j]};color:var(--dt${j + 1})" data-v="${l.Votes} (${x.votes ? Math.round(l.Votes / x.votes * 100) : 0}%)" data-l="${esc(l.Answer)}">${x.votes && l.Votes / x.votes >= .09 ? Math.round(l.Votes / x.votes * 100) + '%' : ''}</i>` : '').join('')}</div>`;
}
function insights({sv, rows}) {
  if (!rows.length) return `<section><div class="empty">${svgI('spark')}<p>No answers in this selection yet. Insights appear once answers come in.</p></div></section>`;
  const dates = rows.map(r => new Date(r.created_at)).sort((a, b) => a - b), first = dates[0], lastD = dates[dates.length - 1];
  const span = Math.max(1, Math.round((new Date(day(lastD)) - new Date(day(first))) / 864e5) + 1), byDay = {};
  rows.forEach(r => { const d = day(r.created_at); byDay[d] = (byDay[d] || 0) + 1 });
  let series;
  if (span <= 45) series = Array.from({length:span}, (_, k) => { const x = new Date(first); x.setDate(x.getDate() + k); const d = day(x); return {v:byDay[d] || 0, label:`${DAYNAME[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}`, tick:String(x.getDate())} });
  else { const wk = {}; rows.forEach(r => { const x = new Date(r.created_at); x.setDate(x.getDate() - x.getDay()); const d = day(x); wk[d] = (wk[d] || 0) + 1 });
    series = Object.keys(wk).sort().map(d => { const x = new Date(d + 'T12:00'); return {v:wk[d], label:`Week of ${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}`, tick:`${x.getDate()} ${MON[x.getMonth()]}`} }) }
  const wd = Array(7).fill(0), hrs = Array(24).fill(0); rows.forEach(r => { const x = new Date(r.created_at); wd[x.getDay()]++; hrs[x.getHours()]++ });
  const busyD = wd.indexOf(Math.max(...wd)), busyH = hrs.indexOf(Math.max(...hrs)), active = Object.keys(byDay).length;
  const online = rows.filter(r => r.source === 'online').length, done = rows.filter(r => !r.answers.includes(null)).length;
  const t = tally(sv, rows), scales = t.filter(x => ['rating', 'likert'].includes(x.q.type) && x.votes), texts = t.filter(x => x.q.type === 'text' && x.texts.length);
  const h12 = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
  return `<div class="ins-bar"><button class="ghost" data-insprint>${svgI('print')}Print insights</button></div><div class="kpis four">
      <section class="kpi"><div class="kpi-i">${svgI('chart')}</div><div><small>Respondents</small><b>${rows.length}</b><span class="delta flat">${(rows.length / active).toFixed(1)} per active day</span></div></section>
      <section class="kpi"><div class="kpi-i">${svgI('clock')}</div><div><small>Collected over</small><b>${span} day(s)</b><span class="delta flat">${day(first)} to ${day(lastD)}</span></div></section>
      <section class="kpi"><div class="kpi-i">${svgI('bolt')}</div><div><small>Busiest time</small><b>${DAYNAME[busyD]}</b><span class="delta flat">around ${h12(busyH)}</span></div></section>
      <section class="kpi"><div class="kpi-i">${svgI('globe')}</div><div><small>Paper / online</small><b>${rows.length - online} / ${online}</b><span class="delta flat">${pct(done, rows.length)}% complete sheets</span></div></section></div>
    <section><div class="sec-head"><h3>${span <= 45 ? 'Answers per day' : 'Answers per week'}</h3><small class="muted">Hover or tap a bar for the number</small></div>${vbars(series, {every:Math.ceil(series.length / 12)})}</section>
    <div class="grid2"><section><h3>By day of the week</h3>${vbars(wd.map((v, k) => ({v, label:DAYNAME[k], tick:DAYNAME[k]})), {h:110})}</section>
      <section><h3>By time of day</h3>${vbars(hrs.map((v, k) => ({v, label:h12(k), tick:k % 6 === 0 ? h12(k) : ''})), {h:110})}<p class="muted"><small>Plan field work and reminders for the busiest hours.</small></p></section></div>
    ${scales.length ? `<section><div class="sec-head"><h3>Satisfaction at a glance</h3></div><p class="muted"><small>Rating and agree/disagree questions, from the lowest answer (left) to the highest (right). "Positive" is the share who chose one of the top two answers.</small></p>
      <div class="dlegend">${['Lowest', 'Low', 'Middle', 'High', 'Highest'].map((l, j) => `<span><i style="background:${DIV[j]}"></i>${l}</span>`).join('')}</div>
      ${[...scales].sort((a, b) => (b.lines[3].Votes + b.lines[4].Votes) / b.votes - (a.lines[3].Votes + a.lines[4].Votes) / a.votes).map(x => { const pos = pct(x.lines[3].Votes + x.lines[4].Votes, x.votes), neg = pct(x.lines[0].Votes + x.lines[1].Votes, x.votes); return `<div class="srow"><div class="srow-t"><span>${x.n}. ${esc(x.q.text)}</span><span class="muted"><b class="pos">${pos}% positive</b> · ${neg}% negative · average ${x.avg}</span></div>${divBar(x)}</div>` }).join('')}</section>` : ''}
    ${texts.map(x => `<section><h3>${x.n}. ${esc(x.q.text)}</h3><p class="muted"><small>Most used words in ${x.texts.length} written answer(s). Bigger means more often.</small></p>${wordCloud(x.texts)}</section>`).join('')}`;
}

/* Presentation mode: one question per screen, large, for barangay assemblies and meetings */
function present({sv, rows, t, note}) {
  const slides = [{title:true}, ...t];
  let k = 0;
  const box = document.createElement('div'); box.className = 'present'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Presentation');
  const body = x => {
    if (x.title) return `<div class="p-title"><p class="eyebrow">${esc(orgName())}</p><h1>${esc(sv.title)}</h1><p class="p-big"><b>${rows.length}</b> respondent(s)</p>${note ? `<p class="muted">${esc(note)}</p>` : ''}<p class="muted">${esc(sv.location || '')} ${sv.location ? '·' : ''} ${day(new Date())}</p></div>`;
    const head = `<p class="eyebrow">Question ${x.n} of ${t.length}${x.conditional ? ` · asked of ${x.base}` : ''}</p><h2>${esc(x.q.text)}</h2>`;
    if (x.q.type === 'text') return head + (x.texts.length ? `<p class="muted">${x.texts.length} written answer(s). Most used words:</p>${wordCloud(x.texts)}` : '<p class="muted">No written answers yet.</p>');
    const top = Math.max(...x.lines.map(l => l.Votes));
    return head + `<div class="p-bars">${x.lines.map(l => `<div class="p-row ${x.votes && l.Votes === top ? 'lead' : ''}"><span class="p-l">${esc(l.Answer)}</span><span class="p-track"><i style="width:${l.Percentage}%"></i></span><span class="p-v"><b>${l.Percentage}%</b><small>${l.Votes}</small></span></div>`).join('')}</div>${x.avg ? `<p class="p-avg">Average: <b>${x.avg}</b> out of 5</p>` : ''}`;
  };
  const draw = () => {
    box.innerHTML = `<div class="p-top"><span>${esc(sv.title)}</span><span>${k + 1} / ${slides.length}</span><button class="ghost ${auto ? 'on' : ''}" data-p="auto" title="Play the slides by themselves, again and again (for a TV)">${svgI(auto ? 'pause' : 'play')}${auto ? 'Stop auto-play' : 'Auto-play'}</button><button class="ghost icon" data-p="full" aria-label="Full screen" title="Full screen">${svgI('expand')}</button><button class="ghost icon" data-p="x" aria-label="Close" title="Close (Esc)">${svgI('x')}</button></div>
      <div class="p-slide">${body(slides[k])}</div>
      <div class="p-nav"><button class="ghost" data-p="prev" ${k ? '' : 'disabled'}>${svgI('left')}Back</button><div class="p-dots">${slides.map((_, i) => `<i class="${i === k ? 'on' : ''}"></i>`).join('')}</div><button data-p="next" ${k < slides.length - 1 ? '' : 'disabled'}>Next${svgI('right')}</button></div>`;
  };
  let auto = null;
  const close = () => { clearInterval(auto); removeEventListener('keydown', key, true); if (document.fullscreenElement) document.exitFullscreen?.(); box.remove() };
  const move = d => { k = Math.max(0, Math.min(slides.length - 1, k + d)); draw() };
  const key = e => { if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); move(1) } else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); move(-1) } else if (e.key === 'Escape') { e.preventDefault(); close() } else return; e.stopImmediatePropagation() };
  box.onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const a = b.dataset.p; if (a === 'x') close(); if (a === 'prev') move(-1); if (a === 'next') move(1); if (a === 'auto') { if (auto) { clearInterval(auto); auto = null } else auto = setInterval(() => { k = (k + 1) % slides.length; draw() }, 8000); draw() } if (a === 'full') document.fullscreenElement ? document.exitFullscreen?.() : box.requestFullscreen?.().catch(() => {}) };
  let sx = null; box.addEventListener('touchstart', e => sx = e.touches[0].clientX, {passive:true}); box.addEventListener('touchend', e => { if (sx === null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 50) move(d < 0 ? 1 : -1); sx = null });
  addEventListener('keydown', key, true);
  document.body.append(box); draw();
}

/* ---------- Users, activity, account, settings: small upgrades ---------- */
const baseUsers17 = users;
users = async function () {
  await baseUsers17();
  const sels = $$('#ul select'), count = r => sels.filter(s => s.value === r).length;
  $('#us')?.insertAdjacentHTML('afterend', `<div class="rolechips">${['admin', 'encoder', 'verifier', 'viewer'].map(r => `<span class="badge">${count(r)} ${r}</span>`).join('')}</div>`);
};
const baseActivity17 = activity;
activity = async function () {
  await baseActivity17();
  const logs = $$('.log'); if (!logs.length) return;
  const acts = [...new Set(logs.map(l => l.querySelector('b')?.textContent || ''))].sort();
  $('#alog').insertAdjacentHTML('afterend', `<div class="row actfilter"><label class="searchbox">${svgI('search')}<input id="afind" placeholder="Search the log (who, what, sheet ID)" aria-label="Search the log"></label><select id="aact" aria-label="Kind of change"><option value="">Every kind of change</option>${acts.map(a => `<option>${esc(a)}</option>`).join('')}</select></div><p id="acount" class="muted"></p>`);
  logs.forEach(l => { l.dataset.text = l.textContent.toLowerCase(); l.dataset.act = l.querySelector('b')?.textContent || '' });
  const f = () => { const q = $('#afind').value.trim().toLowerCase(), a = $('#aact').value; let n = 0; logs.forEach(l => { const v = l.dataset.text.includes(q) && (!a || l.dataset.act === a); l.hidden = !v; n += v }); $('#acount').textContent = q || a ? `${n} of ${logs.length} shown` : '' };
  $('#afind').oninput = f; $('#aact').onchange = f;
};
const baseAccount17 = account;
account = function () {
  baseAccount17();
  const s = main.querySelector('section'), ROLE = {admin:'Can do everything, including editing and deleting.', encoder:'Can scan and save sheets.', verifier:'Can look up scanned papers.', viewer:'Can look at results.'};
  s.querySelector('h2').insertAdjacentHTML('afterend', `<div class="acct"><span class="av big">${esc(initials(me.email))}</span><div><b>${esc(me.email)}</b><small class="muted">${esc(role)}: ${ROLE[role] || ''}</small></div></div>`);
  s.querySelector('p')?.remove();
  s.insertAdjacentHTML('afterend', `<section><h3>Sign out</h3><p class="muted">Lost a phone, or used a shared computer? Sign out everywhere, including this device.</p><div class="row"><button class="ghost" id="soall">Sign out on all devices</button></div></section>`);
  $('#soall').onclick = async () => { if (!confirm('Sign out on every phone and computer that uses this account?')) return; try { await db.auth.signOut({scope:'global'}) } catch {} location.reload() };
};
const baseSettings17 = settings;
settings = async function () {
  await baseSettings17();
  const about = [...$$('main section')].pop();
  about?.insertAdjacentHTML('beforeend', `<div class="row"><button class="ghost" id="wn">${svgI('gift')}What's new</button><button class="ghost" id="ks">${svgI('key')}Keyboard shortcuts</button></div>`);
  if ($('#wn')) $('#wn').onclick = whatsNew;
  if ($('#ks')) $('#ks').onclick = shortcuts;
};

/* ---------- Command palette (Ctrl+K), shortcuts, what's new ---------- */
function palette() {
  if (!me || $('.cmdk')) return;
  const pages = $$('nav button[data-n]').map(b => b.dataset.n).filter(n => !['More', 'Log out'].includes(n));
  const base = [
    ...pages.map(n => ({g:'Pages', label:n, icon:n, run:() => goPage(n)})),
    ...(pages.includes('Surveys') ? [{g:'Actions', label:'New survey', icon:'plus', run:async () => { goPage('Surveys'); (await waitFor('#nfopen'))?.click(); if (!$('#nfopen')) $('#t')?.focus() }}] : []),
    ...(canScan() ? [{g:'Actions', label:'Type in a response', icon:'Keyboard', run:async () => { goPage('Results'); await wait(400); (await waitFor('#add'))?.click() }}] : []),
    {g:'Actions', label:isDark() ? 'Switch to light theme' : 'Switch to dark theme', icon:isDark() ? 'sun' : 'moon', run:toggleTheme},
    {g:'Actions', label:'Keyboard shortcuts', icon:'key', run:shortcuts},
    {g:'Actions', label:"What's new", icon:'gift', run:whatsNew},
    ...surveys.map(s => ({g:'Survey results', label:s.title + (s.archived ? ' (archived)' : ''), icon:'chart', run:() => openResults(s.id)})),
    ...(window.PALETTE_EXTRA || []).filter(i => !i.when || i.when()),
    {g:'Actions', label:'Log out', icon:'Log out', run:() => goPage('Log out')}
  ];
  const m = modal('Search', `<label class="searchbox big">${svgI('search')}<input id="ck" placeholder="Search pages, surveys, actions or a sheet ID" autocomplete="off" autofocus aria-label="Search"></label><ul id="ckl" class="cklist" role="listbox"></ul><p class="muted ckhelp"><small>↑ ↓ to move · Enter to open · Esc to close</small></p>`, 'cmdk');
  let sel = 0, items = [];
  const draw = () => {
    const q = $('#ck').value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    items = base.filter(i => words.every(w => trText(i.label).toLowerCase().includes(w) || i.label.toLowerCase().includes(w)));
    if (q && /^[\w.\-]{2,}$/.test(q)) items.push({g:'Find', label:`Find sheet "${$('#ck').value.trim()}"`, icon:'search', run:() => { window.pendingFind = $('#ck').value.trim(); openResults(pref('survey'), $('#ck').value.trim()) }});
    sel = Math.min(sel, Math.max(0, items.length - 1)); let g = '';
    $('#ckl').innerHTML = items.map((i, k) => `${i.g !== g ? `<li class="ckg">${esc(g = i.g)}</li>` : ''}<li role="option" data-k="${k}" class="${k === sel ? 'on' : ''}" aria-selected="${k === sel}">${svgI(i.icon)}<span>${esc(i.label)}</span></li>`).join('') || '<li class="ckg">Nothing found</li>';
    $('#ckl li.on')?.scrollIntoView({block:'nearest'});
  };
  const runIt = k => { const i = items[k]; if (!i) return; m.close(); i.run() };
  $('#ck').oninput = () => { sel = 0; draw() };
  $('#ck').onkeydown = e => { if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw() } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw() } else if (e.key === 'Enter') { e.preventDefault(); runIt(sel) } };
  $('#ckl').onclick = e => { const li = e.target.closest('[data-k]'); if (li) runIt(+li.dataset.k) };
  draw();
}
function toggleTheme() { setPref('theme', isDark() ? 'light' : 'dark'); updateChrome(); toast(isDark() ? 'Dark theme on' : 'Light theme on') }
function shortcuts() {
  const k = (keys, what) => `<tr><td>${keys.map(x => `<kbd>${x}</kbd>`).join(' ')}</td><td>${what}</td></tr>`;
  modal('Keyboard shortcuts', `<table class="keys">${k(['Ctrl', 'K'], 'Search pages, surveys and sheets')}${k(['g', 'd'], 'Dashboard')}${k(['g', 's'], 'Scan')}${k(['g', 'v'], 'Verify')}${k(['g', 'r'], 'Results')}${k(['g', 'u'], 'Surveys')}${k(['g', 't'], 'Settings')}${k(['/'], 'Search on this page')}${k(['?'], 'This help')}${k(['←', '→'], 'Previous / next slide when presenting')}</table>`);
}
function whatsNew() {
  try { localStorage.setItem('seenVersion', APP_VERSION) } catch {}
  const f = (i, t, d) => `<li><span class="wn-i">${svgI(i)}</span><div><b>${t}</b><p class="muted">${d}</p></div></li>`;
  modal("What's new in version 17", `<ul class="wn">
    ${f('spark', 'A fresh new look', 'Cleaner pages, clearer buttons, better dark mode and smoother navigation on phones and computers.')}
    ${f('search', 'Quick search (Ctrl+K)', 'Jump to any page, survey or sheet ID from anywhere. On a phone, tap the search button at the top.')}
    ${f('Dashboard', 'New dashboard', 'Today and this week compared with before, the latest sheets, progress for every survey and a 14 or 30 day chart.')}
    ${f('file', 'Visual question editor', 'Build surveys without typing codes: pick a type, type the question and choices, reorder, and set skip rules from a list.')}
    ${f('chart', 'Insights', 'Results > Insights shows answers over time, the busiest days and hours, satisfaction at a glance and word clouds.')}
    ${f('play', 'Present results', 'Results > Present shows one question per screen in large print, for barangay assemblies and meetings.')}
    ${f('clock', 'Searchable activity log', 'Search the log and filter it by the kind of change.')}
  </ul><button id="wnok" autofocus>Got it</button>`, 'wnmodal');
  $('#wnok').onclick = () => $('.modal-back')?.close();
}

/* ---------- Header extras: search button, connection state, user chip, theme toggle ---------- */
function updateChrome() {
  const t = $('#themebtn'); if (t) { t.innerHTML = svgI(isDark() ? 'sun' : 'moon'); t.title = isDark() ? 'Light theme' : 'Dark theme'; t.setAttribute('aria-label', t.title) }
  const n = $('#netdot'); if (n) { n.classList.toggle('off', !navigator.onLine); n.title = navigator.onLine ? 'Online' : 'Offline'; n.querySelector('span').textContent = navigator.onLine ? 'Online' : 'Offline' }
}
function chrome() {
  const brand = $('.brand'); if (!brand || $('#cmdbtn')) return;
  brand.insertAdjacentHTML('afterend', `<div class="hdr-tools"><button id="cmdbtn" class="cmd" aria-label="Search (Ctrl+K)">${svgI('search')}<span>Search…</span><kbd>Ctrl K</kbd></button><button id="themebtn" class="hbtn"></button></div>`);
  $('header').insertAdjacentHTML('beforeend', `<div class="me-chip"><span class="av">${esc(initials(me.email))}</span><div><b>${esc(me.email)}</b><small id="netdot" class="net"><i></i><span></span> · ${esc(role)}</small></div></div>`);
  $('#cmdbtn').onclick = palette; $('#themebtn').onclick = toggleTheme;
  updateChrome();
  addEventListener('online', () => { updateChrome(); toast('Back online') });
  addEventListener('offline', () => { updateChrome(); toast('You are offline. Scanning still works.', 'bad') });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', updateChrome);
  $('nav').addEventListener('click', e => { if (e.target.closest('button[data-n]') && !e.target.closest('.more')) { main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter') } }, true);
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return $('.cmdk') ? $('.modal-back')?.close() : palette() }
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || $('.modal-back') || $('.present')) return;
    if (e.key === '?') { e.preventDefault(); e.stopImmediatePropagation(); shortcuts() }
  }, true);
}

/* ---------- Start the app (moved here from features.js so every module above is in place first) ---------- */
window.bootApp = () => start().then(() => {
  if (typeof me === 'undefined' || !me) return;
  refreshOutbox(); flushOutbox(); chrome();
  if ((+localStorage.getItem('seenVersion') || 0) < APP_VERSION) setTimeout(whatsNew, 900);
});
