/* ---------- Sharing a survey by link, and the public page people open from that link ---------- */
const siteBase = () => {
  const c = window.CONFIG?.site; if (c) return c.replace(/\/*$/, '/');
  return /^https?:/.test(location.protocol) && !window.Capacitor?.isNativePlatform() ? location.origin + location.pathname.replace(/[^/]*$/, '') : '';
};
const surveyLink = s => siteBase() + '?s=' + s.id;
const localInput = iso => { if (!iso) return ''; const d = new Date(iso); return `${day(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}` };
const qrGif = link => { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createDataURL(8, 4) };
const copyText = async t => { try { await navigator.clipboard.writeText(t); return true } catch { const i = document.createElement('input'); i.value = t; document.body.append(i); i.select(); const ok = document.execCommand('copy'); i.remove(); return ok } };

/* ----- Admin: the Share panel on each survey card ----- */
function shareSurvey(s, card) {
  const old = card.querySelector('.sharebox'); if (old) return old.remove();
  const ready = 'online' in s, ready5 = 'results_public' in s, base = siteBase(), link = surveyLink(s), resLink = base + '?r=' + s.id;
  card.insertAdjacentHTML('beforeend', `<div class="sharebox">
    ${ready ? '' : '<p class="summary">Sharing needs a one-time database update. Run <b>schema-update-v4.sql</b> in Supabase (SQL Editor), then reload.</p>'}
    ${base ? '' : '<p class="summary">Add your website address to <b>www/config.js</b> as <b>site</b> (for example <i>site: \'https://your-site.vercel.app\'</i>) so links work from the Android app.</p>'}
    <label class="switch"><input type="checkbox" data-f="online" ${s.online ? 'checked' : ''} ${ready && base ? '' : 'disabled'}>Accept answers online (anyone with the link)</label>
    <div data-area ${s.online ? '' : 'hidden'}>
      <label>Survey link</label><div class="linkrow"><input readonly value="${esc(link)}" aria-label="Survey link"><button data-do="copy">Copy</button></div>
      <div class="row"><button data-do="share" class="ghost">Share…</button><a class="btn ghost" data-do="fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}">Facebook</a><a class="btn ghost" data-do="sms" href="sms:?&body=${encodeURIComponent(s.title + ' ' + link)}">Text</a><a class="btn ghost" data-do="mail" href="mailto:?subject=${encodeURIComponent(s.title)}&body=${encodeURIComponent('Please answer our survey: ' + link)}">Email</a><a class="btn ghost" data-do="open" target="_blank" rel="noopener" href="${esc(link)}">Open form</a></div>
      <div class="qrrow"><img src="${s.online && base ? qrGif(link) : ''}" alt="QR code of the survey link"><div><p class="muted"><small>People can scan this with their phone camera.</small></p><button data-do="png" class="ghost">Download QR</button><button data-do="poster" class="ghost">Print QR poster</button></div></div>
      <p class="muted" data-count></p>
    </div>
    <label class="switch"><input type="checkbox" data-f="results_public" ${s.results_public ? 'checked' : ''} ${ready5 && base ? '' : 'disabled'}>Publish live results (counts only, no names or written answers)</label>
    ${ready5 ? '' : '<p class="muted"><small>For live results and targets, run <b>schema-update-v5.sql</b> in Supabase.</small></p>'}
    <div data-rarea ${s.results_public ? '' : 'hidden'}><label>Results link</label><div class="linkrow"><input readonly value="${esc(resLink)}" aria-label="Results link"><button data-do="rcopy">Copy</button><a class="btn ghost" target="_blank" rel="noopener" href="${esc(resLink)}">Open</a></div></div>
    <details><summary>Options</summary>
      <label>Target number of answers <input type="number" min="1" data-f="target" value="${s.target ?? ''}" placeholder="No target" ${ready5 ? '' : 'disabled'}></label>
      <label>Close automatically on <input type="datetime-local" data-f="closes_at" value="${localInput(s.closes_at)}"></label>
      <label>Stop after this many answers <input type="number" min="1" data-f="max_responses" value="${s.max_responses ?? ''}" placeholder="No limit"></label>
      <label class="switch"><input type="checkbox" data-f="require_all" ${s.require_all ? 'checked' : ''}>Every question must be answered</label>
      <label>Thank-you message <textarea data-f="thanks" placeholder="Thank you! Your answers were sent.">${esc(s.thanks)}</textarea></label>
      <button data-do="save" ${ready ? '' : 'disabled'}>Save options</button>
    </details>
    <p class="muted"><small>Anyone who has the link can answer, and the same person could answer more than once. Share it only where you want it public. Online answers are marked <b>Online</b> in Results.</small></p></div>`);
  const box = card.querySelector('.sharebox'), q = x => box.querySelector(x), val = f => q(`[data-f=${f}]`);
  const patch = async (fields, msg) => {
    const r = await db.from('surveys').update(fields).eq('id', s.id).select();
    if (r.error) { alert(/column/.test(r.error.message) ? 'Please run schema-update-v4.sql in Supabase first.' : r.error.message); return false }
    if (!r.data.length) { alert('Not allowed.'); return false }
    Object.assign(s, fields); toast(msg); return true;
  };
  const counts = async () => { const r = await db.from('responses').select('id', {count:'exact', head:true}).eq('survey_id', s.id).eq('source', 'online'); if (!r.error) q('[data-count]').textContent = `${r.count || 0} online answer(s) so far.` };
  if (s.online) counts();
  val('online').onchange = async e => {
    const on = e.target.checked;
    if (!await patch({online:on}, on ? 'Online answers are ON' : 'Online answers are OFF')) return e.target.checked = !on;
    audit(on ? 'Turned on online answers' : 'Turned off online answers', s.title);
    q('[data-area]').hidden = !on; if (on) { q('.qrrow img').src = qrGif(link); counts() }
    const t = card.querySelector('.badge.online'); if (t) t.hidden = !on;
  };
  val('results_public').onchange = async e => {
    const on = e.target.checked;
    if (!await patch({results_public:on}, on ? 'Live results are public' : 'Live results are private')) return e.target.checked = !on;
    audit(on ? 'Published live results' : 'Hid live results', s.title); q('[data-rarea]').hidden = !on;
  };
  box.onclick = async e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const d = b.dataset.do;
    if (d === 'rcopy') return toast(await copyText(resLink) ? 'Results link copied' : 'Press and hold the link to copy it');
    if (d === 'copy') return toast(await copyText(link) ? 'Link copied' : 'Press and hold the link to copy it');
    if (d === 'share') return navigator.share ? navigator.share({title:s.title, text:`Please answer our survey: ${s.title}`, url:link}).catch(() => {}) : toast(await copyText(link) ? 'Link copied' : 'Could not share');
    if (d === 'png') {
      const img = new Image(); img.src = qrGif(link); await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 1000; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, 1000, 1000); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, 1000, 1000);
      return saveFile(`survey-qr-${s.title.replace(/[^\w]+/g, '-').slice(0, 30)}.png`, c.toDataURL('image/png').split(',')[1], 'image/png', true);
    }
    if (d === 'poster') {
      if (window.Capacitor?.isNativePlatform()) return alert('Print the poster from a computer.');
      $('#print').innerHTML = `<div class="poster"><img src="logo.png" alt=""><h1>${esc(s.title)}</h1><p>${esc(s.description || 'Please take a minute to answer our survey.')}</p><img class="pqr" src="${qrGif(link)}" alt="QR code"><h2>Scan the QR code with your phone camera</h2><p class="plink">${esc(link)}</p></div>`;
      return setTimeout(() => print(), 250);
    }
    if (d === 'save') {
      const mx = val('max_responses').value.trim(), cl = val('closes_at').value;
      const tg = val('target').value.trim();
      if ((mx && !(+mx >= 1)) || (tg && !(+tg >= 1))) return alert('Limits and targets must be 1 or more.');
      const f = {closes_at:cl ? new Date(cl).toISOString() : null, max_responses:mx ? Math.floor(+mx) : null, require_all:val('require_all').checked, thanks:val('thanks').value.trim() || null};
      if (ready5) f.target = tg ? Math.floor(+tg) : null;
      if (await patch(f, 'Options saved')) audit('Changed sharing options', s.title);
    }
  };
}

