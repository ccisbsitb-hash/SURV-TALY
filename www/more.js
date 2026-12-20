/* ---------- v18: missing sheets, compare periods, target forecast, pinned surveys, saved views, team announcement, print insights ----------
   Loaded LAST and starts the app. No database update needed (the announcement uses the existing app_settings table from v7). */

/* ----- Pinned surveys: shown first everywhere (kept on this device) ----- */
const pins = () => { try { return JSON.parse(localStorage.getItem('pins')) || [] } catch { return [] } };
const isPinned = id => pins().includes(id);
function togglePin(id) {
  const P = pins(), on = !P.includes(id);
  try { localStorage.setItem('pins', JSON.stringify(on ? [id, ...P] : P.filter(x => x !== id))) } catch {}
  const P2 = pins(); surveys.sort((a, b) => (P2.includes(b.id) - P2.includes(a.id)));
  toast(on ? 'Pinned: shown first everywhere' : 'Unpinned', on ? 'ok' : 'info');
  return on;
}
const pinBtn = (id, tag = 'button') => `<${tag} class="pin ${isPinned(id) ? 'on' : ''}" data-pin="${id}" ${tag === 'button' ? '' : 'role="button" tabindex="0"'} title="${isPinned(id) ? 'Unpin' : 'Pin to the top'}" aria-label="${isPinned(id) ? 'Unpin' : 'Pin to the top'}" aria-pressed="${isPinned(id)}">${svgI('star')}</${tag}>`;
const baseLoad18 = load;
load = async function () { await baseLoad18(); const P = pins(); surveys.sort((a, b) => (P.includes(b.id) - P.includes(a.id))) };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pin]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const on = togglePin(b.dataset.pin);
  $$(`[data-pin="${b.dataset.pin}"]`).forEach(x => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); x.title = on ? 'Unpin' : 'Pin to the top' });
}, true);
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('span[data-pin]')) { e.preventDefault(); e.target.click() } }, true);

/* ----- Target forecast ----- */
function forecast(rows, target) {
  if (!target) return null;
  const n = rows.length;
  if (n >= target) return {done:true, text:'Target reached'};
  const since = Date.now() - 14 * 864e5, recent = rows.filter(r => new Date(r.created_at) >= since).length;
  if (!recent) return {text:'No answers in the last 14 days, so there is no finish date yet.'};
  const per = recent / 14, days = Math.ceil((target - n) / per), d = new Date(Date.now() + days * 864e5);
  return {text:`At ${per.toFixed(1)} a day, the target is reached in about ${days} day(s), around ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}.`, days};
}

