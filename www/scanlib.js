/* Survey Tally - scanner engine (no DOM needed, so it can be tested on its own).
   Sheet geometry: 1000 x 1414 units, four black squares at the corners, QR at top right. */
(function (root) {
  const MARKS = [[50, 50], [950, 50], [950, 1364], [50, 1364]];   // TL, TR, BR, BL
  const QR_CENTER = [835, 175];
  const R = 16;                                                      // printed bubble radius
  const pos = (q, i, j) => [90 + j * 840 / q.choices.length, 345 + i * 100];

  /* ---------- geometry ---------- */
  function solve(A) {                                               // 8x8 Gauss-Jordan
    for (let i = 0; i < 8; i++) {
      let p = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      [A[i], A[p]] = [A[p], A[i]];
      for (let r = 0; r < 8; r++) if (r !== i) { const f = A[r][i] / A[i][i]; A[r] = A[r].map((v, k) => v - f * A[i][k]) }
    }
    return A.map((r, i) => r[8] / r[i]);
  }
  // H maps sheet units -> image pixels
  const homography = (src, dst) => solve(src.flatMap(([x, y], i) => { const [u, v] = dst[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]] }));
  const project = (H, x, y) => { const z = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z] };

  // Bilinear sampler: sheet coordinates -> grey value (255 outside the photo)
  function sampler(g, w, h, H) {
    const f = (x, y) => {
      const [u, v] = project(H, x, y);
      if (!(u >= 0 && v >= 0 && u <= w - 1 && v <= h - 1)) return 255;
      const x0 = u | 0, y0 = v | 0, x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1), fx = u - x0, fy = v - y0;
      return (g[y0 * w + x0] * (1 - fx) + g[y0 * w + x1] * fx) * (1 - fy) + (g[y1 * w + x0] * (1 - fx) + g[y1 * w + x1] * fx) * fy;
    };
    f.scale = Math.sqrt(Math.abs(H[0] * H[4] - H[1] * H[3]));      // photo pixels per sheet unit (about 1 = sharp, 0.4 = small)
    return f;
  }

  /* ---------- finding the four corner squares ---------- */
  // Local (adaptive) threshold, so shadows and uneven light do not hide the squares.
  function darkMask(g, w, h) {
    const W = w + 1, I = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) { let run = 0; for (let x = 0; x < w; x++) { run += g[y * w + x]; I[(y + 1) * W + x + 1] = I[y * W + x + 1] + run } }
    const r = Math.max(10, Math.round(Math.min(w, h) / 14)), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
        const mean = (I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
        out[y * w + x] = g[y * w + x] < mean * 0.62 && g[y * w + x] < 140 ? 1 : 0;
      }
    }
    return out;
  }
  function blobs(mask, g, w, h) {
    const seen = new Uint8Array(mask.length), out = [], area = w * h, st = new Int32Array(mask.length), mem = new Int32Array(mask.length);
    for (let s = 0; s < mask.length; s++) {
      if (seen[s] || !mask[s]) continue;
      let top = 0, n = 0, sx = 0, sy = 0, a = w, b = 0, c = h, d = 0; st[top++] = s; seen[s] = 1;
      while (top) {
        const p = st[--top], x = p % w, y = (p / w) | 0; mem[n++] = p; sx += x; sy += y;
        if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y;
        if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; st[top++] = p - 1 }
        if (x < w - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; st[top++] = p + 1 }
        if (y > 0 && mask[p - w] && !seen[p - w]) { seen[p - w] = 1; st[top++] = p - w }
        if (y < h - 1 && mask[p + w] && !seen[p + w]) { seen[p + w] = 1; st[top++] = p + w }
      }
      const bw = b - a + 1, bh = d - c + 1;
      if (n < area * 0.00006 || n > area * 0.02 || a < 1 || c < 1 || b > w - 2 || d > h - 2) continue;
      if (bw / bh < .7 || bw / bh > 1.43 || n / (bw * bh) < .45) continue;
      // Square test that works at any rotation: a square's corners reach 1.25x the radius of a disc of equal area; a shaded circle reaches ~1.0x.
      const mx = sx / n, my = sy / n; let far = 0, sxx = 0, syy = 0, sxy = 0;
      for (let k = 0; k < n; k++) { const dx = mem[k] % w - mx, dy = ((mem[k] / w) | 0) - my; far = Math.max(far, dx * dx + dy * dy); sxx += dx * dx; syy += dy * dy; sxy += dx * dy }
      const reach = Math.sqrt(far) / Math.sqrt(n / Math.PI), tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)), spread = (tr / 2 + disc) / Math.max(1e-9, tr / 2 - disc);
      if (reach < 1.12 || reach > 1.45 || spread > 1.6) continue;
      // paper must surround it: the bright side of the ring around the box is far lighter than the box
      const m = Math.round(Math.max(bw, bh) * .5); let inside = 0, ni = 0; const ring = [];
      for (let y = Math.max(0, c - m); y <= Math.min(h - 1, d + m); y += 2) for (let x = Math.max(0, a - m); x <= Math.min(w - 1, b + m); x += 2) {
        const v = g[y * w + x]; if (x >= a && x <= b && y >= c && y <= d) { inside += v; ni++ } else ring.push(v);
      }
      ring.sort((p, q) => p - q);
      if (!ni || ring.length < 8 || ring[ring.length * .7 | 0] < inside / ni * 1.8 + 20) continue;
      out.push({x: sx / n, y: sy / n, n, size: Math.sqrt(n)});
    }
    return out;
  }
  const byAngle = pts => { const cx = pts.reduce((t, p) => t + p.x, 0) / pts.length, cy = pts.reduce((t, p) => t + p.y, 0) / pts.length;
    return [...pts].sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx)) };
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  function quadScore(q) {                                          // 0 = not a sheet; bigger = better
    const d = [dist(q[0], q[1]), dist(q[1], q[2]), dist(q[2], q[3]), dist(q[3], q[0])];
    const sizes = q.map(p => p.size), sRatio = Math.max(...sizes) / Math.min(...sizes);
    const o1 = Math.max(d[0], d[2]) / Math.min(d[0], d[2]), o2 = Math.max(d[1], d[3]) / Math.min(d[1], d[3]);
    const ar = Math.min(d[0] + d[2], d[1] + d[3]) / Math.max(d[0] + d[2], d[1] + d[3]);
    if (sRatio > 1.6 || o1 > 1.6 || o2 > 1.6 || ar < .45 || ar > .95) return 0;
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]; if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return 0 }  // convex, clockwise
    let area = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; area += a.x * b.y - b.x * a.y }
    return Math.abs(area) / 2 / (1 + (sRatio - 1) + (o1 - 1) + (o2 - 1));
  }
  // Returns the 4 squares in clockwise order (starting anywhere), or null.
  function findMarks(g, w, h, qr) {
    let c = blobs(darkMask(g, w, h), g, w, h);
    if (qr) {                                                       // the QR code's own finder squares look like marks: ignore them
      const xs = [qr.topLeftCorner, qr.topRightCorner, qr.bottomRightCorner, qr.bottomLeftCorner], pad = 25;
      const x0 = Math.min(...xs.map(p => p.x)) - pad, x1 = Math.max(...xs.map(p => p.x)) + pad, y0 = Math.min(...xs.map(p => p.y)) - pad, y1 = Math.max(...xs.map(p => p.y)) + pad;
      c = c.filter(p => !(p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1));
    }
    if (c.length < 4) return null;
    c = c.sort((p, q) => q.n - p.n).slice(0, 14);
    let best = null, top = 0;
    for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) for (let d = b + 1; d < c.length; d++) for (let e = d + 1; e < c.length; e++) {
      const q = byAngle([c[a], c[b], c[d], c[e]]), s = quadScore(q); if (s > top) { top = s; best = q }
    }
    return best;
  }
  // Decide which square is which, using the QR code position when it was read.
  function findSheet(g, w, h, qr) {
    const q = findMarks(g, w, h, qr); if (!q) return null;
    let shift = 0;
    if (qr) {
      const c = [qr.topLeftCorner, qr.topRightCorner, qr.bottomRightCorner, qr.bottomLeftCorner].reduce((t, p) => [t[0] + p.x / 4, t[1] + p.y / 4], [0, 0]);
      let best = 1e18;
      for (let s = 0; s < 4; s++) {
        const H = homography(MARKS, MARKS.map((_, i) => { const p = q[(i + s) % 4]; return [p.x, p.y] })), [u, v] = project(H, ...QR_CENTER), e = Math.hypot(u - c[0], v - c[1]);
        if (e < best) { best = e; shift = s }
      }
    } else {                                                        // upright photo: top-left square is the one nearest the corner
      let lo = 1e18; q.forEach((p, i) => { if (p.x + p.y < lo) { lo = p.x + p.y; shift = i } });
    }
    const pts = MARKS.map((_, i) => q[(i + shift) % 4]), H = homography(MARKS, pts.map(p => [p.x, p.y]));
    return {pts, H};
  }

  /* ---------- reading the bubbles ---------- */
  const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0 };
  function paperLevel(at, X, Y) {
    const v = []; for (let x = -34; x <= 34; x += 4) for (let y = -34; y <= 34; y += 4) v.push(at(X + x, Y + y));
    return Math.max(60, v.sort((a, b) => a - b)[v.length * .85 | 0]);
  }
  // How well the printed ring lines up at (X,Y): dark on the ring, bright just outside it.
  function ringScore(at, paper, X, Y) {
    let ring = 0, n = 0, out = 0, m = 0;
    for (let a = 0; a < 20; a++) {
      const c = Math.cos(a * Math.PI / 10), s = Math.sin(a * Math.PI / 10);
      for (const r of [R - 1.5, R, R + 1.5]) { ring += 1 - at(X + c * r, Y + s * r) / paper; n++ }
      for (const r of [R + 6, R + 7.5]) { out += 1 - at(X + c * r, Y + s * r) / paper; m++ }
    }
    return ring / n - .7 * out / m;
  }
  function locate(at, paper, X, Y) {                                // coarse-to-fine search for the ring
    let best = {dx: 0, dy: 0, score: -9};
    const tryAt = (dx, dy) => { const s = ringScore(at, paper, X + dx, Y + dy) - .004 * Math.hypot(dx, dy); if (s > best.score) best = {dx, dy, score: s} };
    for (let dx = -9; dx <= 9; dx += 3) for (let dy = -9; dy <= 9; dy += 3) tryAt(dx, dy);
    const c = best; for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) tryAt(c.dx + dx, c.dy + dy);
    return best;
  }
  function fillOf(at, paper, X, Y) {
    let n = 0, dark = 0, faint = 0;
    for (let x = -11; x <= 11; x += 1.5) for (let y = -11; y <= 11; y += 1.5) if (x * x + y * y <= 121) {
      n++; const v = at(X + x, Y + y); if (v < paper * .72) dark++; else if (v < paper * .88) faint++;
    }
    return Math.min(1, dark / n + .35 * faint / n);
  }
  let T_MARK = .40, T_UNSURE = .16;
  const LEVELS = {strict:[.50, .22], normal:[.40, .16], sensitive:[.30, .12]};
  function setSensitivity(level) { [T_MARK, T_UNSURE] = LEVELS[level] || LEVELS.normal }

  // rows = questions on this page (type 'text' rows are skipped). Returns per-question results + alignment quality.
  function analyzePage(at, part) {
    const cells = part.map((q, i) => q.type === 'text' ? null : q.choices.map((_, j) => {
      const [X, Y] = pos(q, i, j), paper = paperLevel(at, X, Y), l = locate(at, paper, X, Y);
      return {X, Y, paper, ...l};
    }));
    const need = Math.max(.08, .22 * Math.min(1, (at.scale || 1) / .75)), good = c => c.score > need, all = cells.flat().filter(Boolean), okAll = all.filter(good);
    const pageOff = [median(okAll.map(c => c.dx)), median(okAll.map(c => c.dy))];
    const rows = cells.map((row, i) => {
      if (!row) return null;
      const ok = row.filter(good), off = ok.length ? [median(ok.map(c => c.dx)), median(ok.map(c => c.dy))] : pageOff;
      const fills = row.map(c => { const o = good(c) ? [c.dx, c.dy] : off; return fillOf(at, c.paper, c.X + o[0], c.Y + o[1]) });
      return classify(part[i], fills);
    });
    return {rows, quality: all.length ? okAll.length / all.length : 1, shift: Math.hypot(...pageOff), scale: at.scale || 1};
  }
  function classify(q, fills) {
    const marked = fills.map((v, j) => v > T_MARK ? j : -1).filter(j => j >= 0), unsure = fills.some(v => v > T_UNSURE && v <= T_MARK);
    const order = fills.map((v, j) => [v, j]).sort((a, b) => b[0] - a[0]), top = order[0][0], next = order[1]?.[0] ?? 0;
    let picks = marked, issue = '', conf = 'High';
    if (q.type !== 'multi') {
      if (marked.length === 1 && next < T_MARK * .6) { picks = marked; conf = top > .6 && next < .1 ? 'High' : 'Medium' }
      else if (marked.length > 1) { picks = marked; issue = 'More than one mark'; conf = 'Low' }
      else if (top > .25 && next < top * .5) { picks = [order[0][1]]; issue = 'Light mark'; conf = 'Low' }
      else if (unsure) { picks = []; issue = 'Unclear mark'; conf = 'Low' }
      else { picks = []; issue = 'Unanswered'; conf = 'Low' }
    } else {
      if (unsure) { issue = 'Unclear mark'; conf = 'Low' }
      else if (!marked.length) { issue = 'Unanswered'; conf = 'Low' }
      else {
        const mv = marked.map(j => fills[j]);
        if (Math.max(...mv) - Math.min(...mv) > .2) { issue = 'Mixed marks'; conf = 'Low' }      // a dark mark next to a faint one: could be a smudge
        else conf = fills.every(v => v > .6 || v < .08) ? 'High' : 'Medium';
      }
    }
    return {fills, picks, issue, conf};
  }

  const api = {darkMask, blobs, MARKS, QR_CENTER, pos, solve, homography, project, sampler, findMarks, findSheet, analyzePage, classify, setSensitivity};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ScanLib = api;
})(typeof window !== 'undefined' ? window : globalThis);