/* ----- Public pages (no login): language ----- */
const LANG = {
  en:{other:'Filipino', unavailable:'Survey not available', unavailableP:'This link is not valid, or the survey is not accepting answers right now.', closed:'This survey is closed', closedP:'It is no longer accepting answers. Thank you for your interest.',
    q:n => `${n} question(s)`, allReq:'all required', until:'open until', again:'You already sent answers from this device. You can send another if it is for a different person.', type:'Type your answer', multi:'Choose all that apply.',
    submit:'Submit answers', sending:'Sending…', need1:'Please answer at least one question.', needAll:n => `Please answer all questions (${n} left).`, net:'Could not send. Please check your internet and try again.',
    thanks:'Thank you!', sent:'Your answers were sent.', another:'Send another answer', limit:'This survey has reached its limit of answers.',
    live:'Live results', based:n => `Based on ${n} answer(s)`, goal:(n, t) => `${n} of ${t} target answers`, written:n => `${n} written answer(s) (not shown)`, noRes:'Results not available', noResP:'These results are not public.', updated:'Updates by itself every 30 seconds.', pct:'of all answers'},
  fil:{other:'English', unavailable:'Hindi available ang survey', unavailableP:'Hindi tama ang link na ito, o hindi tumatanggap ng sagot ang survey sa ngayon.', closed:'Sarado na ang survey na ito', closedP:'Hindi na ito tumatanggap ng sagot. Salamat sa inyong interes.',
    q:n => `${n} tanong`, allReq:'kailangang sagutan lahat', until:'bukas hanggang', again:'Nakapagpadala na kayo ng sagot mula sa device na ito. Maaari pang magpadala kung para sa ibang tao.', type:'I-type ang inyong sagot', multi:'Piliin lahat ng naaangkop.',
    submit:'Ipadala ang sagot', sending:'Ipinapadala…', need1:'Sagutin po ang kahit isang tanong.', needAll:n => `Pakisagot po ang lahat ng tanong (${n} pa).`, net:'Hindi naipadala. Pakisuri ang internet at subukan muli.',
    thanks:'Maraming salamat!', sent:'Naipadala na ang inyong mga sagot.', another:'Magpadala ng isa pang sagot', limit:'Naabot na ang limitasyon ng mga sagot sa survey na ito.',
    live:'Live na resulta', based:n => `Batay sa ${n} sagot`, goal:(n, t) => `${n} sa target na ${t} sagot`, written:n => `${n} nakasulat na sagot (hindi ipinapakita)`, noRes:'Walang resulta', noResP:'Hindi pampubliko ang mga resultang ito.', updated:'Awtomatikong nag-a-update bawat 30 segundo.', pct:'ng lahat ng sagot'}
};
let lang = (() => { try { const v = localStorage.getItem('lang'); if (v) return v } catch {} return /^(fil|tl)/i.test(navigator.language || '') ? 'fil' : 'en' })();
const L = () => LANG[lang];
const setLang = v => { lang = v; try { localStorage.setItem('lang', v) } catch {} };
const pubPage = html => { main.innerHTML = `<div class="pub"><div class="pubhead"><img src="logo.png" alt=""><span>Survey Tally</span><button class="ghost langbtn" id="lang">${L().other}</button></div>${html}</div>`; };
const pubMsg = (t, p) => pubPage(`<section class="pubcard center"><h2>${t}</h2><p class="muted">${p}</p></section>`);

