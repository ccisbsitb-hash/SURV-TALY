/* ---------- Scanning: camera, reading photos, checking answers ---------- */
const lookupSheet = async id => {                                  // quiet when offline (the check is simply skipped)
  const r = await db.from('responses').select('survey_id,answers,created_at').eq('sheet_id', id).maybeSingle();
  if (r.error && !isNet(r.error)) alert(r.error.message);
  return r.error ? undefined : r.data;
};
const isDuplicate = (old, s, base, n) => !!old && (old.survey_id !== s.id || old.answers.slice(base, base+n).some(a => a != null));
const HOLD = {fast:0, normal:1, careful:2};
let lastSaved = null, wakeLock = null, session = [], done = new Set(), pending = null, stream = null, timer = null, readError = '', practice = false;
const chip = (t, cls = '') => { const e = $('#state'); if (e) { e.textContent = t; e.className = 'chip ' + cls; e.hidden = false } };

function record(id, p, status, cls) { session.unshift({id, p, status, cls}); renderLog() }
function renderLog() {
  const el = $('#log'); if (!el) return;
  setTimeout(() => { const b = $('#undo'); if (b) b.onclick = undoLast });
  const n = c => session.filter(x => x.cls === c).length;
  const goal = +pref('goal') || 0;
  el.innerHTML = (goal ? `<div class="pubbar" style="position:static"><i style="width:${Math.min(100, n('good') / goal * 100)}%"></i></div><small class="muted">${n('good')} of ${goal} sheets${n('good') >= goal ? ' - goal reached!' : ''}</small>` : '') + `<div class="tally"><span>${n('good')} saved</span><span class="d">${n('dup')} problem(s)</span></div>` + (lastSaved && role === 'admin' && session[0]?.cls === 'good' ? `<p><button class="ghost" id="undo">Undo last saved sheet (${esc(lastSaved.sheetId)}, page ${lastSaved.p + 1})</button></p>` : '') + session.slice(0, 40).map(x => `<div class="log"><span class="${x.cls}">${x.status}</span> · sheet ${esc(x.id)}, page ${x.p+1}</div>`).join('');
}
async function undoLast() {
  const u = lastSaved; if (!u || !confirm(`Undo sheet ${u.sheetId}, page ${u.p + 1}? Its saved answers will be put back the way they were before this scan.`)) return;
  const res = u.prev ? await db.from('responses').update({answers:u.prev}).eq('sheet_id', u.sheetId) : await db.from('responses').delete().eq('sheet_id', u.sheetId);
  if (res.error) return alert(res.error.message);
  audit('Undid a scan', `Sheet ${u.sheetId}, page ${u.p + 1}`); done.delete(`${u.sheetId}|${u.p}`); lastSaved = null;
  record(u.sheetId, u.p, 'Undone', 'dup');
  toast('Undone. You can scan that sheet again.');
}
function reportDuplicate(id, p, old) {
  beep(220,180,220); record(id, p, 'Duplicate ID, not saved', 'dup');
  toast(`Duplicate ID ${id}`); audit('Duplicate scan detected', `Sheet ${id}, page ${p+1}, first saved ${when(old.created_at)}`);
}
function onSaved(id, p, msg = 'Saved') { done.add(`${id}|${p}`); record(id, p, msg, 'good'); const v = $('#viewer'); if (v) { v.classList.add('ok'); setTimeout(() => v.classList.remove('ok'), 900) } }
function stopCamera() {
  const ct = $('#camtools'); if (ct) ct.hidden = true;
  try { wakeLock?.release() } catch {} wakeLock = null;
  stream?.getTracks().forEach(t => t.stop()); stream = null;
  const v = $('#cam'); if (v) { v.hidden = true; v.srcObject = null }
  const i = $('#idle'); if (i) i.hidden = false;
  const c = $('#state'); if (c) c.hidden = true;
  const vw = $('#viewer'); if (vw) { vw.style.aspectRatio = ''; vw.style.maxWidth = '' }
  const b = $('#live'); if (b) b.innerHTML = ico('Scan') + 'Start camera';
}
addEventListener('pagehide', stopCamera);

