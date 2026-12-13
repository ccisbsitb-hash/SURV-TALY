/* Scan page: reads sheets with scanner.js, lets a person verify, saves (or queues offline). */
const mkQuestions = (s, p) => s.questions.slice(p * 10, p * 10 + 10).map((q, i) => ({skip: q.type === 'text', choices: q.choices, pos: j => pos(q, i, j)}));
const findSheet = async id => { const r = await db.from('responses').select('survey_id,answers,created_at').eq('sheet_id', id).maybeSingle(); return r.error ? null : r.data };
const isDuplicate = (old, s, base, n) => !!old && (old.survey_id !== s.id || old.answers.slice(base, base + n).some(a => a != null));

let session = [], done = new Set(), pending = null, stream = null, timer = null, frames = [], frameKey = '', lastSave = null, wake = null, forceNext = false;
function pace() {
  const g = session.filter(x => x.cls === 'good'); if (g.length < 3) return '';
  const mins = Math.max(1, (g[0].at - g[g.length - 1].at) / 60000); return ` <span class="chip">${Math.round(g.length / mins * 60)} sheets/hour</span>`;
}
function renderLog() {
  const el = $('#log'); if (!el) return;
  const n = c => session.filter(x => x.cls === c).length, g = +localStorage.getItem('goal') || 0, gb = $('#gbar');
  if (gb) { gb.hidden = !g; if (g) gb.innerHTML = `<div class="goal"><i style="width:${Math.min(100, n('good') / g * 100)}%"></i></div><small class="muted">${n('good')} of ${g} sheets${n('good') >= g ? ' · goal reached!' : ''}</small>` }
  el.innerHTML = session.length ? `<p><span class="chip ok">${icon('check', 14)} ${n('good')} saved</span> <span class="chip bad">${n('dup')} problem(s)</span>${pace()}</p>` + session.slice(0, 40).map(x => `<div class="log"><span class="${x.cls}">${x.status}</span> · sheet ${esc(x.id)}, page ${x.p + 1}</div>`).join('') : 'Nothing scanned yet.';
}
function record(id, p, status, cls) {
  session.unshift({id, p, status, cls, at:Date.now()}); renderLog(); window.armLock?.();
  const g = +localStorage.getItem('goal') || 0;
  if (cls === 'good' && g && session.filter(x => x.cls === 'good').length === g) { beep(660, 880, 1100, 1320); buzz([60, 40, 60]); toast(`Goal reached: ${g} sheets!`, 'good') }
}
async function undoLast() {
  const l = lastSave; if (!l) return toast('Nothing to undo.');
  if (!confirm(`Undo the last save (sheet ${l.sheetId}, page ${l.p + 1})?`)) return;
  try {
    if (l.queueId != null) await Queue.del(l.queueId);
    else if (l.prev === null) { const r = await db.from('responses').delete().eq('sheet_id', l.sheetId).eq('survey_id', l.surveyId); if (r.error) throw r.error }
    else { const r = await db.from('responses').update({answers:l.prev}).eq('sheet_id', l.sheetId); if (r.error) throw r.error }
  } catch (e) { return toast('Could not undo: ' + e.message, 'error') }
  audit('Undid a scan', `Sheet ${l.sheetId}, page ${l.p + 1}`);
  done.delete(`${l.sheetId}|${l.p}`); const k = session.findIndex(x => x.id === l.sheetId && x.p === l.p && x.cls === 'good'); if (k >= 0) session.splice(k, 1);
  lastSave = null; renderLog(); queueNote(); if ($('#v')) $('#v').innerHTML = ''; toast('Undone. You can scan that sheet again.', 'good');
}
function reportDuplicate(id, p, old) {
  beep(220, 180, 220); record(id, p, 'Duplicate ID, not saved', 'dup');
  buzz([80, 60, 80]); toast(`Duplicate ID ${id}`, 'error'); audit('Duplicate scan detected', `Sheet ${id}, page ${p + 1}, first saved ${when(old.created_at)}`);
}
function onSaved(id, p, queued) { done.add(`${id}|${p}`); record(id, p, queued ? 'Saved on this phone (uploads when online)' : 'Saved', 'good') }
function stopCamera() {
  stream?.getTracks().forEach(t => t.stop()); stream = null; try { wake?.release() } catch {} wake = null; if ($('#zoom')) $('#zoom').hidden = true; frames = []; frameKey = '';
  const b = $('#sbox'); if (b) b.hidden = true; const l = $('#live'); if (l) l.innerHTML = icon('camera') + ' Start live scanning';
}
async function queueNote() {
  const n = await Queue.count(), el = $('#qbanner'); if (!el) return;
  el.innerHTML = n ? `<div class="banner"><span>${icon('offline')} ${n} sheet(s) saved on this phone, waiting to upload.</span><button id="syncnow" class="sm">${icon('sync', 16)} Upload now</button></div>` : '';
  if ($('#syncnow')) $('#syncnow').onclick = async () => { if (!navigator.onLine) return toast('No internet yet.', 'error'); await syncQueue(); queueNote() };
}