/* ----- Dashboard: announcement, pins, forecast ----- */
const baseDashboard18 = dashboard;
dashboard = async function () {
  await baseDashboard18();
  const all = window.dashAll || [], hero = $('.hero2');
  // Team announcement (admins post; everyone signed in sees it)
  const ann = orgCfg.announcement, at = orgCfg.announcement_at || '', hidden = localStorage.getItem('annHide') === at && at;
  if (ann && !hidden) hero?.insertAdjacentHTML('afterend', `<section class="announce" role="note"><div class="ann-i">${svgI('megaphone')}</div><div class="ann-b"><b>Announcement</b><p class="ann-t"></p><small class="muted">${at ? 'Posted ' + ago(at) : ''}</small></div><div class="ann-a">${role === 'admin' ? `<button class="ghost small" id="annEdit">Edit</button>` : ''}<button class="ghost small" id="annHide">Hide</button></div></section>`);
  else if (role === 'admin' && orgReady) hero?.querySelector('.hero-actions')?.insertAdjacentHTML('beforeend', `<button id="annEdit">${svgI('megaphone')}Post announcement</button>`);
  const t = $('.ann-t'); if (t) t.textContent = ann;
  if ($('#annHide')) $('#annHide').onclick = () => { try { localStorage.setItem('annHide', at) } catch {} $('.announce')?.remove(); toast('Hidden until a new announcement is posted', 'info') };
  if ($('#annEdit')) $('#annEdit').onclick = announceEditor;
  // Pins and forecast on each survey card
  $$('.svcard').forEach(c => {
    const s = surveys.find(x => x.id === c.dataset.sv); if (!s) return;
    const w = document.createElement('div'); w.className = 'svwrap'; c.before(w); w.append(c); w.insertAdjacentHTML('beforeend', pinBtn(s.id));
    const f = forecast(all.filter(r => r.survey_id === s.id), s.target);
    if (f) c.insertAdjacentHTML('beforeend', `<small class="fc ${f.done ? 'done' : ''}">${svgI(f.done ? 'check' : 'clock')}<span></span></small>`), c.querySelector('.fc span').textContent = f.text;
    if (f?.done && !localStorage.getItem('goal:' + s.id)) { try { localStorage.setItem('goal:' + s.id, 1) } catch {} setTimeout(() => toast(`Target reached for “${s.title}”!`), 600) }
  });
};
function announceEditor() {
  const m = modal('Team announcement', `<p class="muted"><small>Shown at the top of the Dashboard for everyone who signs in to this system (not on public survey pages). Up to 600 characters.</small></p>
    <textarea id="annTx" maxlength="600" rows="5" placeholder="Example: Field work in Purok 4 this Saturday, 8 AM. Bring 50 sheets each." autofocus></textarea><p class="muted"><small id="annN"></small></p>
    <div class="row"><button id="annSave">Post</button>${orgCfg.announcement ? '<button class="ghost danger-i" id="annDel">Remove announcement</button>' : ''}<button class="ghost" data-x>Cancel</button></div>`);
  const tx = $('#annTx'); tx.value = orgCfg.announcement || '';
  const n = () => $('#annN').textContent = `${tx.value.length} / 600`; tx.oninput = n; n();
  const done = async msg => { await loadOrg(); m.close(); toast(msg); goPage('Dashboard') };
  $('#annSave').onclick = async () => {
    const v = tx.value.trim(); if (!v) return toast('Type the announcement first', 'info');
    const now = new Date().toISOString();
    try { ok(await db.from('app_settings').upsert([{key:'announcement', value:v, updated_at:now}, {key:'announcement_at', value:now, updated_at:now}], {onConflict:'key'})) } catch { return }
    audit('Posted announcement', v); done('Announcement posted');
  };
  if ($('#annDel')) $('#annDel').onclick = async () => {
    if (!confirm('Remove the announcement for everyone?')) return;
    try { ok(await db.from('app_settings').delete().in('key', ['announcement', 'announcement_at'])) } catch { return }
    audit('Removed announcement'); done('Announcement removed');
  };
}

/* ----- Surveys page: pin button on each card ----- */
const baseManage18 = manage;
manage = async function (edit) {
  await baseManage18(edit);
  $$('.scard').forEach(c => { const id = c.querySelector('[data-p]')?.dataset.p; if (id) c.querySelector('.sc-title')?.insertAdjacentHTML('afterbegin', pinBtn(id)) });
};