/* ----- Scan page ----- */
async function scan() {
  stopCamera(); clearInterval(timer);
  await load();
  session = []; done = new Set(); pending = null; practice = false;
  const queue = []; let busy = false, lastKey = '', lastPts = null, still = 0, holdOff = 0, fails = 0;
  main.innerHTML = `<h2>Scan sheets</h2>
  <section><ol class="steps"><li><b>1</b>Pick the survey</li><li><b>2</b>Show the sheet</li><li><b>3</b>Check &amp; save</li></ol>
    <label>Survey <select id="s">${options(surveys.filter(s => !s.archived), pref('survey'))}</select></label>
    <details><summary>Page number</summary><p class="muted"><small>Used only when the QR code cannot be read.</small></p><input id="pg" type="number" min="1" value="1"></details>
    <label>Goal for this session (sheets, 0 = none) <input type="number" id="goal" min="0" max="5000" value="${+pref('goal') || 0}"></label>
    <label class="switch"><input type="checkbox" id="prac">Practice mode: read sheets and show results, but save nothing</label></section>
  <section><div class="viewer" id="viewer"><video id="cam" playsinline muted hidden></video><canvas class="ov" id="ov"></canvas>
      <div class="idle" id="idle"><div>${ico('Scan')}Camera is off<br><small>Start it to scan many sheets, one after another.</small></div></div><div class="chip" id="state" hidden></div></div>
    <div class="actions"><button id="live">${ico('Scan')}Start camera</button>
      <label class="btn ghost">${ico('Scan')}Take photo<input id="shot" type="file" accept="image/*" capture="environment"></label>
      <label class="btn ghost">${ico('Image')}Choose photos<input id="photos" type="file" accept="image/*" multiple></label>
      <button id="hand" class="ghost">${ico('Keyboard')}Type by hand</button></div>
    <div class="actions" id="camtools" hidden><button id="torch" class="ghost" hidden>Flashlight</button><label id="zoomw" hidden>Zoom <input type="range" id="zoom" aria-label="Zoom"></label></div>
    <p class="muted"><small>Keep all four black squares in view. Clean sheets save by themselves; unclear ones wait for you to check.</small></p><div id="log"></div></section><div id="v"></div>`;
  const sound = () => { audio ||= new AudioContext(); audio.resume() };
  $('#goal').onchange = e => { setPref('goal', Math.max(0, Math.min(5000, +e.target.value || 0))); renderLog() };
  $('#prac').onchange = e => { practice = e.target.checked; toast(practice ? 'Practice mode ON: nothing will be saved' : 'Practice mode OFF') };
  $('#hand').onclick = () => { const s = surveys.find(x => x.id === $('#s').value); if (s) openEditor(s, null, $('#v'), () => toast('Saved. Ready for the next sheet.')) };
  $('#shot').onclick = $('#photos').onclick = sound;
  $('#shot').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f) };
  $('#photos').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length === 1) read(fs[0]); else queue.push(...fs) };
  const video = $('#cam'), cv = document.createElement('canvas');
  $('#live').onclick = async () => {
    if (stream) return stopCamera();
    sound();
    try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:pref('camera'), width:{ideal:1920}, height:{ideal:1080}}}) }
    catch { return alert('Cannot open the camera. Allow camera access, or choose photos instead.') }
    video.srcObject = stream; await video.play();
    if (pref('wake')) try { wakeLock = await navigator.wakeLock?.request('screen') } catch {}
    const r = video.videoWidth / video.videoHeight, vw = $('#viewer');
    vw.style.aspectRatio = r; vw.style.maxWidth = `min(100%, ${62 * r}vh)`;
    try {
      const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities?.() || {};
      $('#torch').hidden = !cap.torch; $('#zoomw').hidden = !cap.zoom; $('#camtools').hidden = !(cap.torch || cap.zoom);
      if (cap.zoom) { const z = $('#zoom'); z.min = cap.zoom.min; z.max = cap.zoom.max; z.step = cap.zoom.step || .1; z.value = tr.getSettings().zoom || cap.zoom.min; z.oninput = () => tr.applyConstraints({advanced:[{zoom:+z.value}]}).catch(() => {}) }
      let on = false; $('#torch').onclick = () => { on = !on; tr.applyConstraints({advanced:[{torch:on}]}).catch(() => { on = !on }); $('#torch').classList.toggle('on', on) };
    } catch {}
    video.hidden = false; $('#idle').hidden = true; chip('Looking for a sheet…');
    $('#live').innerHTML = ico('Scan') + 'Stop camera'; still = 0; lastPts = null;
  };
  const paint = (q, w, h, color) => {
    const o = $('#ov'); if (!o) return; o.width = w; o.height = h;
    const c = o.getContext('2d'); if (!q) return;
    c.lineWidth = Math.max(3, w / 220); c.strokeStyle = c.fillStyle = color;
    c.beginPath(); q.forEach((p,i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); c.stroke();
    q.forEach(p => { c.beginPath(); c.arc(p.x, p.y, p.size * .6, 0, 7); c.fill() });
  };
  const tick = async () => {
    if (!video.isConnected) { clearInterval(timer); return stopCamera() }
    if (pending && !$('#ok')) pending = null;
    if (busy || pending || $('#ok')) { if (stream && (pending || $('#ok'))) chip('Check the sheet below, then confirm or rescan.', 'warn'); return }
    busy = true;
    try {
      if (queue.length) {
        chip(`Reading photo, ${queue.length - 1} left…`);
        const file = queue.shift(), r = await read(file, true);
        if (r === 'review') pending = file.name;
        if (r === 'fail') record(file.name, 0, 'Could not read: ' + readError, 'dup');
      } else if (stream && video.videoWidth) {
        const k = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight)), w = cv.width = Math.round(video.videoWidth * k), h = cv.height = Math.round(video.videoHeight * k);
        const x = cv.getContext('2d', {willReadFrequently:true}); x.drawImage(video, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
        for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * .3 + d[j+1] * .59 + d[j+2] * .11;
        const code = jsQR(d, w, h), q = ScanLib.findMarks(g, w, h, code?.location);
        if (!q) { paint(null, w, h); lastPts = null; still = 0; return chip('Looking for the sheet… keep all 4 black squares in view') }
        const move = lastPts ? Math.max(...q.map(p => Math.min(...lastPts.map(o => Math.hypot(p.x - o.x, p.y - o.y))))) / w : 1; lastPts = q;
        if (!code) { paint(q, w, h, '#f59e0b'); still = 0; return chip('Sheet found. Move a little closer so the QR code reads.', 'warn') }
        const [, id, p] = code.data.split('|'), key = `${id}|${+p}`;
        if (done.has(key)) { paint(q, w, h, '#22c55e'); return chip('Already handled. Show the next sheet.', 'good') }
        still = key === lastKey && move < .006 ? still + 1 : 0; lastKey = key;
        if (still < HOLD[pref('hold')]) { paint(q, w, h, '#f59e0b'); return chip('Hold still…') }
        if (Date.now() < holdOff) { paint(q, w, h, '#ef4444'); return chip(readError || 'Could not read. Adjust the sheet.', 'bad') }
        paint(q, w, h, '#22c55e'); chip('Reading…', 'good');
        const r = await read(cv, true);
        if (r === 'fail') {
          holdOff = Date.now() + 2500; chip(readError, 'bad'); fails++;
          if (+pref('pause') && fails >= +pref('pause')) { fails = 0; stopCamera(); alert(`The camera paused after ${pref('pause')} unreadable tries in a row. Check the light, flatten the sheet, then press Start camera again.`) }
        } else if (r) fails = 0;
        if (r === 'dup') { done.add(key); chip('Duplicate ID, not saved', 'bad') }
        if (r === 'saved') chip('Saved ✓ Show the next sheet', 'good');
        if (r === 'review') { pending = key; $('#v').scrollIntoView({behavior:'smooth'}) }
      }
    } catch (e) { chip('Scan error: ' + (e.message || e), 'bad') }
    finally { busy = false }
  };
  timer = setInterval(tick, 600);
  if (pref('autocam')) setTimeout(() => $('#live')?.click(), 300);
}