async function scan() {
  stopCamera(); clearInterval(timer);
  await load();
  session = []; done = new Set(); pending = null; frames = [];
  const open = surveys.filter(s => !s.archived), queue = [];
  main.innerHTML = `<div class="page-head"><div><h2>Scan sheets</h2><p>Flat page, good light, all four black squares in view.</p></div></div><div id="qbanner"></div>
  <section><div class="row"><label style="flex:1;min-width:210px">Survey<select id="s" style="width:100%">${options(open)}</select></label><label>Page<input id="pg" type="number" min="1" value="1" style="width:84px"></label><label>Goal<input id="goal" type="number" min="0" placeholder="sheets" value="${esc(localStorage.getItem('goal') || '')}" style="width:96px"></label></div><div id="gbar" hidden></div>
  <p class="muted"><small>The page number is only used when a QR code cannot be read.</small></p>
  <div class="row"><button id="live">${icon('camera')} Start live scanning</button><button id="hand" class="ghost">${icon('keyboard')} Type answers by hand</button><button id="intv" class="ghost">${icon('users')} Interview mode</button></div>
  <div class="scanbox" id="sbox" hidden style="margin-top:12px"><video id="cam" playsinline muted></video><div class="frame"><i></i><i></i><i></i><i></i></div><div class="tools"><button id="snap" class="ghost" aria-label="Capture now">${icon('zap')}</button><button id="torch" class="ghost" hidden aria-label="Flashlight">${icon('torch')}</button></div><div class="hint" id="state"></div></div><input id="zoom" type="range" hidden aria-label="Zoom" style="width:100%;margin:8px 0">
  <div class="grid2" style="margin-top:8px"><label>Take a photo <input id="f1" type="file" accept="image/*" capture="environment"></label><label>Or choose photos from the gallery (many allowed) <input id="many" type="file" accept="image/*" multiple></label></div>
  </section><div id="v"></div><div id="parkbox"></div><section id="logbox" class="flat"><h3>This session</h3><div class="row"><button class="ghost sm" data-undo>${icon('undo', 16)} Undo last save</button><button id="slog" class="ghost sm">${icon('download', 16)} Download list</button></div><div id="log" class="muted">Nothing scanned yet.</div></section>`;
  queueNote();
  const un = e => { if (e.target.closest('[data-undo]')) undoLast() }; $('#v').onclick = un; $('#logbox').onclick = un;
  $('#goal').onchange = e => { localStorage.setItem('goal', Math.max(0, +e.target.value || 0)); renderLog() };
  $('#slog').onclick = () => { if (!session.length) return toast('Nothing scanned yet.'); const q = v => `"${String(v).replace(/"/g, '""')}"`; saveFile('scan-session.csv', '\ufeff' + [['Sheet ID', 'Page', 'Result'], ...session.slice().reverse().map(x => [x.id, x.p + 1, x.status])].map(r => r.map(q).join(',')).join('\r\n'), 'text/csv') };
  $('#snap').onclick = () => { forceNext = true; const el = $('#state'); if (el) el.textContent = 'Capturing…' };
  renderLog(); parkNote();
  $('#intv').onclick = interview;
  $('#hand').onclick = () => { const s = surveys.find(x => x.id === $('#s').value); if (s) openEditor(s, null, $('#v'), () => toast('Saved. Ready for the next sheet.', 'good')) };
  const sound = () => { audio ||= new AudioContext(); audio.resume() };
  ['f1', 'many'].forEach(id => $('#' + id).onclick = sound);
  $('#f1').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f) };
  $('#many').onchange = e => { queue.push(...e.target.files); e.target.value = ''; toast(`${queue.length} photo(s) queued`) };
  const video = $('#cam'), cv = document.createElement('canvas'), state = t => { const el = $('#state'); if (el) el.textContent = t };
  $('#live').onclick = async () => {
    if (stream) return stopCamera();
    sound();
    try { stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:{ideal:1920}, height:{ideal:1440}}}) }
    catch { return toast('Cannot open the camera. Allow camera access, or use photos instead.', 'error') }
    video.srcObject = stream; $('#sbox').hidden = false; await video.play(); $('#live').innerHTML = icon('x') + ' Stop scanning';
    const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities?.() || {};
    tr.applyConstraints?.({advanced:[{focusMode:'continuous'}]}).catch(() => {});
    try { wake = await navigator.wakeLock?.request('screen') } catch {}
    if (cap.zoom) { const z = $('#zoom'); z.min = cap.zoom.min; z.max = cap.zoom.max; z.step = cap.zoom.step || .1; z.value = tr.getSettings?.().zoom || cap.zoom.min; z.hidden = false; z.oninput = () => tr.applyConstraints({advanced:[{zoom:+z.value}]}).catch(() => {}) }
    if (cap.torch) { $('#torch').hidden = false; let on = false; $('#torch').onclick = () => tr.applyConstraints({advanced:[{torch:on = !on}]}).catch(() => {}) }
  };
  const tick = async () => {
    if (!video.isConnected) { clearInterval(timer); return stopCamera() }
    if (pending && !$('#ok')) pending = null;
    if (stream) window.armLock?.();
    if (busy) return;
    if (pending || $('#ok')) return state('Check the sheet below, then confirm or rescan.');
    busy = true;
    try {
      if (queue.length) {
        state(`Reading photo, ${queue.length - 1} left…`);
        const file = queue.shift(), r = await read(file, true);
        if (r === 'review') pending = file.name;
        if (r === 'fail') record(file.name, 0, 'Could not read', 'dup');
      } else if (stream && video.videoWidth) {
        const k = Math.min(1, 1400 / Math.max(video.videoWidth, video.videoHeight));
        cv.width = video.videoWidth * k | 0; cv.height = video.videoHeight * k | 0; cv.getContext('2d', {willReadFrequently:true}).drawImage(video, 0, 0, cv.width, cv.height);
        const force = forceNext; forceNext = false; const r = await read(cv, true, force), box = $('#sbox');
        box.classList.toggle('lock', r === 'wait' || r === 'review');
        if (r === 'noqr') { state('Looking for a sheet…'); frames = [] }
        else if (r === 'done') state('Already handled. Show the next sheet.');
        else if (r === 'wait') state('Hold still…');
        else if (r === 'fail') state('Move closer so all four black squares are in view.');
        else if (r === 'review') { pending = frameKey; $('#v').scrollIntoView({behavior:'smooth'}) }
      } else state('');
    } catch (e) { state('Scan error: ' + (e.message || e)) }
    finally { busy = false }
  };
  let busy = false; timer = setInterval(tick, 500);
}