/* ----- Public: the page people see when they open a survey link ----- */
async function publicForm(id) {
  document.body.classList.add('guest');
  const r = await db.from('surveys').select('id,title,description,location,questions,closes_at,thanks,require_all,online').eq('id', id).maybeSingle();
  const s = r.data;
  const gate = () => !s || r.error || !s.online ? pubMsg(L().unavailable, L().unavailableP) : s.closes_at && new Date(s.closes_at) < new Date() ? pubMsg(L().closed, L().closedP) : null;
  let answeredBefore = false; try { answeredBefore = !!localStorage.getItem('answered:' + id) } catch {}
  let view = 'form';
  const draw = (keep) => {
    if (gate()) return bindLang();
    if (view === 'done') return finish();
    const t = L();
    pubPage(`<section class="pubcard"><h2>${esc(s.title)}</h2>${s.description ? `<p>${esc(s.description)}</p>` : ''}<small class="muted">${s.location ? esc(s.location) + ' · ' : ''}${t.q(s.questions.length)}${s.require_all ? ' · ' + t.allReq : ''}${s.closes_at ? ` · ${t.until} ${when(s.closes_at)}` : ''}</small>
      ${answeredBefore ? `<p class="summary">${t.again}</p>` : ''}</section>
      <div class="pubbar"><i id="prog"></i></div>
      ${s.questions.map((q, i) => `<section class="q" data-i="${i}"><div class="qhead"><span class="qn">${i + 1}</span><div class="qt">${esc(q.text)}${s.require_all ? ' <span class="req">*</span>' : ''}</div></div>
        ${q.type === 'text' ? `<textarea data-a="${i}" maxlength="1000" placeholder="${t.type}"></textarea>`
          : `<div class="chips">${q.choices.map((c, j) => `<label class="chip-c"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="q${i}" data-a="${i}" value="${j}"><span>${esc(c)}</span></label>`).join('')}</div>${q.type === 'multi' ? `<small class="muted">${t.multi}</small>` : ''}`}</section>`).join('')}
      <input class="hp" id="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      <p id="err" class="summary" hidden></p>
      <div class="actionbar pub-act"><button id="send">${t.submit}</button></div>`);
    if (keep) keep.forEach((a, i) => { if (typeof a === 'string') { const e = $(`[data-a="${i}"]`); if (e) e.value = a } else a.forEach(j => { const e = $(`[data-a="${i}"][value="${j}"]`); if (e) e.checked = true }) });
    bindLang(); const collect = () => s.questions.map((q, i) => q.type === 'text' ? $(`[data-a="${i}"]`).value.trim() : $$(`[data-a="${i}"]:checked`).map(x => +x.value));
    const empty = (q, a) => q.type === 'text' ? !a : !a.length;
    const progress = () => { const a = collect(); $('#prog').style.width = a.filter((x, i) => !empty(s.questions[i], x)).length / s.questions.length * 100 + '%' };
    progress(); main.oninput = main.onchange = e => { e?.target?.closest?.('.q')?.classList.remove('flag'); progress() };
    drawKeep = collect;
    $('#send').onclick = async () => {
      const a = collect(), err = $('#err'); err.hidden = true;
      $$('.q').forEach(el => el.classList.remove('flag'));
      const missing = s.questions.map((q, i) => i).filter(i => empty(s.questions[i], a[i]));
      if (missing.length === s.questions.length || (s.require_all && missing.length)) {
        missing.forEach(i => $(`.q[data-i="${i}"]`).classList.add('flag'));
        err.textContent = s.require_all ? t.needAll(missing.length) : t.need1; err.hidden = false;
        return $(`.q[data-i="${missing[0]}"]`).scrollIntoView({behavior:'smooth', block:'center'});
      }
      if ($('#hp').value) { view = 'done'; return draw() }           // a robot filled the hidden field: pretend it worked
      $('#send').disabled = true; $('#send').textContent = t.sending;
      const res = await db.rpc('submit_online', {sid:id, ans:a});
      if (res.error) {
        $('#send').disabled = false; $('#send').textContent = t.submit; const m = res.error.message || '';
        err.textContent = /closed/i.test(m) ? t.closed : /limit/i.test(m) ? t.limit : /not accepting/i.test(m) ? t.unavailableP : /^Please answer/.test(m) ? m : t.net; err.hidden = false;
        return err.scrollIntoView({behavior:'smooth', block:'center'});
      }
      try { localStorage.setItem('answered:' + id, '1') } catch {}
      answeredBefore = true; view = 'done'; draw(); scrollTo(0, 0);
    };
  };
  let drawKeep = null;
  const finish = () => { const t = L(); pubPage(`<section class="pubcard center"><div class="tick">✓</div><h2>${t.thanks}</h2><p>${esc(s.thanks || t.sent)}</p><button id="again" class="ghost">${t.another}</button></section>`); bindLang(); $('#again').onclick = () => { view = 'form'; draw(); scrollTo(0, 0) } };
  const bindLang = () => { const b = $('#lang'); if (b) b.onclick = () => { const keep = view === 'form' && drawKeep ? (() => { try { return drawKeep() } catch { return null } })() : null; setLang(lang === 'en' ? 'fil' : 'en'); draw(keep) } };
  draw();
}