/* ----- Reading one photo ----- */
function rowImage(at, i) {                       // the strip of paper holding question i, straightened
  const W = 900, H = 56, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), d = x.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const n = (y * W + xx) * 4; d.data.fill(at(60 + xx, 316 + i * 100 + y), n, n + 3); d.data[n+3] = 255 }
  x.putImageData(d, 0, 0); return c;
}
function straightSheet(at, part, res) {          // whole sheet, straightened, with what was detected drawn on top
  const W = 520, H = Math.round(W * 1.414), sc = 1000 / W, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), d = x.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) { const n = (y * W + xx) * 4; d.data.fill(at(xx * sc, y * sc), n, n + 3); d.data[n+3] = 255 }
  x.putImageData(d, 0, 0); x.lineWidth = 3;
  part.forEach((q,i) => { const r = res.rows[i]; if (!r) return;
    r.picks.forEach(j => { const [X, Y] = pos(q, i, j); x.strokeStyle = r.issue ? '#e08a00' : '#16a34a'; x.beginPath(); x.arc(X / sc, Y / sc, 11, 0, 7); x.stroke() });
    if (r.issue && !r.picks.length) { x.strokeStyle = '#e08a00'; x.strokeRect(8, (316 + i * 100) / sc, W - 16, 52 / sc) } });
  return c.toDataURL('image/jpeg', .8);
}
async function read(file, auto) {
  const fail = msg => { readError = msg; beep(220, 180); if (!auto) alert(msg); return 'fail' };
  const img = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'), w = cv.width = Math.round(img.width * k), h = cv.height = Math.round(img.height * k);
  const cx = cv.getContext('2d', {willReadFrequently:true}); cx.drawImage(img, 0, 0, w, h);
  const px = cx.getImageData(0, 0, w, h), g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = px.data[j] * .3 + px.data[j+1] * .59 + px.data[j+2] * .11;
  const code = jsQR(px.data, w, h);
  const [surveyId, sheetId, pg] = code ? code.data.split('|') : [$('#s').value, ''];
  const s = surveys.find(x => x.id === surveyId && !x.archived);
  if (!s) return fail('This sheet belongs to a survey that is archived or not found.');
  const found = ScanLib.findSheet(g, w, h, code?.location);
  if (!found) return fail('Could not see all four black squares. Lay the sheet flat and keep the whole page in the photo.');
  const p = code ? +(pg || 0) : $('#pg').value - 1, base = p * 10, part = s.questions.slice(base, base + 10);
  if (!part.length) return fail('Wrong page number.');
  const at = ScanLib.sampler(g, w, h, found.H), res = ScanLib.analyzePage(at, part);
  { const picks = []; part.forEach((q, i) => { picks[base + i] = res.rows[i]?.picks || [] });
    part.forEach((q, i) => { const r = res.rows[i]; if (q.showIf && r && !r.picks.length && !askedQ(s.questions, base + i, picks)) { r.issue = ''; r.conf = 'High'; r.skipped = true } }) }
  if (res.scale < .5 && res.quality < .6) return fail('The sheet is too small in the photo. Move closer so it fills the screen.');
  if (res.quality < .6) return fail('The photo is blurry or the sheet is bent, so the circles do not line up. Retake it flat and sharp.');
  if (sheetId && !practice && (await Outbox.all().catch(() => [])).some(x => x.sheetId === sheetId && x.page === p)) {
    reportDuplicate(sheetId, p, {created_at:new Date().toISOString()});
    if (!auto) alert('This page was already scanned on this phone and is waiting to upload.');
    return 'dup';
  }
  if (sheetId && !practice) {
    const old = await lookupSheet(sheetId);
    if (isDuplicate(old, s, base, part.length)) {
      reportDuplicate(sheetId, p, old);
      if (auto || !confirm(`Duplicate questionnaire ID ${sheetId}: this page was already saved ${when(old.created_at)}. Open it anyway to replace it?`)) return 'dup';
    }
  }
  $('#s').value = s.id; beep(880, 1320);
  const qm = res.quality >= .95 && res.scale >= .7 ? ['good', 'Good', ''] : res.quality >= .8 && res.scale >= .5 ? ['fair', 'Fair', res.scale < .7 ? 'Move closer so the sheet fills the screen.' : 'Hold the phone flat above the sheet and avoid shadows.'] : ['poor', 'Poor', 'Lay the sheet flat, move closer, and use even light.'];
  const rows = part.map((q,i) => {
    if (q.type === 'text') return `<section class="q flag"><div class="qhead"><span class="qn">${base+i+1}</span><div class="qt">${esc(q.text)}</div><span class="badge warn">Written answer</span></div><img data-crop="${i}" alt="Written answer from the sheet"><textarea data-q="${i}" placeholder="Check or type the written answer"></textarea></section>`;
    const r = res.rows[i], bad = r.issue === 'More than one mark' || r.issue === 'Unanswered';
    return `<section class="q ${r.issue ? 'flag' : ''}"><div class="qhead"><span class="qn">${base+i+1}</span><div class="qt">${esc(q.text)}</div><span class="badge ${r.issue ? (bad ? 'bad' : 'warn') : ''}">${r.issue || (r.skipped ? 'Skipped' : r.conf === 'High' ? 'Clear' : 'OK')}</span></div>
      <img src="${rowImage(at, i).toDataURL('image/jpeg', .8)}" alt="Answer row from the sheet">
      <div class="chips">${q.choices.map((c,j) => `<label class="chip-c"><input type="checkbox" data-q="${i}" value="${j}" ${r.picks.includes(j) ? 'checked' : ''}><span>${esc(c)} <small>${Math.round(r.fills[j] * 100)}%</small></span></label>`).join('')}</div></section>`;
  }).join('');
  $('#v').innerHTML = `<section><div class="qhead"><h2 style="margin:0;flex:1">Check answers</h2></div><div class="vgrid"><div><img class="rect" src="${straightSheet(at, part, res)}" alt="Straightened sheet">
    <div class="legend"><span><i style="background:#16a34a"></i>read</span><span><i style="background:#e08a00"></i>please check</span></div></div>
    <div>${practice ? '<p class="summary">Practice mode: nothing will be saved.</p>' : ''}<p id="sum" class="summary"></p><p class="qmeter ${qm[0]}">Photo quality: <b>${qm[1]}</b>${qm[2] ? ' · ' + qm[2] : ''}</p><label>Sheet ID <input id="sid" value="${esc(sheetId)}"></label><div class="row"><button id="only" class="ghost">Show flagged only</button><button id="again" class="ghost">Rescan</button></div></div></div></section>${rows}
    <div class="actionbar"><button id="ok">Confirm and save</button></div>`;
  const flagged = res.rows.filter(r => r && r.issue).length, hasText = part.some(q => q.type === 'text');
  const sum = $('#sum'); sum.textContent = flagged ? `${flagged} marked question(s) need checking${hasText ? ', and please check the written answers' : ''}.` : hasText ? 'All marks look clear. Please check the written answers.' : 'All marks look clear. Confirm to save.';
  sum.classList.toggle('allgood', !flagged && !hasText);
  let only = false;
  $('#only').onclick = () => {
    only = !only; $('#only').textContent = only ? 'Show all' : 'Show flagged only';
    $$('#v .q').forEach(el => el.hidden = only && !el.classList.contains('flag'));
  };
  $('#again').onclick = () => { $('#v').innerHTML = ''; scrollTo(0, 0) };
  const clean = () => !flagged && sheetId && !hasText;
  $('#ok').onclick = async () => {
    const answers = part.map((q,i) => q.type === 'text' ? $(`textarea[data-q="${i}"]`).value.trim() : [...document.querySelectorAll(`input[data-q="${i}"]:checked`)].map(x => +x.value));
    if (part.some((q,i) => !['multi','text'].includes(q.type) && answers[i].length > 1)) return alert('Keep only one answer on single-answer questions.');
    const id = $('#sid').value.trim(); if (!id) return alert('Enter the sheet ID.');
    const path = `${s.id}/${id}-p${p+1}.jpg`, blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .8));
    const queueIt = async () => {                                   // no internet: keep it on this phone and upload later
      if ((await Outbox.all().catch(() => [])).some(x => x.sheetId === id && x.page === p)) { $('#ok').disabled = false; return alert('This page is already waiting to upload from this phone.') }
      try { await Outbox.add({surveyId:s.id, sheetId:id, page:p, base, total:s.questions.length, slice:answers, path, blob}) } catch { $('#ok').disabled = false; return alert('No internet, and this phone could not keep the sheet. Please try again with a connection.') }
      refreshOutbox(); beep(660, 880, 1100); lastSaved = null;
      $('#v').innerHTML = '<section class="summary">Saved on this phone. It will upload by itself when the internet is back.</section>';
      onSaved(id, p, 'Saved on this phone, uploads when online');
    };
    const oldR = await db.from('responses').select('survey_id,answers,created_at').eq('sheet_id', id).maybeSingle();
    if (oldR.error) { if (isNet(oldR.error)) return queueIt(); return alert(oldR.error.message) }
    const old = oldR.data;
    if (old && old.survey_id !== s.id) return reportDuplicate(id, p, old), alert('Duplicate: this sheet ID belongs to another survey.');
    if (old && old.answers.slice(base, base + part.length).some(a => a != null) && !confirm(`Duplicate questionnaire ID ${id}: this page is already saved. Replace its answers?`)) return;
    const all = s.questions.map((_,i) => i >= base && i < base + part.length ? answers[i - base] : old?.answers[i] ?? null);
    if (flagged && !confirm(`${flagged} question(s) were flagged. Have you checked them?`)) return;
    $('#ok').disabled = true;
    const up = await db.storage.from('scans').upload(path, blob, {upsert:true});
    const out = up.error ? up : await db.from('responses').upsert({survey_id:s.id, sheet_id:id, answers:all, image_path:path}, {onConflict:'sheet_id'});
    if (out.error) { if (isNet(out.error)) return queueIt(); $('#ok').disabled = false; return alert(out.error.message) }
    beep(660, 880, 1100); lastSaved = {sheetId:id, p, prev:old ? old.answers : null};
    $('#v').innerHTML = `<section class="summary allgood">${all.includes(null) ? `Page ${p+1} saved. Scan page ${all.indexOf(null) / 10 + 1 | 0} of this sheet.` : 'Complete. Scan the next sheet.'}</section>`;
    onSaved(id, p);
  };
  if (practice) {                                                  // practice: show the result, save nothing
    $('#ok').textContent = 'Finish practice (nothing is saved)';
    $('#ok').onclick = () => { $('#v').innerHTML = '<section class="summary allgood">Practice finished. Nothing was saved.</section>'; scrollTo(0, 0) };
    return 'review';
  }
  if (auto && clean() && pref('autosave')) { await $('#ok').onclick(); return 'saved' }
  if (flagged || hasText) helpWithUnclear(part, res, at);       // runs in the background while the person reviews
  return 'review';
}

