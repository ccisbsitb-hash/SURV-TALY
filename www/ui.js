/* Shared helpers: dark mode, offline queue, bottom sheet. Loaded before app.js. */

/* ---------- theme ---------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t) } catch {}
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#020f2b' : '#041d4f');
  document.querySelectorAll('[data-theme-btn]').forEach(b => b.innerHTML = icon(t === 'dark' ? 'sun' : 'moon', 20) + (b.dataset.label ? (t === 'dark' ? ' Light mode' : ' Dark mode') : ''));
}
const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
let installEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e });
const buzz = p => { if (localStorage.getItem('novib') !== '1') try { navigator.vibrate?.(p) } catch {} };
const setSize = n => { document.documentElement.style.setProperty('--fs', n + 'px'); try { localStorage.setItem('fs', n) } catch {} };
document.addEventListener('DOMContentLoaded', () => {
  setSize(+localStorage.getItem('fs') || 15);
  try { Scanner.setSensitivity(localStorage.getItem('sens') || 'normal') } catch {}
  if (localStorage.getItem('contrast') === '1') document.documentElement.dataset.contrast = 'high';
  const m = document.getElementById('themeM'); m.dataset.themeBtn = ''; m.onclick = toggleTheme;
  setTheme(document.documentElement.dataset.theme || 'light');
});

/* ---------- offline queue: sheets scanned without internet are kept on the phone and uploaded later ---------- */
const store = name => {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('survey-tally', 2);
    r.onupgradeneeded = () => { const d = r.result; for (const n of ['q', 'park']) if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, {keyPath:'id', autoIncrement:true}) };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(name, mode), out = fn(t.objectStore(name)); t.oncomplete = () => { d.close(); res(out.result) }; t.onerror = () => rej(t.error) }) };
  return {
    add: item => tx('readwrite', s => s.add(item)),
    all: () => tx('readonly', s => s.getAll()),
    del: id => tx('readwrite', s => s.delete(id)),
    count: () => tx('readonly', s => s.count()).catch(() => 0),
  };
};
const Queue = store('q'), Park = store('park');  // Queue: finished sheets waiting for internet. Park: sheets set aside to check later.
const isOfflineError = e => !navigator.onLine || /failed to fetch|network|load failed|timeout/i.test(e?.message || String(e));
let syncing = false;
async function syncQueue(quiet) {
  if (syncing || !navigator.onLine) return 0;
  syncing = true; let sent = 0;
  try {
    for (const it of await Queue.all()) {
      try {
        if (it.blob) { const up = await db.storage.from('scans').upload(it.path, it.blob, {upsert:true}); if (up.error) throw up.error }
        const cur = await db.from('responses').select('survey_id,answers').eq('sheet_id', it.sheetId).maybeSingle();
        if (cur.error) throw cur.error;
        // keep pages that were saved from another phone in the meantime
        const answers = it.answers.map((a, i) => a === null && cur.data?.survey_id === it.surveyId ? cur.data.answers[i] ?? null : a);
        const res = await db.from('responses').upsert({survey_id:it.surveyId, sheet_id:it.sheetId, answers, image_path:it.path}, {onConflict:'sheet_id'});
        if (res.error) throw res.error;
        await Queue.del(it.id); sent++;
      } catch (e) { if (isOfflineError(e)) break; if (!quiet) toast('Could not upload sheet ' + it.sheetId + ': ' + e.message, 'error'); break }
    }
  } finally { syncing = false }
  if (sent) { toast(`${sent} saved sheet(s) uploaded`, 'good'); audit('Uploaded offline sheets', `${sent} sheet(s)`); }
  document.dispatchEvent(new Event('queue-changed'));
  return sent;
}
addEventListener('online', () => { try { if (db) syncQueue(true) } catch {} });

/* ---------- bottom sheet (used by the "More" button on phones) ---------- */
function sheetMenu(items) {
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet-box" role="dialog">${items.map((it, i) => `<button data-i="${i}">${icon(it.icon, 20)} ${it.label}</button>`).join('')}<button data-i="x" class="ghost" style="justify-content:center">Close</button></div>`;
  bg.onclick = e => { const b = e.target.closest('button'); if (e.target === bg || b) { bg.remove(); if (b && b.dataset.i !== 'x') items[b.dataset.i].run() } };
  document.body.append(bg);
}
