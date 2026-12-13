/* Survey Tally scanner engine.
   Pure functions on grayscale arrays, so it runs in the browser and in Node tests.
   Pipeline: find 4 black squares (adaptive threshold) -> work out sheet rotation (QR position)
   -> straighten the page -> remove shadows -> measure every circle -> judge each question. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Scanner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MARKS = [[50, 50], [950, 50], [950, 1364], [50, 1364]];
  const SW = 1000, SH = 1414, QR_AT = [835, 175];
  const R_IN = 11;            // measured inside the printed circle (radius 16)
  const QOPT = {inversionAttempts: 'dontInvert'};
  let HI = 0.40, LO = 0.14; // ink score: filled / maybe
  const SENS = {strict: [0.5, 0.2], normal: [0.4, 0.14], sensitive: [0.3, 0.09]};
  const setSensitivity = k => { [HI, LO] = SENS[k] || SENS.normal };

  /* ---------- geometry ---------- */
  function homography(src, dst) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let i = 0; i < 8; i++) {
      let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (Math.abs(A[p][i]) < 1e-12) return null;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < 8; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let k = i; k < 9; k++) A[r][k] -= f * A[i][k]; }
    }
    return A.map((r, i) => r[8] / r[i]);
  }
  const apply = (H, x, y) => { const z = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z]; };

  /* ---------- finding the four black squares ---------- */
  function integral(g, w, h) {
    const W = w + 1, I = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + row; } }
    return I;
  }
  function boxMean(I, w, h, x0, y0, x1, y1) {
    x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(w, x1 | 0); y1 = Math.min(h, y1 | 0);
    if (x1 <= x0 || y1 <= y0) return 255;
    const W = w + 1;
    return (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
  }
  function candidates(g, w, h) {
    const I = integral(g, w, h), half = Math.max(8, Math.round(Math.min(w, h) / 12));
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = g[y * w + x]; if (v > 150) continue;
      const m = boxMean(I, w, h, x - half, y - half, x + half + 1, y + half + 1);
      if (v < m * 0.72 && m - v > 28) mask[y * w + x] = 1;
    }
    const seen = new Uint8Array(w * h), out = [], minA = Math.max(60, w * h * 0.00012), maxA = w * h * 0.02;
    const stack = new Int32Array(w * h);
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] || seen[s]) continue;
      let sp = 0; stack[sp++] = s; seen[s] = 1;
      let n = 0, a = w, b = 0, c = h, d = 0;
      while (sp) {
        const p = stack[--sp], x = p % w, y = (p / w) | 0; n++;
        if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y;
        if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack[sp++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack[sp++] = p + 1; }
        if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; stack[sp++] = p - w; }
        if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; stack[sp++] = p + w; }
      }
      if (n < minA || n > maxA) continue;
      const bw = b - a + 1, bh = d - c + 1, ar = bw / bh;
      if (ar < 0.5 || ar > 2 || n / (bw * bh) < 0.5) continue;
      // a real mark is solid and sits on bright paper
      const cx0 = a + bw * 0.25, cx1 = b - bw * 0.25, cy0 = c + bh * 0.25, cy1 = d - bh * 0.25;
      const inner = boxMean(I, w, h, cx0, cy0, cx1 + 1, cy1 + 1);
      const ex = Math.max(bw, bh) * 0.9;
      const outerSum = boxMean(I, w, h, a - ex, c - ex, b + ex + 1, d + ex + 1) * (Math.min(w, b + ex + 1) - Math.max(0, a - ex)) * (Math.min(h, d + ex + 1) - Math.max(0, c - ex));
      const boxSum = boxMean(I, w, h, a, c, b + 1, d + 1) * bw * bh;
      const ringArea = (Math.min(w, b + ex + 1) - Math.max(0, a - ex)) * (Math.min(h, d + ex + 1) - Math.max(0, c - ex)) - bw * bh;
      const ring = ringArea > 0 ? (outerSum - boxSum) / ringArea : 255;
      if (!(ring - inner > 45 && inner < ring * 0.6)) continue;
      // sub-pixel centre, weighted by darkness
      let sw = 0, sx = 0, sy = 0; const pad = 3;
      for (let y = Math.max(0, c - pad); y <= Math.min(h - 1, d + pad); y++) for (let x = Math.max(0, a - pad); x <= Math.min(w - 1, b + pad); x++) {
        const wt = Math.max(0, ring - g[y * w + x]); sw += wt; sx += wt * x; sy += wt * y;
      }
      out.push({x: sx / sw, y: sy / sw, n, size: Math.sqrt(n)});
    }
    return out;
  }
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function orderClockwise(pts) {
    const cx = pts.reduce((t, p) => t + p[0], 0) / 4, cy = pts.reduce((t, p) => t + p[1], 0) / 4;
    const s = pts.slice().sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
    let k = 0; s.forEach((p, i) => { if (p[0] + p[1] < s[k][0] + s[k][1]) k = i; });
    return [0, 1, 2, 3].map(i => s[(k + i) % 4]);
  }
  function pickQuad(cs, w, h) {
    cs = cs.slice().sort((a, b) => b.n - a.n).slice(0, 12);
    let best = null;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) for (let k = j + 1; k < cs.length; k++) for (let l = k + 1; l < cs.length; l++) {
      const set = [cs[i], cs[j], cs[k], cs[l]], q = orderClockwise(set.map(c => [c.x, c.y]));
      if (!(cross(q[0], q[1], q[2]) > 0 && cross(q[1], q[2], q[3]) > 0 && cross(q[2], q[3], q[0]) > 0 && cross(q[3], q[0], q[1]) > 0)) continue;
      const sizes = set.map(c => c.size), sim = Math.min(...sizes) / Math.max(...sizes);
      if (sim < 0.4) continue;
      const s = [dist(q[0], q[1]), dist(q[1], q[2]), dist(q[2], q[3]), dist(q[3], q[0])];
      if (Math.min(s[0], s[2]) / Math.max(s[0], s[2]) < 0.5 || Math.min(s[1], s[3]) / Math.max(s[1], s[3]) < 0.5) continue;
      const aspect = Math.max((s[0] + s[2]) / (s[1] + s[3]), (s[1] + s[3]) / (s[0] + s[2]));
      const area = Math.abs(cross(q[0], q[1], q[2]) + cross(q[0], q[2], q[3])) / 2;
      const score = area * sim * (1 - Math.min(0.7, Math.abs(Math.log(aspect / 1.46))));
      if (!best || score > best.score) best = {score, q, area};
    }
    return best;
  }

  /* ---------- straighten + remove shadows ---------- */
  function bilinear(g, w, h, u, v) {
    if (u < 0 || v < 0 || u > w - 1 || v > h - 1) return 255;
    const x = u | 0, y = v | 0, fx = u - x, fy = v - y, i = y * w + x, x1 = x < w - 1 ? 1 : 0, y1 = y < h - 1 ? w : 0;
    return (g[i] * (1 - fx) + g[i + x1] * fx) * (1 - fy) + (g[i + y1] * (1 - fx) + g[i + y1 + x1] * fx) * fy;
  }
  function rectify(g, w, h, H) {
    const out = new Uint8Array(SW * SH);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const z = H[6] * x + H[7] * y + 1;
      out[y * SW + x] = bilinear(g, w, h, (H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z) + 0.5;
    }
    return out;
  }
  // Divide by the local paper brightness so shadows and uneven light stop mattering.
  function flatten(R) {
    const B = 64, gx = Math.ceil(SW / B), gy = Math.ceil(SH / B), bg = new Float32Array(gx * gy);
    for (let by = 0; by < gy; by++) for (let bx = 0; bx < gx; bx++) {
      const hist = new Uint32Array(256); let n = 0;
      for (let y = by * B; y < Math.min(SH, by * B + B); y += 2) for (let x = bx * B; x < Math.min(SW, bx * B + B); x += 2) { hist[R[y * SW + x]]++; n++; }
      let acc = 0, v = 0; while (v < 255 && acc + hist[v] < n * 0.85) acc += hist[v++];
      bg[by * gx + bx] = Math.max(40, v);
    }
    const out = new Uint8Array(SW * SH);
    for (let y = 0; y < SH; y++) {
      const fy = Math.min(gy - 1, Math.max(0, (y - B / 2) / B)), y0 = fy | 0, y1 = Math.min(gy - 1, y0 + 1), ty = fy - y0;
      for (let x = 0; x < SW; x++) {
        const fx = Math.min(gx - 1, Math.max(0, (x - B / 2) / B)), x0 = fx | 0, x1 = Math.min(gx - 1, x0 + 1), tx = fx - x0;
        const b = (bg[y0 * gx + x0] * (1 - tx) + bg[y0 * gx + x1] * tx) * (1 - ty) + (bg[y1 * gx + x0] * (1 - tx) + bg[y1 * gx + x1] * tx) * ty;
        out[y * SW + x] = Math.min(255, R[y * SW + x] * 255 / b);
      }
    }
    return out;
  }

  /* ---------- measuring circles ---------- */
  const RING = Array.from({length: 22}, (_, i) => { const a = (70 + i * (220 / 21)) * Math.PI / 180; return [Math.cos(a) * 16, Math.sin(a) * 16]; });
  function measure(F, cx, cy) {
    let bx = 0, by = 0, bs = -1e9, raw = 0;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      let s = 0;
      for (const [ox, oy] of RING) s += 255 - F[Math.round(cy + dy + oy) * SW + Math.round(cx + dx + ox)];
      s = s / RING.length; const pen = s - 0.8 * (dx * dx + dy * dy);
      if (pen > bs) { bs = pen; bx = dx; by = dy; raw = s; }
    }
    let n = 0, sum = 0, dark = 0;
    for (let y = -R_IN; y <= R_IN; y++) for (let x = -R_IN; x <= R_IN; x++) if (x * x + y * y <= R_IN * R_IN) {
      const v = F[Math.round(cy + by + y) * SW + Math.round(cx + bx + x)]; n++; sum += v; if (v < 165) dark++;
    }
    const cov = dark / n, darkness = Math.max(0, 1 - sum / n / 255);
    return {ink: 0.5 * cov + 0.5 * Math.min(1, darkness / 0.6), dx: bx, dy: by, ring: raw};
  }
  function judge(multi, inks) {
    let sel = inks.map((v, j) => v >= HI ? j : -1).filter(j => j >= 0), issue = '', conf = 'High';
    const maybe = inks.map((v, j) => v >= LO && v < HI ? j : -1).filter(j => j >= 0).sort((a, b) => inks[b] - inks[a]);
    if (!sel.length) {
      if (maybe.length === 1 || (maybe.length > 1 && inks[maybe[0]] >= 2.2 * inks[maybe[1]])) { sel = [maybe[0]]; issue = 'Light mark'; conf = 'Medium'; }
      else if (maybe.length > 1) { issue = 'Unclear mark'; conf = 'Low'; }
      else { issue = 'Unanswered'; conf = 'Low'; }
    } else if (!multi && sel.length > 1) {
      const s = sel.slice().sort((a, b) => inks[b] - inks[a]);
      if (inks[s[0]] > 1.7 * inks[s[1]] && inks[s[1]] < 0.65) { sel = [s[0]]; issue = 'Two marks, kept the darker one'; conf = 'Low'; }
      else { issue = 'More than one mark'; conf = 'Low'; }
    } else {
      const others = Math.max(0, ...inks.filter((_, j) => !sel.includes(j))), weakest = Math.min(...sel.map(j => inks[j]));
      if (others >= LO || weakest < 0.55) conf = 'Medium';
      if (others >= HI * 0.8) conf = 'Low';
    }
    return {selected: sel, issue, conf};
  }

  /* ---------- the whole pipeline ---------- */
  function qrCentre(code) { const l = code.location; return [(l.topLeftCorner.x + l.topRightCorner.x + l.bottomRightCorner.x + l.bottomLeftCorner.x) / 4, (l.topLeftCorner.y + l.topRightCorner.y + l.bottomRightCorner.y + l.bottomLeftCorner.y) / 4]; }
  function toRGBA(g) { const o = new Uint8ClampedArray(g.length * 4); for (let i = 0; i < g.length; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = g[i]; o[i * 4 + 3] = 255; } return o; }

  // opts: {jsQR, rgba (optional, for the first QR try), questions: [{skip?:true, choices:[...], pos:(j)=>[x,y]}]}
  function analyze(g, w, h, opts) {
    const jsQR = opts.jsQR, res = {ok: false, reason: ''};
    // Live camera: read the QR first. No QR, or a sheet we already handled, costs almost nothing.
    const raw = jsQR && jsQR(opts.rgba || toRGBA(g), w, h, QOPT);
    if (opts.live && !raw) { res.reason = 'noqr'; return res; }
    if (opts.live && opts.skip && opts.skip(raw.data)) { res.reason = 'done'; res.qr = raw.data; return res; }
    const pts = candidates(g, w, h), quad = pickQuad(pts, w, h);
    if (!quad) { res.reason = 'squares'; return res; }
    if (Math.sqrt(quad.area) < Math.min(w, h) * 0.3) { res.reason = 'far'; return res; }
    let rotation = -1, qr = null, uncertain = false;
    const ring = quad.q;
    const fits = r => homography(MARKS, [0, 1, 2, 3].map(i => ring[(i + r) % 4]));
    // 1) QR on the raw photo tells us which way the sheet is turned
    if (raw) {
      const c = qrCentre(raw); let bestD = 1e9;
      for (let r = 0; r < 4; r++) {
        const inv = homography([0, 1, 2, 3].map(i => ring[(i + r) % 4]), MARKS); if (!inv) continue;
        const [sx, sy] = apply(inv, c[0], c[1]), d = Math.hypot(sx - QR_AT[0], sy - QR_AT[1]);
        if (d < bestD) { bestD = d; rotation = r; }
      }
      if (bestD < 220) qr = raw.data; else rotation = -1;
    }
    // 2) no QR in the photo: straighten for each turn and read the QR on the flat page
    if (rotation < 0 && jsQR && !opts.questions) {
      for (const r of [0, 2, 1, 3]) {
        const H = fits(r); if (!H) continue;
        const flat = rectify(g, w, h, H), c = jsQR(toRGBA(flat), SW, SH, QOPT);
        if (c) { const [qx, qy] = qrCentre(c); if (Math.hypot(qx - QR_AT[0], qy - QR_AT[1]) < 220) { rotation = r; qr = c.data; break; } }
      }
    }
    if (rotation < 0 && opts.questions) { // QR unreadable (blur, glare): the printed circles show which way is up
      const score = r => { const H = fits(r); if (!H) return {s: 0}; const F = flatten(rectify(g, w, h, H)); let t = 0, n = 0;
        opts.questions.forEach(q => { if (!q.skip) q.choices.forEach((_, j) => { t += measure(F, ...q.pos(j)).ring; n++; }); });
        return {s: n ? t / n : 0, F, H}; };
      const sc = [0, 1, 2, 3].map(score), order = [0, 1, 2, 3].sort((a, b) => sc[b].s - sc[a].s);
      if (sc[order[0]].s > 45 && sc[order[0]].s > 1.8 * sc[order[1]].s) {
        rotation = order[0];
        const c = jsQR && jsQR(toRGBA(rectify(g, w, h, sc[rotation].H)), SW, SH, QOPT); if (c) qr = c.data;
      }
    }
    if (rotation < 0) { // no QR anywhere: assume upright portrait, but never trust it
      const s01 = dist(ring[0], ring[1]), s12 = dist(ring[1], ring[2]);
      rotation = s01 <= s12 ? 0 : 1; uncertain = true;
    }
    const H = fits(rotation); if (!H) { res.reason = 'squares'; return res; }
    const R = rectify(g, w, h, H), F = flatten(R);
    // image quality
    let edge = 0, contrast = 0;
    for (const [mx, my] of MARKS) for (const sgn of [-1, 1]) {
      const x0 = mx + sgn * 20; let mg = 0;
      for (let k = -8; k < 8; k++) { const a = R[my * SW + x0 + k], b = R[my * SW + x0 + k + 1]; mg = Math.max(mg, Math.abs(b - a)); }
      const inner = R[my * SW + mx], outer = R[my * SW + x0 + sgn * 12]; const c = Math.abs(outer - inner); contrast += c; edge += c > 20 ? mg / c : 0;
    }
    const quality = {sharp: edge / 8, contrast: contrast / 8, blurry: edge / 8 < 0.1, dim: contrast / 8 < 60};
    const out = {ok: true, qr, rotation, uncertain, quality, H, R, F, pts: ring};
    if (opts.questions) out.rows = readQuestions(F, opts.questions);
    return out;
  }
  function readQuestions(F, questions) {
    return questions.map(q => {
      if (q.skip) return null;
      const m = q.choices.map((_, j) => measure(F, ...q.pos(j)));
      return {inks: m.map(x => x.ink), shifts: m.map(x => [x.dx, x.dy])};
    });
  }
  // Combine several frames of the same sheet: median ink per circle, then judge again.
  function consensus(frames, questions) {
    return questions.map((q, i) => {
      if (q.skip) return null;
      const inks = q.choices.map((_, j) => { const v = frames.map(f => f[i].inks[j]).sort((a, b) => a - b); return v[v.length >> 1]; });
      const spread = Math.max(...q.choices.map((_, j) => { const v = frames.map(f => f[i].inks[j]); return Math.max(...v) - Math.min(...v); }));
      return {inks, spread};
    });
  }
  return {MARKS, SW, SH, QR_AT, setSensitivity, homography, apply, candidates, pickQuad, rectify, flatten, measure, judge, analyze, readQuestions, consensus};
});