/* ----- Reading handwriting (on-device OCR) ----- */
async function helpWithUnclear(part, res, at) {
  const btn = $('#ok'); if (!btn) return;
  btn.disabled = true; btn.textContent = 'Reading written answers…';
  try {
    await readHandwriting(part, at);
  } catch {}
  const b = $('#ok'); if (b) { b.disabled = false; b.textContent = 'Confirm and save' }
}
const ocrLib = () => window.Tesseract ? Promise.resolve() : new Promise((done, fail) => {
  const e = document.createElement('script');
  e.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  e.onload = done; e.onerror = fail; document.head.append(e);
});
async function readHandwriting(part, at) {
  const jobs = [];
  part.forEach((q,i) => {
    if (q.type !== 'text') return;
    const top = 316 + i * 100, W = 830, h = 40, c = document.createElement('canvas'); c.width = W * 2 + 40; c.height = h * 2 + 40;
    const x2 = c.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, c.width, c.height);
    const v = []; for (let y = 0; y < h * 2; y++) for (let x = 0; x < W * 2; x++) v.push(at(90 + x / 2, top + y / 2));
    const paper = [...v].sort((a, b) => a - b)[v.length * .9 | 0];
    let dark = 0; x2.fillStyle = '#000';
    v.forEach((p, n) => { if (p < paper * .7) { dark++; x2.fillRect(20 + n % (W * 2), 20 + (n / (W * 2) | 0), 1, 1) } });
    $(`img[data-crop="${i}"]`).src = c.toDataURL();
    if (dark / v.length <= .003) return;
    jobs.push({c, box:$(`textarea[data-q="${i}"]`)});
  });
  if (!jobs.length) return;
  try {
    await ocrLib();
    const w = await Tesseract.createWorker('eng');
    await w.setParameters({tessedit_pageseg_mode:'7'});
    for (const j of jobs) { const {data} = await w.recognize(j.c); if (!j.box.value) j.box.value = data.text.trim() }
    await w.terminate();
  } catch { alert('Could not read the written answers. Please type them.') }
}