/* ----- Verify page: which numbered sheets are still missing? ----- */
const baseVerify18 = verify;
verify = async function () {
  await baseVerify18();
  const last = (() => { try { return JSON.parse(localStorage.getItem('missingForm')) || {} } catch { return {} } })();
  main.querySelector('section').insertAdjacentHTML('afterend', `<section id="msec"><div class="sec-head"><h3>${svgI('list')}Which numbered sheets are missing?</h3></div>
    <p class="muted"><small>For sheets printed with numbers (Surveys > Print sheets > Number the sheets). Type the same prefix and the numbers you printed to see which sheets have not been scanned yet.</small></p>
    <div class="row"><label>Prefix <input id="mpre" maxlength="10" placeholder="Purok1-" value="${esc(last.pre || '')}"></label><label>From <input id="mfrom" type="number" min="0" max="99999" value="${esc(last.from ?? 1)}"></label><label>To <input id="mto" type="number" min="0" max="99999" placeholder="150" value="${esc(last.to ?? '')}"></label><button id="mgo">${svgI('search')}Check</button></div><div id="mout"></div></section>`);
  $('#mto').onkeydown = e => { if (e.key === 'Enter') $('#mgo').click() };
  $('#mgo').onclick = async () => {
    const pre = $('#mpre').value.trim(), a = Math.floor(+$('#mfrom').value), b = Math.floor(+$('#mto').value);
    if (!/^[\w.\-]{0,10}$/.test(pre)) return alert('The prefix can only use letters, numbers, dash, dot and underscore (up to 10 characters).');
    if (!(a >= 0) || !(b >= a) || $('#mto').value === '') return alert('Type the first and last sheet number, for example 1 to 150.');
    if (b - a >= 3000) return alert('Check at most 3000 sheets at a time.');
    try { localStorage.setItem('missingForm', JSON.stringify({pre, from:a, to:b})) } catch {}
    const ids = Array.from({length:b - a + 1}, (_, i) => pre + String(a + i).padStart(3, '0')), found = new Map();
    $('#mout').innerHTML = '<p class="muted">Checking…</p>'; $('#mgo').disabled = true;
    try { for (let i = 0; i < ids.length; i += 300) ok(await db.from('responses').select('sheet_id,answers,survey_id').in('sheet_id', ids.slice(i, i + 300))).forEach(r => found.set(r.sheet_id, r)) }
    catch { return } finally { $('#mgo').disabled = false }
    const missing = ids.filter(x => !found.has(x)), partial = ids.filter(x => found.get(x)?.answers.includes(null)), done = ids.length - missing.length;
    const runs = []; missing.forEach(id => { const n = +id.slice(pre.length), r = runs[runs.length - 1]; if (r && r[1] === n - 1) r[1] = n; else runs.push([n, n]) });
    const name = n => pre + String(n).padStart(3, '0'), runText = runs.map(([x, y]) => x === y ? name(x) : `${name(x)} to ${name(y)}`);
    const svs = [...new Set([...found.values()].map(r => r.survey_id))].map(id => surveys.find(s => s.id === id)?.title).filter(Boolean);
    $('#mout').innerHTML = `<div class="mstats"><div><b>${done}</b><small>of ${ids.length} scanned</small></div><div><b>${missing.length}</b><small>missing</small></div><div><b>${partial.length}</b><small>partly scanned</small></div></div>
      <div class="meter big" role="progressbar" aria-valuenow="${pct(done, ids.length)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct(done, ids.length)}%"></i></div><p class="muted"><small>${pct(done, ids.length)}% done${svs.length ? ' · ' + esc(svs.join(', ')) : ''}</small></p>
      ${missing.length ? `<h3>Not scanned yet</h3><div class="chips mchips">${runText.map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div><div class="row"><button class="ghost" id="mcopy">${svgI('copy')}Copy the missing list</button></div>` : '<p class="summary allgood">Every sheet in this range has been scanned.</p>'}
      ${partial.length ? `<h3>Partly scanned (a page is missing)</h3><p class="muted"><small>Tap one to check it.</small></p><div class="chips">${partial.map(id => `<button class="ghost small" data-chk="${esc(id)}">${esc(id)}</button>`).join('')}</div>` : ''}`;
    if ($('#mcopy')) $('#mcopy').onclick = async () => toast(await copyText(`Missing sheets (${missing.length}):\n${runText.join('\n')}`) ? 'Missing list copied' : 'Could not copy');
    $$('[data-chk]').forEach(x => x.onclick = () => { $('#vid').value = x.dataset.chk; $('#go').click(); scrollTo({top:0, behavior:'smooth'}) });
  };
};

/* ----- Results: saved views, "Compare periods" tab, print insights ----- */
const views = () => { try { return JSON.parse(localStorage.getItem('views')) || [] } catch { return [] } };
const fire = (el, v) => { if (!el) return; el.value = v; el.dispatchEvent(new Event('change', {bubbles:true})) };
let per = null;                                                   // the two periods being compared
const baseResults18 = results;
results = async function () {
  await baseResults18();
  if (!$('#flt')) return;
  // Saved views
  $('#flt').insertAdjacentHTML('beforeend', `<div class="row views"><label>Saved views <select id="vsel"></select></label><button class="ghost" id="vsave">${svgI('book')}Save this view</button><button class="ghost icon" id="vdel" title="Delete the chosen view" aria-label="Delete the chosen view">${svgI('trash')}</button></div>`);
  const fill = sel => { $('#vsel').innerHTML = '<option value="">Choose a saved view…</option>' + views().map((v, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(v.name)}</option>`).join('') };
  fill();
  $('#vsave').onclick = () => {
    const name = prompt('Name for this view (for example: Purok 3, online only, this month)'); if (!name?.trim()) return;
    const v = {name:name.trim().slice(0, 60), s:$('#s').value, f:$('#f').value, t:$('#t').value, src:$('#src').value, fq:$('#fq').value, fa:$('#fa').value};
    const L = views().filter(x => x.name !== v.name); L.unshift(v); try { localStorage.setItem('views', JSON.stringify(L.slice(0, 30))) } catch {}
    fill(0); toast('View saved');
  };
  $('#vdel').onclick = () => { const i = $('#vsel').value; if (i === '') return toast('Choose a view to delete first', 'info'); const L = views(); if (!confirm(`Delete the view “${L[+i].name}”?`)) return; L.splice(+i, 1); try { localStorage.setItem('views', JSON.stringify(L)) } catch {} fill(); toast('View deleted', 'info') };
  $('#vsel').onchange = async () => {
    const v = views()[+$('#vsel').value]; if (!v) return;
    if (!surveys.some(s => s.id === v.s)) return toast('The survey of this view was deleted', 'bad');
    if ($('#s').value !== v.s) { fire($('#s'), v.s); await waitFor(v.fq ? `#fq option[value="${v.fq}"]` : '#nothing', v.fq ? 8000 : 900) }
    $('#f').value = v.f; $('#t').value = v.t; fire($('#src'), v.src);
    if (v.fq) { fire($('#fq'), v.fq); if (v.fa !== '') fire($('#fa'), v.fa) }
    toast(`Showing “${v.name}”`, 'info');
  };
  // Compare periods tab
  const tabs = $('.tabs'); tabs.querySelector('[data-ins]')?.insertAdjacentHTML('beforebegin', `<button data-per data-xtab="per">${svgI('clock')}Periods</button>`);
  const render = async () => {
    const html = await periodsView(); if (window.resTab !== 'per') return;
    $$('.tabs button').forEach(b => b.classList.toggle('on', b.hasAttribute('data-per')));
    $('#r').innerHTML = `<div data-periods>${html}</div>`;
  };
  const isOn = () => window.resTab === 'per';                     // set by ux.js in the capture phase
  tabs.addEventListener('click', e => { if (e.target.closest('button') && isOn()) render() });
  new MutationObserver(() => { if (isOn() && !$('#r [data-periods]')) render() }).observe($('#r'), {childList:true});
  $('#r').addEventListener('change', e => { if (isOn() && /^p[ab][12]$/.test(e.target.id)) { per[e.target.id] = e.target.value; render() } });
  $('#r').addEventListener('click', e => { const b = e.target.closest('[data-pp]'); if (isOn() && b) { per = presetPeriods(b.dataset.pp); render() } });
};
function presetPeriods(k) {
  const d = new Date(), back = n => { const x = new Date(); x.setDate(x.getDate() - n); return day(x) };
  if (k === 'month') { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1), b = new Date(d.getFullYear(), d.getMonth(), 0); return {pa1:day(a), pa2:day(b), pb1:`${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`, pb2:day(d)} }
  const n = +k; return {pa1:back(2 * n - 1), pa2:back(n), pb1:back(n - 1), pb2:day(d)};
}
async function periodsView() {
  const sv = surveys.find(x => x.id === $('#s').value); if (!sv) return '<section>No surveys yet.</section>';
  per ||= presetPeriods('30');
  const src = $('#src').value, all = (await allResponses(sv.id)).filter(r => !src || (src === 'online') === (r.source === 'online'));
  const inP = (r, a, b) => { const d = day(r.created_at); return (!a || d >= a) && (!b || d <= b) };
  const A = all.filter(r => inP(r, per.pa1, per.pa2)), B = all.filter(r => inP(r, per.pb1, per.pb2)), tA = tally(sv, A), tB = tally(sv, B);
  const delta = (b, a) => { const d = +(b - a).toFixed(1); return `<span class="delta ${d > 0 ? 'up' : d < 0 ? 'down' : 'flat'}">${d ? svgI(d > 0 ? 'up' : 'down') : ''}${d > 0 ? '+' : ''}${d} pts</span>` };
  const changes = []; tB.forEach((x, i) => { if (x.q.type === 'text' || !x.base || !tA[i].base) return; x.lines.forEach((l, j) => changes.push({q:x, l, d:l.Percentage - tA[i].lines[j].Percentage})) });
  const top = changes.sort((p, q) => Math.abs(q.d) - Math.abs(p.d)).filter(c => Math.abs(c.d) >= 5).slice(0, 3);
  const head = `<section><div class="sec-head"><h3>Compare two periods</h3></div><p class="muted"><small>See how answers changed, for example before and after a program. Follows the Source filter; the dates are set here.</small></p>
    <div class="row presets"><button class="ghost" data-pp="7">Last 7 days vs the 7 before</button><button class="ghost" data-pp="30">Last 30 days vs the 30 before</button><button class="ghost" data-pp="month">This month vs last month</button></div>
    <div class="pgrid"><fieldset><legend><i class="sw a"></i>Period A (before)</legend><div class="row"><label>From <input type="date" id="pa1" value="${per.pa1}"></label><label>To <input type="date" id="pa2" value="${per.pa2}"></label></div></fieldset>
    <fieldset><legend><i class="sw b"></i>Period B (after)</legend><div class="row"><label>From <input type="date" id="pb1" value="${per.pb1}"></label><label>To <input type="date" id="pb2" value="${per.pb2}"></label></div></fieldset></div></section>
    <div class="kpis four"><section class="kpi"><div class="kpi-i">${svgI('users')}</div><div><small>Period A</small><b>${A.length}</b><span class="delta flat">respondent(s)</span></div></section><section class="kpi"><div class="kpi-i">${svgI('users')}</div><div><small>Period B</small><b>${B.length}</b>${A.length ? `<span class="delta ${B.length >= A.length ? 'up' : 'down'}">${svgI(B.length >= A.length ? 'up' : 'down')}${B.length >= A.length ? '+' : ''}${Math.round((B.length - A.length) / A.length * 100)}% vs A</span>` : '<span class="delta flat">respondent(s)</span>'}</div></section></div>`;
  if (!A.length || !B.length) return head + `<section><div class="empty">${svgI('clock')}<p>${!A.length && !B.length ? 'No answers in either period.' : !A.length ? 'No answers in period A.' : 'No answers in period B.'} Pick other dates.</p></div></section>`;
  const small = A.length < 30 || B.length < 30;
  return head + (small ? `<section class="flag notice"><div class="notice-i">${svgI('warn')}</div><div><b>Small groups</b><p class="muted">One period has fewer than 30 answers, so changes of a few points may be chance.</p></div></section>` : '')
    + (top.length ? `<section><h3>Biggest changes</h3><ul class="bigchg">${top.map(c => `<li>${delta(c.d, 0)} <span><b>${esc(c.l.Answer)}</b> · ${c.q.n}. ${esc(c.q.q.text)}</span></li>`).join('')}</ul></section>` : '')
    + tB.map((x, i) => {
      const a = tA[i]; if (x.q.type === 'text') return '';
      return `<section><b class="qtitle"><span class="qn">${x.n}</span>${esc(x.q.text)}</b>${x.conditional ? `<p class="muted"><small>Asked of ${a.base} in A and ${x.base} in B (skip logic).</small></p>` : ''}
        <div class="cmp">${x.lines.map((l, j) => `<div class="cmp-r"><span class="cmp-l">${esc(l.Answer)}</span><span class="cmp-bars"><i class="a" style="width:${a.lines[j].Percentage}%" data-v="${a.lines[j].Percentage}% (${a.lines[j].Votes})" data-l="Period A: ${esc(l.Answer)}"></i><i class="b" style="width:${l.Percentage}%" data-v="${l.Percentage}% (${l.Votes})" data-l="Period B: ${esc(l.Answer)}"></i></span><span class="cmp-v"><small>${a.lines[j].Percentage}% → </small><b>${l.Percentage}%</b></span>${delta(l.Percentage, a.lines[j].Percentage)}</div>`).join('')}</div>
        ${x.avg && a.avg ? `<p class="muted"><small>Average ${a.avg} → <b>${x.avg}</b></small></p>` : ''}</section>`;
    }).join('');
}
document.addEventListener('click', e => {
  if (!e.target.closest('[data-insprint]')) return;
  if (window.Capacitor?.isNativePlatform()) return alert('Print from a computer, or take screenshots.');
  const sv = surveys.find(x => x.id === $('#s')?.value), src = $('#r [data-insights]'); if (!src) return;
  const c = src.cloneNode(true); c.querySelectorAll('svg,.ins-bar,details,.kpi-i').forEach(x => x.remove());
  $('#print').innerHTML = `<div class="insprint"><h1>${esc(sv?.title || '')}: insights</h1><p class="rsub">${esc(orgName())} · ${when(new Date())}</p></div>`;
  $('#print .insprint').append(...c.childNodes);
  setTimeout(() => print(), 200);
});

/* ----- Search palette extras ----- */
window.PALETTE_EXTRA = [
  {g:'Actions', label:'Which numbered sheets are missing?', icon:'list', when:() => $('nav button[data-n="Verify"]'), run:async () => { goPage('Verify'); const s = await waitFor('#msec'); s?.scrollIntoView({behavior:'smooth'}); setTimeout(() => $('#mpre')?.focus(), 300) }},
  {g:'Actions', label:'Compare two periods', icon:'clock', run:async () => { goPage('Results'); (await waitFor('[data-per]'))?.click() }},
  {g:'Actions', label:'Post a team announcement', icon:'megaphone', when:() => role === 'admin', run:announceEditor}
];

/* ----- What's new ----- */
whatsNew = function () {
  try { localStorage.setItem('seenVersion', APP_VERSION) } catch {}
  const f = (i, t, d) => `<li><span class="wn-i">${svgI(i)}</span><div><b>${t}</b><p class="muted">${d}</p></div></li>`;
  modal(`What's new in version ${APP_VERSION}`, `<ul class="wn">
    ${f('list', 'Missing sheets', 'Verify > "Which numbered sheets are missing?": type the prefix and numbers you printed and see which sheets were not scanned yet.')}
    ${f('clock', 'Compare two periods', 'Results > Periods: see how answers changed between two date ranges, for example before and after a program.')}
    ${f('bolt', 'Target forecast', 'Survey cards on the Dashboard tell you when you will reach your target at the current pace.')}
    ${f('star', 'Pin surveys', 'Press the star on a survey to show it first everywhere.')}
    ${f('book', 'Saved views and question library', 'Save your Results filters under a name. In the question editor, save questions you reuse and add them again with "From my library". Undo and redo too.')}
    ${f('megaphone', 'Team announcement', 'Admins can post a message at the top of everyone\'s Dashboard.')}
    ${f('play', 'Auto-play and print', 'Present mode can play the slides by itself on a TV. Insights can be printed.')}
  </ul><p class="muted"><small>Also from version 17: new look, Ctrl+K search, new dashboard, visual question editor, Insights and Present.</small></p><button id="wnok" autofocus>Got it</button>`, 'wnmodal');
  $('#wnok').onclick = () => $('.modal-back')?.close();
};

// The app is started at the end of plus.js (v19), after every module has loaded.