const rowCrop = (F, i, h = 70) => {
  const c = document.createElement('canvas'); c.width = 900; c.height = h; const x = c.getContext('2d'), d = x.createImageData(900, h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < 900; xx++) { const n = (y * 900 + xx) * 4, v = F[(285 + i * 100 + y) * Scanner.SW + 60 + xx]; d.data[n] = d.data[n + 1] = d.data[n + 2] = v; d.data[n + 3] = 255 }
  x.putImageData(d, 0, 0); return c;
};
function textCrop(F, i) {
  const W = 830, h = 40, c = document.createElement('canvas'); c.width = W * 2 + 40; c.height = h * 2 + 40;
  const x2 = c.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, c.width, c.height); let dark = 0;
  const top = 316 + i * 100, d = x2.createImageData(W * 2, h * 2);
  for (let y = 0; y < h * 2; y++) for (let x = 0; x < W * 2; x++) { const v = F[Math.round(top + y / 2) * Scanner.SW + Math.round(90 + x / 2)], o = (y * W * 2 + x) * 4; if (v < 150) dark++; d.data[o] = d.data[o + 1] = d.data[o + 2] = v < 150 ? 0 : 255; d.data[o + 3] = 255 }
  x2.putImageData(d, 20, 20); return dark / (W * h * 4) > .003 ? c : null;
}