/* ----- Public: live results page (counts only) ----- */
async function publicResults(id) {
  document.body.classList.add('guest');
  const render = d => {
    const t = L(), bars = d.questions.map((q, i) => q.type === 'text' ? `<section class="q"><div class="qhead"><span class="qn">${i + 1}</span><div class="qt">${esc(q.text)}</div></div><p class="muted">${t.written(q.answered)}</p></section>`
      : `<section class="q"><div class="qhead"><span class="qn">${i + 1}</span><div class="qt">${esc(q.text)}</div></div>${q.choices.map((c, j) => { const p = d.total ? Math.round(q.counts[j] / d.total * 1000) / 10 : 0; return `<div class="rline"><span>${esc(c)}</span><b>${q.counts[j]} · ${p}%</b></div><div class="bar" style="width:${Math.max(p, .5)}%"></div>` }).join('')}</section>`).join('');
    pubPage(`<section class="pubcard"><h2>${esc(d.title)}</h2>${d.description ? `<p>${esc(d.description)}</p>` : ''}<p><b>${t.live}</b> · ${t.based(d.total)}</p>
      ${d.target ? `<div class="pubbar" style="position:static"><i style="width:${Math.min(100, d.total / d.target * 100)}%"></i></div><small class="muted">${t.goal(d.total, d.target)}</small>` : ''}<p class="muted"><small>${t.updated}</small></p></section>${bars}`);
    const b = $('#lang'); if (b) b.onclick = () => { setLang(lang === 'en' ? 'fil' : 'en'); render(d) };
  };
  const load = async first => {
    const r = await db.rpc('public_results', {sid:id});
    if (r.error || !r.data) { if (first) pubMsg(L().noRes, L().noResP); return }
    render(r.data);
  };
  await load(true);
  setInterval(() => { if (!document.hidden && $('.pub')) load(false) }, 30000);
}
