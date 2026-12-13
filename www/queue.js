/* ---------- Offline save queue: scanned sheets wait on this phone until the internet is back ---------- */
const Outbox = (() => {
  const open = () => new Promise((res, rej) => { const r = indexedDB.open('survey-tally', 1); r.onupgradeneeded = () => r.result.createObjectStore('outbox', {keyPath:'key', autoIncrement:true}); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) });
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('outbox', mode), req = fn(t.objectStore('outbox')); t.oncomplete = () => { d.close(); res(req?.result) }; t.onerror = t.onabort = () => { d.close(); rej(t.error) } }) };
  return {add:i => tx('readwrite', s => s.add({...i, created:Date.now()})), all:() => tx('readonly', s => s.getAll()), del:k => tx('readwrite', s => s.delete(k)), put:i => tx('readwrite', s => s.put(i))};
})();

let flushing = false;
async function flushOutbox(manual) {
  if (flushing || typeof me === 'undefined' || !me) return;
  flushing = true; let sent = 0;
  try {
    for (const it of await Outbox.all().catch(() => [])) {
      if (it.error && !manual) continue;
      const stop = async e => { if (isNet(e)) return true; await Outbox.put({...it, error:e.message}); return false };
      const old = await db.from('responses').select('survey_id,answers').eq('sheet_id', it.sheetId).maybeSingle();
      if (old.error) { if (await stop(old.error)) break; continue }
      const have = old.data?.answers || [];
      if (old.data && (old.data.survey_id !== it.surveyId || it.slice.some((_, k) => have[it.base + k] != null))) { await Outbox.put({...it, error:'This sheet was already saved from another device.'}); continue }
      const all = Array.from({length:it.total}, (_, i) => i >= it.base && i < it.base + it.slice.length ? it.slice[i - it.base] : have[i] ?? null);
      const up = await db.storage.from('scans').upload(it.path, it.blob, {upsert:true});
      if (up.error) { if (await stop(up.error)) break; continue }
      const out = await db.from('responses').upsert({survey_id:it.surveyId, sheet_id:it.sheetId, answers:all, image_path:it.path}, {onConflict:'sheet_id'});
      if (out.error) { if (await stop(out.error)) break; continue }
      await Outbox.del(it.key); sent++;
    }
  } finally { flushing = false }
  if (sent) { toast(`${sent} saved sheet(s) uploaded`); audit('Uploaded offline sheets', `${sent} sheet(s)`) }
  await refreshOutbox();
}
async function refreshOutbox() {
  let el = $('#outbox'), items = []; try { items = await Outbox.all() } catch {}
  if (!items.length) return el?.remove();
  if (!el) { el = document.createElement('div'); el.id = 'outbox'; document.body.append(el) }
  const stuck = items.filter(i => i.error).length, open = el.classList.contains('open');
  el.innerHTML = `<button class="pill" data-ob="toggle">${stuck ? '⚠' : '⬆'} ${items.length} sheet(s) waiting to upload</button>` + (open ? `<div class="obpanel">${items.map(i => `<div class="obrow"><div><b>${esc(i.sheetId)}</b> <small>page ${i.page + 1}</small><br><small class="${i.error ? 'dup' : 'muted'}">${esc(i.error || (navigator.onLine ? 'Waiting…' : 'Waiting for internet'))}</small></div><button class="ghost" data-ob="del" data-k="${i.key}">Discard</button></div>`).join('')}<button data-ob="now">Upload now</button></div>` : '');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ob]'); if (!b) return;
  if (b.dataset.ob === 'toggle') { $('#outbox').classList.toggle('open'); return refreshOutbox() }
  if (b.dataset.ob === 'now') return flushOutbox(true);
  if (b.dataset.ob === 'del' && confirm('Discard this saved sheet? It will NOT be uploaded.')) { await Outbox.del(+b.dataset.k); refreshOutbox() }
});
addEventListener('online', () => flushOutbox());
setInterval(() => { if (navigator.onLine) flushOutbox() }, 30000);