async function read(file, auto, force, parkItem) {
  const live = auto && file instanceof HTMLCanvasElement, vote = live && !force;
  const img = await createImageBitmap(file), k = Math.min(1, (live ? 1400 : 1800) / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'), w = cv.width = img.width * k | 0, h = cv.height = img.height * k | 0;
  const cx = cv.getContext('2d', {willReadFrequently:true}); cx.drawImage(img, 0, 0, w, h);
  const px = cx.getImageData(0, 0, w, h), g = new Uint8Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = px.data[i * 4] * .3 + px.data[i * 4 + 1] * .59 + px.data[i * 4 + 2] * .11;
  const chosen = surveys.find(x => x.id === $('#s')?.value), chosenP = Math.max(0, +($('#pg')?.value || 1) - 1);
  const r = Scanner.analyze(g, w, h, {jsQR, rgba:px.data, live: vote, skip: d => !force && done.has(d.split('|')[1] + '|' + +(d.split('|')[2] || 0)), questions: chosen && chosen.questions.slice(chosenP * 10, chosenP * 10 + 10).length ? mkQuestions(chosen, chosenP) : undefined});
  if (!r.ok) {
    if (live) return r.reason === 'squares' || r.reason === 'far' ? 'fail' : r.reason;
    beep(220, 180);
    if (!auto) alert(r.reason === 'far' ? 'The sheet is too small in the photo. Move closer so it fills the screen.' : 'Could not find the four black squares. Retake it flat, sharp, with all four corners visible.');
    return 'fail';
  }
  const [surveyId, sheetId, pg] = r.qr ? r.qr.split('|') : [chosen?.id, ''];
  const s = surveys.find(x => x.id === surveyId && !x.archived);
  if (!s) { beep(220, 180); if (!auto) alert('This sheet belongs to a survey that is archived or not in this account.'); return 'fail' }
  const p = r.qr ? +(pg || 0) : chosenP, base = p * 10, part = s.questions.slice(base, base + 10);
  if (!part.length) { if (!auto) alert('Wrong page number.'); return 'fail' }
  const qs = mkQuestions(s, p), key = `${sheetId}|${p}`;
  let rows = chosen && s.id === chosen.id && p === chosenP && r.rows ? r.rows : Scanner.readQuestions(r.F, qs);
  if (vote) { // vote across several frames of the same sheet
    if (key !== frameKey) { frames = []; frameKey = key }
    frames.push(rows); if (frames.length > 5) frames.shift();
    if (frames.length < 3) return 'wait';
    const cons = Scanner.consensus(frames, qs);
    if (cons.some(c => c && c.spread > 0.3)) { frames.shift(); return 'wait' }
    rows = cons; frames = [];
  }
  if (sheetId) {
    const old = await findSheet(sheetId);
    if (isDuplicate(old, s, base, part.length)) {
      reportDuplicate(sheetId, p, old);
      if ((auto && !force) || !confirm(`Duplicate questionnaire ID ${sheetId}: this page was already saved ${when(old.created_at)}. Open it anyway to replace it?`)) return 'dup';
    }
  }
  if (!live) $('#s') && ($('#s').value = s.id);
  const judged = part.map((q, i) => q.type === 'text' ? null : Scanner.judge(q.type === 'multi', rows[i].inks));
  const flagOf = j => !!j && (!!j.issue || j.conf === 'Low');
  const flagged = judged.filter(flagOf).length, written = part.filter(q => q.type === 'text').length;
  const sheetImg = document.createElement('canvas'); sheetImg.width = Scanner.SW; sheetImg.height = Scanner.SH;
  { const x = sheetImg.getContext('2d'), d = x.createImageData(Scanner.SW, Scanner.SH); for (let i = 0; i < r.F.length; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = r.F[i]; d.data[i * 4 + 3] = 255 } x.putImageData(d, 0, 0) }
  const q = r.quality, chip = (ok, good, bad) => `<span class="chip ${ok ? 'ok' : 'warn'}">${ok ? good : bad}</span>`;
  beep(880, 1320);
  $('#v').innerHTML = `<section><div class="page-head" style="margin:0 0 6px"><div><h3 style="margin:0">Check the answers</h3><p id="sum"></p></div><div class="row"><button id="only" class="ghost sm">Flagged only</button><button id="park" class="ghost sm">${icon('archive', 16)} Park for later</button><button id="again" class="ghost sm">${icon('undo', 16)} Rescan</button></div></div>
    <div class="meter">${chip(!q.blurry, 'Sharp photo', 'Blurry: retake for best accuracy')}${chip(!q.dim, 'Good light', 'Low contrast: add light')}${chip(!r.uncertain, r.qr ? 'QR read' : 'Page turned the right way', 'Could not confirm the page direction')}</div>
    <details style="margin-top:10px"><summary>Straightened page</summary><img src="${sheetImg.toDataURL('image/jpeg', .7)}" alt="Straightened sheet"></details>
    <label>Sheet ID <input id="sid" value="${esc(sheetId)}"></label>
  </section>`
  + part.map((qq, i) => {
    if (qq.type === 'text') return `<section class="flag"><b>${base + i + 1}. ${esc(qq.text)}</b><br><img class="rowimg" data-crop="${i}" alt="Written answer from the sheet"><textarea data-q="${i}" placeholder="Check or type the written answer"></textarea></section>`;
    const j = judged[i], inks = rows[i].inks, cls = j.conf === 'High' && !j.issue ? 'ok' : j.conf === 'Low' ? 'bad' : 'warn';
    return `<section data-row="${i}" class="${flagOf(j) ? 'flag' : ''}"><div class="row" style="justify-content:space-between;align-items:flex-start"><b>${base + i + 1}. ${esc(qq.text)}</b><span class="chip ${cls}">${esc(j.issue || (j.conf === 'High' ? 'Clear' : 'Check'))}</span></div>
      <img class="rowimg" src="${rowCrop(r.F, i).toDataURL('image/jpeg', .7)}" alt="Answer row from the sheet">${qq.choices.map((c, jx) => `<label><input type="checkbox" data-q="${i}" value="${jx}" ${j.selected.includes(jx) ? 'checked' : ''}>${esc(c)} <small>(${Math.round(inks[jx] * 100)}% shaded)</small></label>`).join('')}</section>`;
  }).join('') + `<button id="ok">${icon('check')} Confirm and save</button>`;
  // written answers: read on the phone (free OCR); always check them
  const crops = part.map((qq, i) => qq.type === 'text' ? [i, textCrop(r.F, i)] : null).filter(Boolean);
  crops.forEach(([i, c]) => { const im = $(`img[data-crop="${i}"]`); im.src = (c || textCrop(r.F, i) || rowCrop(r.F, i, 50)).toDataURL() });
  readText(crops.filter(([, c]) => c), live);
  $('#sum').textContent = flagged ? `${flagged} question(s) need a look. Check written answers too.` : written ? 'Marks look clear. Please check the written answers.' : 'All marks look clear.';
  let only = false;
  $('#only').onclick = () => { only = !only; $('#only').textContent = only ? 'Show all' : 'Flagged only'; $$('#v section[data-row]').forEach(el => el.hidden = only && !el.classList.contains('flag')) };
  $('#again').onclick = () => { $('#v').innerHTML = ''; pending = null; scrollTo(0, 0) };
  $('#park').onclick = async () => {
    try { await Park.add({data:cv.toDataURL('image/jpeg', .85), at:Date.now(), title:s.title, sheet:sheetId}); if (parkItem) await Park.del(parkItem.id) } catch { return toast('Could not park this sheet on the phone.', 'error') }
    done.add(key); $('#v').innerHTML = ''; pending = null; parkNote(); toast('Parked. Scan the next sheet.', 'good');
  };
  const clean = () => !flagged && sheetId && !written && !q.blurry && !q.dim && !r.uncertain;
  $('#ok').onclick = async () => {
    const answers = part.map((qq, i) => qq.type === 'text' ? $(`textarea[data-q="${i}"]`).value.trim() : [...document.querySelectorAll(`input[data-q="${i}"]:checked`)].map(x => +x.value));
    if (part.some((qq, i) => !['multi', 'text'].includes(qq.type) && answers[i].length > 1)) return alert('Keep only one answer on single-answer questions.');
    const id = $('#sid').value.trim(); if (!id) return alert('Enter the sheet ID.');
    let old = null; try { old = await findSheet(id) } catch {}
    if (old && old.survey_id !== s.id) return reportDuplicate(id, p, old), alert('Duplicate: this sheet ID belongs to another survey.');
    if (old && old.answers.slice(base, base + part.length).some(a => a != null) && !confirm(`Duplicate questionnaire ID ${id}: this page is already saved. Replace its answers?`)) return;
    const all = s.questions.map((_, i) => i >= base && i < base + part.length ? answers[i - base] : old?.answers[i] ?? null);
    if (flagged && !auto && !confirm(`${flagged} question(s) were flagged. Have you checked them?`)) return;
    $('#ok').disabled = true;
    const path = `${s.id}/${id}-p${p + 1}.jpg`, blob = await new Promise(res => sheetImg.toBlob(res, 'image/jpeg', .82));
    let queued = false, qid = null;
    try {
      const up = await db.storage.from('scans').upload(path, blob, {upsert:true}); if (up.error) throw up.error;
      const res = await db.from('responses').upsert({survey_id:s.id, sheet_id:id, answers:all, image_path:path}, {onConflict:'sheet_id'}); if (res.error) throw res.error;
    } catch (e) {
      if (!isOfflineError(e)) { $('#ok').disabled = false; return alert(e.message) }
      qid = await Queue.add({surveyId:s.id, sheetId:id, answers:all, path, blob, at:Date.now()}); queued = true; queueNote();
    }
    beep(660, 880, 1100); buzz(60); lastSave = {surveyId:s.id, sheetId:id, p, prev:old ? old.answers : null, queueId:queued ? qid : null};
    $('#v').innerHTML = `<section>${queued ? icon('offline') + ' No internet: saved on this phone. It uploads by itself when you are online. ' : ''}${all.includes(null) ? `Page ${p + 1} saved. Scan page ${all.indexOf(null) / 10 + 1 | 0} of this sheet next.` : 'Complete. Scan the next sheet.'} <button class="ghost sm" data-undo>${icon('undo', 16)} Undo</button></section>`;
    onSaved(id, p, queued); pending = null;
    if (parkItem) { await Park.del(parkItem.id).catch(() => {}); parkNote() }
  };
  if (auto && !force && localStorage.getItem('noauto') !== '1' && clean()) { await $('#ok').onclick(); return 'saved' }
  return 'review';
}

const ocrLib = () => window.Tesseract ? Promise.resolve() : new Promise((done, fail) => {
  const e = document.createElement('script'); e.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; e.onload = done; e.onerror = fail; document.head.append(e);
});
async function readText(jobs, live) {
  if (!jobs.length) return;
  const btn = $('#ok'); btn.disabled = true; btn.textContent = 'Reading written answers…';
  const boxes = jobs.map(([i]) => $(`textarea[data-q="${i}"]`));
  try {
    await ocrLib(); const w = await Tesseract.createWorker('eng'); await w.setParameters({tessedit_pageseg_mode:'7'});
    for (const [n, [, c]] of jobs.entries()) { const {data} = await w.recognize(c); if (!boxes[n].value) boxes[n].value = data.text.trim() }
    await w.terminate();
  } catch (e) { toast('Could not read the written answers. Please type them.', 'error') }
  if ($('#ok')) { $('#ok').disabled = false; $('#ok').innerHTML = icon('check') + ' Confirm and save' }
}
addEventListener('pagehide', stopCamera);

/* Sheets set aside to check later, so a doubtful sheet never blocks the line. */
const dataToBlob = u => { const [h, b] = u.split(','), bin = atob(b), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], {type:h.match(/:(.*?);/)[1]}) };
async function parkNote() {
  const el = $('#parkbox'); if (!el) return;
  const items = await Park.all().catch(() => []);
  el.innerHTML = items.length ? `<section><h3>${icon('archive')} Parked sheets (${items.length})</h3>${items.map(it => `<div class="log row" style="justify-content:space-between"><span>${esc(it.title || 'Sheet')} <small class="muted">· ${esc(it.sheet || 'no ID')} · ${esc(when(new Date(it.at).toISOString()))}</small></span><span><button class="sm" data-pk="${it.id}">Open</button> <button class="ghost sm" data-pd="${it.id}">Delete</button></span></div>`).join('')}</section>` : '';
  el.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = +(b.dataset.pk || b.dataset.pd), it = items.find(x => x.id === id); if (!it) return;
    if (b.dataset.pd) { if (confirm('Delete this parked sheet?')) { await Park.del(id); parkNote() } return }
    const r = await read(dataToBlob(it.data), false, false, it); if (r === 'fail') toast('Could not read the parked photo.', 'error');
  };
}

