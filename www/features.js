/* ---------- Word (.docx) import, continuous scanning, duplicate IDs ---------- */
const lib = (name, src) => window[name] ? Promise.resolve() : new Promise((done, fail) => {
  const e = document.createElement('script'); e.src = src; e.onload = done; e.onerror = () => fail(Error('Check your internet connection.')); document.head.append(e);
});

// Turns Word content into the editable "type | question | choice; choice" lines.
const BOX = /[☐☑☒□■○◯●❑❒]|\(\s*\)|\[\s*\]|_{2,}(?=\s*\S)/;
const clean = t => t.replace(/\|/g, '/').replace(/_{2,}/g, '').replace(/\s+/g, ' ').trim();
function docxToLines(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'), qs = [];
  doc.querySelectorAll('input[type=checkbox]').forEach(x => x.replaceWith('☐ '));
  let q = null;
  const add = text => qs.push(q = {text:clean(text.replace(/^\s*(\d+|[ivx]+)[.)]\s*/i, '')), choices:[]});
  const choice = c => { c = clean(c.replace(/^\s*[a-h][.)]\s+/i, '').replace(/[;,]+\s*$/, '').replace(/;/g, ',')); if (c && q) q.choices.push(c) };
  const line = (raw, depth) => {
    const t = raw.trim(); if (!t) return;
    if (BOX.test(t)) {
      const [head, ...rest] = t.split(new RegExp(BOX.source, 'g'));
      if (head.trim()) /[?:]\s*$|^\d+[.)]/.test(head.trim()) ? add(head) : choice(head);
      rest.forEach(choice);
    } else if (q && (depth > 1 || /^[a-h][.)]\s+/i.test(t))) choice(t);
    else if (/^\d+[.)]\s*\S|\?\s*(\(.*\))?$|:\s*_*$|_{3,}$/.test(t) || depth === 1) add(t);
    else if (q && t.length < 60) choice(t);
  };
  const walk = el => {
    for (const n of el.children) {
      if (n.tagName === 'TABLE') {
        const rows = [...n.rows].map(r => [...r.cells].map(c => clean(c.textContent)));
        const head = rows[0]?.slice(1) || [];
        if (head.length >= 2 && head.every(Boolean) && rows.slice(1).every(r => r.slice(1).every(c => !c.replace(new RegExp(BOX.source, 'g'), '').trim() || /^\d$/.test(c))))
          rows.slice(1).forEach(r => { if (r[0]) { add(r[0]); q.choices = [...head]; q.grid = true } });
        else [...n.rows].forEach(r => [...r.cells].forEach(c => c.children.length ? walk(c) : line(c.textContent, 0)));
        q = null;
      } else if (n.tagName === 'OL' || n.tagName === 'UL') {
        for (const li of n.children) {
          let depth = 1; for (let p = li.parentElement.parentElement; p && p.tagName === 'LI'; p = p.parentElement.parentElement) depth++;
          line([...li.childNodes].filter(c => !/^(OL|UL)$/.test(c.nodeName)).map(c => c.textContent).join(''), depth);
          walk(li);
        }
      } else if (/^(P|H\d)$/.test(n.tagName)) {
        n.querySelectorAll('br').forEach(b => b.replaceWith('\n'));
        n.textContent.split('\n').forEach(t => line(t, 0));
      }
    }
  };
  walk(doc.body);
  return qs.filter(x => x.text && (x.choices.length || /\?|:|\w/.test(x.text))).map(x => {
    const c = x.choices, low = c.join(' ').toLowerCase();
    const type = c.length < 2 ? 'text' : /^yes no$/.test(low) ? 'yesno' : x.grid || /agree|satisf/.test(low) ? (c.length === 5 && /agree/.test(low) ? 'likert' : 'single') : /all that apply|check all|select all/i.test(x.text) ? 'multi' : 'single';
    return [type, x.text, type === 'text' || PRESET[type] ? '' : c.join('; ')].filter(Boolean).join(' | ');
  });
}

const baseManage = manage;
manage = async function (edit) {
  await baseManage(edit);
  $('#q').insertAdjacentHTML('beforebegin', '<label>Import questions from a Word file (.docx) <input id="dx" type="file" accept=".docx"></label><p id="dxm" class="muted"></p>');
  $('#save').insertAdjacentHTML('afterend', ' <button id="pv" class="ghost">Preview sheet</button><div id="preview"></div>');
  $('#dx').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      $('#dxm').textContent = 'Reading the file…';
      await lib('mammoth', 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js');
      const {value} = await mammoth.convertToHtml({arrayBuffer:await f.arrayBuffer()}), lines = docxToLines(value);
      if (!lines.length) return $('#dxm').textContent = 'No questions found. Number the questions and put choices under each one.';
      if ($('#q').value.trim() && !confirm('Replace the questions already typed here?')) return;
      $('#q').value = lines.join('\n'); $('#q').rows = Math.min(20, lines.length + 2);
      if (!$('#t').value) $('#t').value = f.name.replace(/\.docx$/i, '');
      const p = parseQuestions($('#q').value);
      $('#dxm').textContent = `${lines.length} question(s) imported. Check each line before saving.` + (p.error ? ` Fix this first: ${p.error}` : '');
    } catch (x) { $('#dxm').textContent = 'Could not read that file. ' + x.message }
    e.target.value = '';
  };
  $('#pv').onclick = () => {
    const p = parseQuestions($('#q').value); if (p.error) return alert(p.error);
    $('#preview').innerHTML = sheet({id:'preview', title:$('#t').value, description:$('#d').value, questions:p.questions});
  };
};

const findSheet = async id => ok(await db.from('responses').select('survey_id,answers,created_at').eq('sheet_id', id).maybeSingle());
const isDuplicate = (old, s, base, n) => !!old && (old.survey_id !== s.id || old.answers.slice(base, base+n).some(a => a != null));
let session = [], done = new Set(), pending = null, stream = null, timer = null;
function record(id, p, status, cls) {
  session.unshift({id, p, status, cls});
  const el = $('#log'); if (!el) return;
  const n = c => session.filter(x => x.cls === c).length;
  el.innerHTML = `<p><b class="good">${n('good')} saved</b>, <span class="dup">${n('dup')} duplicate(s)</span></p>` + session.map(x => `<div class="log"><span class="${x.cls}">${x.status}</span>: sheet ${esc(x.id)}, page ${x.p+1}</div>`).join('');
}
function reportDuplicate(id, p, old) {
  beep(220,180,220); record(id, p, 'Duplicate ID, not saved', 'dup');
  toast(`Duplicate ID ${id}`); audit('Duplicate scan detected', `Sheet ${id}, page ${p+1}, first saved ${when(old.created_at)}`);
}
function onSaved(id, p) { done.add(`${id}|${p}`); record(id, p, 'Saved', 'good') }
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; const v = $('#cam'); if (v) v.hidden = true; const b = $('#live'); if (b) b.textContent = 'Start continuous scanning' }

const baseScan = scan;
scan = async function () {
  stopCamera(); clearInterval(timer);
  await baseScan();
  session = []; done = new Set(); pending = null;
  const queue = []; let busy = false, last = '';
  $('#s').closest('section').insertAdjacentHTML('afterend', `<section><h3>Scan many sheets</h3><p class="muted">Hold each sheet in view. Clean sheets save by themselves. Sheets with unclear marks or written answers wait for you to check them.</p>
    <div class="row"><button id="live">Start continuous scanning</button><label>Or choose many photos <input id="many" type="file" accept="image/*" multiple></label></div><video id="cam" playsinline muted hidden></video><p id="state" class="muted"></p><div id="log"></div></section>`);
  const sound = () => { audio ||= new AudioContext(); audio.resume() };
  const video = $('#cam'), cv = document.createElement('canvas');
  $('#live').onclick = async () => {
    if (stream) return stopCamera();
    sound();
    try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:{ideal:1920}, height:{ideal:1440}}}) }
    catch { return alert('Cannot open the camera. Allow camera access, or choose many photos instead.') }
    video.srcObject = stream; video.hidden = false; await video.play(); $('#live').textContent = 'Stop scanning';
  };
  $('#many').onclick = sound;
  $('#many').onchange = e => { queue.push(...e.target.files); e.target.value = '' };
  const tick = async () => {
    if (!video.isConnected) { clearInterval(timer); return stopCamera() }
    if (pending && !$('#ok')) pending = null;
    const state = $('#state');
    if (busy || pending || $('#ok')) return state.textContent = 'Check the sheet below, then confirm or rescan.';
    busy = true;
    try {
      if (queue.length) {
        state.textContent = `Reading photo, ${queue.length - 1} left…`;
        const file = queue.shift(), r = await read(file, true);
        if (r === 'review') pending = file.name;
        if (r === 'fail') record(file.name, 0, 'Could not read', 'dup');
      } else if (stream && video.videoWidth) {
        const k = Math.min(1, 1400 / Math.max(video.videoWidth, video.videoHeight)), w = cv.width = video.videoWidth*k | 0, h = cv.height = video.videoHeight*k | 0;
        const x = cv.getContext('2d', {willReadFrequently:true}); x.drawImage(video,0,0,w,h);
        const d = x.getImageData(0,0,w,h).data, code = jsQR(d,w,h);
        const [, id, p] = code ? code.data.split('|') : [], key = id ? `${id}|${+p}` : '';
        const g = key && !done.has(key) ? Uint8Array.from({length:w*h}, (_,i) => d[i*4]*.3 + d[i*4+1]*.59 + d[i*4+2]*.11) : null;
        state.textContent = !key ? 'Looking for a sheet…' : done.has(key) ? 'Already handled. Show the next sheet.' : 'Hold still…';
        if (g && corners(g,w,h)) {
          if (last === key) {
            const r = await read(cv, true);
            if (r === 'dup') done.add(key);
            if (r === 'review') { pending = key; $('#v').scrollIntoView() }
          }
          last = key;
        }
      } else state.textContent = '';
    } catch (e) { state.textContent = 'Scan error: ' + (e.message || e) }
    finally { busy = false }
  };
  timer = setInterval(tick, 600);
};
addEventListener('pagehide', stopCamera);
const ICONS = {Dashboard:'🏠', Results:'📊', Verify:'✅', Scan:'📷', Surveys:'📝', Users:'👥', Activity:'🕘', Account:'👤', 'Log out':'🚪'};
new MutationObserver(() => $$('nav button').forEach(b => b.dataset.i = ICONS[b.textContent])).observe($('nav'), {childList:true});
const baseDashboard = dashboard;
dashboard = async function () {
  await baseDashboard();
  const go = n => $$('nav button').find(b => b.textContent === n);
  const acts = [['Scan', 'Scan sheets'], ['Surveys', 'New survey'], ['Results', 'View results']].filter(([n]) => go(n));
  main.querySelector('h2').outerHTML = `<section class="hero"><h2>Dashboard</h2><p>${esc(me.email)}</p>${acts.map(([n,t]) => `<button data-go="${n}">${t}</button>`).join('')}</section>`;
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go).click());
};
start();