/* Interview mode: ask the questions out loud and tap the answers. No paper needed. */
function interview() {
  const s = surveys.find(x => x.id === $('#s').value); if (!s) return toast('Choose a survey first.', 'error');
  const qs = s.questions, ans = qs.map(q => q.type === 'text' ? '' : []), host = $('#v'); let i = 0, first = true;
  const step = d => { i = Math.min(qs.length, Math.max(0, i + d)); draw() };
  const finish = () => {
    host.innerHTML = `<section><h3>Review</h3>${qs.map((q, k) => `<div class="log"><small class="muted">${k + 1}. ${esc(q.text)}</small><br><b>${q.type === 'text' ? esc(ans[k] || '—') : (ans[k].map(j => esc(q.choices[j])).join(', ') || '—')}</b></div>`).join('')}<div class="row" style="margin-top:10px"><button class="ghost" id="ib">Back</button><button id="isv">${icon('check')} Save interview</button></div></section>`;
    $('#ib').onclick = () => { i = qs.length - 1; draw() };
    $('#isv').onclick = async () => {
      $('#isv').disabled = true; const id = 'I-' + Date.now().toString(36).slice(-4) + crypto.randomUUID().slice(0, 3); let queued = false, qid = null;
      try { const r = await db.from('responses').upsert({survey_id:s.id, sheet_id:id, answers:ans, image_path:null}, {onConflict:'sheet_id'}); if (r.error) throw r.error }
      catch (e) { if (!isOfflineError(e)) { $('#isv').disabled = false; return alert(e.message) } qid = await Queue.add({surveyId:s.id, sheetId:id, answers:ans, path:null, blob:null, at:Date.now()}); queued = true; queueNote() }
      beep(660, 880, 1100); buzz(60); lastSave = {surveyId:s.id, sheetId:id, p:0, prev:null, queueId:queued ? qid : null}; onSaved(id, 0, queued);
      host.innerHTML = `<section>${queued ? icon('offline') + ' Saved on this phone. It uploads when you are online. ' : ''}Interview saved.<div class="row"><button id="inx">Start the next interview</button><button class="ghost sm" data-undo>${icon('undo', 16)} Undo</button></div></section>`;
      $('#inx').onclick = interview;
    };
  };
  const draw = () => {
    if (i >= qs.length) return finish();
    const q = qs[i], multi = q.type === 'multi', text = q.type === 'text';
    host.innerHTML = `<section><div class="row" style="justify-content:space-between"><small class="muted">Question ${i + 1} of ${qs.length}</small><button class="ghost sm" id="ix">Stop</button></div><div class="goal"><i style="width:${i / qs.length * 100}%"></i></div><h3>${esc(q.text)}</h3>${multi ? '<p class="muted"><small>Tap all that apply, then Next.</small></p>' : ''}
      ${text ? `<textarea id="it" rows="3" placeholder="Type the answer">${esc(ans[i])}</textarea>` : q.choices.map((c, j) => `<button class="choice-big ${ans[i].includes(j) ? '' : 'ghost'}" data-c="${j}">${esc(c)}</button>`).join('')}
      <div class="row" style="margin-top:10px"><button class="ghost" id="ib" ${i ? '' : 'disabled'}>Back</button><button id="in">${i === qs.length - 1 ? 'Finish' : 'Next'}</button></div></section>`;
    if (first) { host.scrollIntoView({behavior:'smooth'}); first = false }
    $('#ix').onclick = () => { if (confirm('Stop this interview? Nothing will be saved.')) host.innerHTML = '' };
    $('#ib').onclick = () => { if (text) ans[i] = $('#it').value.trim(); step(-1) };
    $('#in').onclick = () => { if (text) ans[i] = $('#it').value.trim(); step(1) };
    host.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
      const j = +b.dataset.c;
      if (multi) { ans[i] = ans[i].includes(j) ? ans[i].filter(x => x !== j) : [...ans[i], j].sort((a, b) => a - b); return draw() }
      ans[i] = [j]; buzz(20); setTimeout(() => step(1), 180);
    });
  };
  draw();
}
