/* ER Quest — chen.js : ตัววาดแผนภาพแบบ Chen (สไตล์ห้องเรียน) เป็น SVG string
 *  ▭ Entity (สองชั้น = Weak)   ◯ Attribute (ขีดเส้นใต้ = key, ขีดประ = partial key,
 *  วงรีซ้อน = หลายค่า, วงรีเส้นประ = คำนวณได้, วงรีต่อวงรี = ประกอบ)
 *  ◇ Relationship (สองชั้น = identifying, ▭ครอบ = associative)  เส้นคู่ = ต้องมีส่วนร่วมเสมอ
 *  ทุกชิ้นมี data-kind / data-key เพื่อให้ UI จับคลิกได้
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'));
  else root.ERChen = factory(root.ERM);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const many = (c) => c === 'N' || c === 'M';
  const f = (n) => Math.round(n * 10) / 10;
  const EPS = 1e-6;

  const entBox = (e) => ({ w: Math.max(124, (e.name || '').length * 10 + 38, (e.th || '').length * 7.5 + 38), h: e.th ? 56 : 46 });
  const diaBox = (r) => ({ hw: Math.max(58, (r.name || '?').length * 7.6 + 30), hh: 32 });
  const ovalRx = (s) => Math.max(36, String(s).length * 6.2 + 20);
  const ovalRy = 17;

  function clipRect(c, tx, ty) {
    const dx = tx - c.cx, dy = ty - c.cy;
    if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return { x: c.cx, y: c.cy };
    const t = Math.min((c.w / 2) / Math.max(Math.abs(dx), EPS), (c.h / 2) / Math.max(Math.abs(dy), EPS));
    return { x: c.cx + dx * t, y: c.cy + dy * t };
  }
  function clipDia(c, tx, ty) {
    const dx = tx - c.cx, dy = ty - c.cy;
    const t = 1 / (Math.abs(dx) / c.hw + Math.abs(dy) / c.hh + EPS);
    return { x: c.cx + dx * t, y: c.cy + dy * t };
  }
  const angDiff = (a, b) => {
    let d = Math.abs(a - b) % (Math.PI * 2);
    return d > Math.PI ? Math.PI * 2 - d : d;
  };
  function fan(n, blocked, width) {
    width = width || 0.75;
    const N = 48, cand = [], all = [];
    for (let i = 0; i < N; i++) {
      const ang = -Math.PI + ((i + 0.5) * Math.PI * 2) / N;
      all.push(ang);
      if (!blocked.some((bl) => angDiff(ang, bl) < width)) cand.push(ang);
    }
    const pool = cand.length >= n ? cand : all;
    const out = [];
    for (let i = 0; i < n; i++) out.push(pool[Math.floor(((i + 0.5) * pool.length) / n)]);
    return out;
  }

  function render(b, o) {
    o = o || {};
    const marks = o.marks || {}, picked = o.picked || new Set();
    const cls = (key) => (marks[key] ? ' mk-' + marks[key] : '') + (picked.has(key) ? ' picked' : '') + (o.sel === key ? ' sel' : '');
    if (!b.entities.length)
      return '<svg xmlns="http://www.w3.org/2000/svg" class="chen" viewBox="0 0 520 120" width="520" height="120"><text x="20" y="64" class="hint">ยังไม่มี Entity — เริ่มจากเพิ่ม Entity ด้านล่าง</text></svg>';

    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    const grow = (x, y, rx, ry) => {
      minX = Math.min(minX, x - rx); maxX = Math.max(maxX, x + rx);
      minY = Math.min(minY, y - ry); maxY = Math.max(maxY, y + ry);
    };
    const L1 = [], L2 = [], L3 = []; // เส้นล่างสุด, รูปทรง, ป้าย

    const GE = {};
    b.entities.forEach((e) => {
      const bx = entBox(e);
      GE[e.id] = { cx: e.x, cy: e.y, w: bx.w, h: bx.h };
      grow(e.x, e.y, bx.w / 2 + 4, bx.h / 2 + 4);
    });

    /* ---- ตำแหน่งข้าวหลามตัด ---- */
    const GR = {}, pairN = {};
    b.rels.forEach((r) => {
      const A = GE[r.a], B = GE[r.b];
      if (!A || !B) return;
      const bx = diaBox(r);
      const key = [r.a, r.b].sort().join('|');
      const idx = (pairN[key] = (pairN[key] || 0) + 1) - 1;
      let cx, cy;
      if (r.a === r.b) { cx = A.cx + (r.dx || 0); cy = A.cy + A.h / 2 + 125 + (r.dy || 0) + idx * 90; }
      else { cx = (A.cx + B.cx) / 2 + (r.dx || 0); cy = (A.cy + B.cy) / 2 + (r.dy || 0) + idx * 90; }
      GR[r.id] = { cx: cx, cy: cy, hw: bx.hw, hh: bx.hh };
      grow(cx, cy, bx.hw + (r.identifying ? 6 : 0) + (r.assoc ? 10 : 0), bx.hh + (r.assoc ? 8 : 0));
    });

    /* ---- เส้นเชื่อม + ป้าย cardinality/role ---- */
    b.rels.forEach((r) => {
      const D = GR[r.id], A = GE[r.a], B = GE[r.b];
      if (!D) return;
      const isMN = many(r.ea) && many(r.eb);
      const ends = [
        { E: A, card: isMN ? 'M' : many(r.ea) ? 'N' : '1', total: r.ta, role: r.ra },
        { E: B, card: many(r.eb) ? 'N' : '1', total: r.tb, role: r.rb },
      ];
      ends.forEach((en, i) => {
        let p0, p1;
        if (r.a === r.b) {
          p0 = { x: A.cx + (i ? 38 : -38), y: A.cy + A.h / 2 };
          p1 = { x: D.cx + (i ? D.hw : -D.hw), y: D.cy };
        } else {
          p0 = clipRect(en.E, D.cx, D.cy);
          p1 = clipDia(D, en.E.cx, en.E.cy);
        }
        const dx = p1.x - p0.x, dy = p1.y - p0.y, len = Math.hypot(dx, dy) || 1;
        const d = { x: dx / len, y: dy / len }, pp = { x: -d.y, y: d.x };
        const k = 'r:' + r.id;
        const line = (c) => `<line class="${c}" x1="${f(p0.x)}" y1="${f(p0.y)}" x2="${f(p1.x)}" y2="${f(p1.y)}"/>`;
        L1.push(`<g class="lk${cls(k)}" data-kind="${en.total ? 'total' : 'line'}" data-key="${k}">${en.total ? line('thick') + line('thin') : line('one')}${line('hit')}</g>`);
        const lx = p0.x + d.x * 20 - pp.x * 14, ly = p0.y + d.y * 20 - pp.y * 14 + 5;
        L3.push(`<text class="cardlab${cls(k)}" data-kind="card" data-key="${k}" x="${f(lx)}" y="${f(ly)}" text-anchor="middle">${en.card}</text>`);
        grow(lx, ly, 10, 10);
        if (en.role) {
          const rx = p0.x + d.x * 56 + pp.x * 15, ry = p0.y + d.y * 56 + pp.y * 15 + 4;
          L3.push(`<text class="role${cls(k)}" data-kind="role" data-key="${k}" x="${f(rx)}" y="${f(ry)}" text-anchor="middle">${esc(en.role)}</text>`);
          grow(rx, ry, en.role.length * 3.4 + 6, 10);
        }
      });
    });

    /* ---- Entity + attribute ---- */
    b.entities.forEach((e) => {
      const c = GE[e.id];
      const blocked = [];
      b.rels.forEach((r) => {
        const D = GR[r.id];
        if (!D) return;
        if (r.a === e.id && r.b === e.id) blocked.push(Math.PI / 2 - 0.55, Math.PI / 2, Math.PI / 2 + 0.55);
        else if (r.a === e.id || r.b === e.id) blocked.push(Math.atan2(D.cy - c.cy, D.cx - c.cx));
      });
      const angs = fan(e.attrs.length, blocked);
      e.attrs.forEach((a, i) => {
        const ang = angs[i], ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = ovalRx(a.name), ry = ovalRy;
        const t = Math.min((c.w / 2) / Math.max(Math.abs(ca), EPS), (c.h / 2) / Math.max(Math.abs(sa), EPS));
        const dist = t + 24 + Math.abs(ca) * rx * 0.9 + Math.abs(sa) * ry + (e.attrs.length >= 4 && i % 2 ? 46 : 0);
        const ax = c.cx + ca * dist, ay = c.cy + sa * dist;
        const key = 'a:' + e.id + ':' + i;
        L1.push(`<line class="al" x1="${f(c.cx)}" y1="${f(c.cy)}" x2="${f(ax)}" y2="${f(ay)}"/>`);
        L2.push(attrSvg(a, ax, ay, rx, ry, key, cls(key), e.weak));
        grow(ax, ay, rx + 5, ry + 5);
        if (a.kind === 'composite' && (a.parts || []).length) {
          const m = a.parts.length;
          a.parts.forEach((p, j) => {
            const ang2 = ang + (j - (m - 1) / 2) * 0.62;
            const c2 = Math.cos(ang2), s2 = Math.sin(ang2), rx2 = ovalRx(p) * 0.92;
            const dd = Math.abs(c2) * (rx + rx2) * 0.9 + Math.abs(s2) * (ry + ryP()) + 34;
            const px = ax + c2 * dd, py = ay + s2 * dd;
            L1.push(`<line class="al" x1="${f(ax)}" y1="${f(ay)}" x2="${f(px)}" y2="${f(py)}"/>`);
            L2.push(`<g class="at part${cls(key)}" data-kind="part" data-key="${key}"><ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(rx2)}" ry="${ryP()}"/><text x="${f(px)}" y="${f(py + 4)}" text-anchor="middle">${esc(p)}</text></g>`);
            grow(px, py, rx2 + 3, ryP() + 3);
          });
        }
      });
      const k = 'e:' + e.id;
      const bx = c.cx - c.w / 2, by = c.cy - c.h / 2;
      let sh = `<rect x="${f(bx)}" y="${f(by)}" width="${f(c.w)}" height="${f(c.h)}"/>`;
      if (e.weak) sh += `<rect class="inner" x="${f(bx + 5)}" y="${f(by + 5)}" width="${f(c.w - 10)}" height="${f(c.h - 10)}"/>`;
      sh += `<text class="nm" x="${f(c.cx)}" y="${f(c.cy + (e.th ? -2 : 5))}" text-anchor="middle">${esc(e.name || '(ไม่มีชื่อ)')}</text>`;
      if (e.th) sh += `<text class="th" x="${f(c.cx)}" y="${f(c.cy + 15)}" text-anchor="middle">${esc(e.th)}</text>`;
      L2.push(`<g class="ent${e.weak ? ' weak' : ''}${cls(k)}" data-kind="${e.weak ? 'weak' : 'entity'}" data-key="${k}" data-id="${e.id}">${sh}</g>`);
    });

    /* ---- ข้าวหลามตัด + attribute ของความสัมพันธ์ ---- */
    b.rels.forEach((r) => {
      const D = GR[r.id];
      if (!D) return;
      const k = 'r:' + r.id, { cx, cy, hw, hh } = D;
      const poly = (sx, sy) => `<polygon points="${f(cx)},${f(cy - hh * sy)} ${f(cx + hw * sx)},${f(cy)} ${f(cx)},${f(cy + hh * sy)} ${f(cx - hw * sx)},${f(cy)}"/>`;
      let sh = '';
      if (r.assoc) sh += `<rect class="assoc" x="${f(cx - hw - 12)}" y="${f(cy - hh - 9)}" width="${f(hw * 2 + 24)}" height="${f(hh * 2 + 18)}"/>`;
      sh += poly(1, 1);
      if (r.identifying) sh += `<g class="inner">${poly(0.84, 0.78)}</g>`;
      sh += `<text x="${f(cx)}" y="${f(cy + 5)}" text-anchor="middle" class="${r.name ? '' : 'empty'}">${esc(r.name || '?')}</text>`;
      L2.push(`<g class="rel${r.identifying ? ' ident' : ''}${cls(k)}" data-kind="${r.identifying ? 'identifying' : 'rel'}" data-key="${k}" data-id="${r.id}">${sh}</g>`);
      const A = GE[r.a], B = GE[r.b];
      const blocked = r.a === r.b ? [0, Math.PI, -Math.PI / 2] : [Math.atan2(A.cy - cy, A.cx - cx), Math.atan2(B.cy - cy, B.cx - cx)];
      const attrs = r.attrs || [];
      const angs = fan(attrs.length, blocked, 0.6);
      attrs.forEach((a, i) => {
        const ang = angs[i], ca = Math.cos(ang), sa = Math.sin(ang);
        const rx = ovalRx(a.name), ry = ovalRy;
        const t = 1 / (Math.abs(ca) / hw + Math.abs(sa) / hh + EPS);
        const dist = t + 24 + Math.abs(ca) * rx * 0.9 + Math.abs(sa) * ry + (attrs.length >= 3 && i % 2 ? 40 : 0);
        const ax = cx + ca * dist, ay = cy + sa * dist;
        const key = 'ra:' + r.id + ':' + i;
        L1.push(`<line class="al" x1="${f(cx)}" y1="${f(cy)}" x2="${f(ax)}" y2="${f(ay)}"/>`);
        L2.push(attrSvg({ name: a.name, kind: 'relattr' }, ax, ay, rx, ry, key, cls(key), false));
        grow(ax, ay, rx + 5, ry + 5);
      });
    });

    const pad = 36;
    let vb, W, H;
    if (o.fixed) {
      const ox = Math.min(0, Math.floor(minX - 24)), oy = Math.min(0, Math.floor(minY - 24));
      W = Math.max(Math.ceil(maxX + 50) - ox, 720); H = Math.max(Math.ceil(maxY + 50) - oy, 380);
      vb = `${ox} ${oy} ${W} ${H}`;
    } else {
      W = Math.ceil(maxX - minX + pad * 2); H = Math.ceil(maxY - minY + pad * 2);
      vb = `${f(minX - pad)} ${f(minY - pad)} ${W} ${H}`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" class="chen" viewBox="${vb}" width="${W}" height="${H}" font-family="system-ui, 'Noto Sans Thai', sans-serif">${L1.join('')}${L2.join('')}${L3.join('')}</svg>`;
  }
  const ryP = () => 15;

  function attrSvg(a, x, y, rx, ry, key, extra, ownerWeak) {
    const kind = a.kind === 'relattr' ? 'relattr' : a.pk ? 'key' : a.partial ? 'partial' : a.kind === 'composite' ? 'composite' : a.kind === 'multi' ? 'multi' : a.kind === 'derived' ? 'derived' : 'attr';
    let sh = `<ellipse class="main" cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${ry}"/>`;
    if (a.kind === 'multi') sh += `<ellipse class="outer" cx="${f(x)}" cy="${f(y)}" rx="${f(rx + 5)}" ry="${ry + 5}"/>`;
    sh += `<text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle">${esc(a.name)}</text>`;
    if (a.pk || a.partial) {
      const w = String(a.name).length * 6.2 / 2 + 1;
      sh += `<line class="ul${a.partial && !a.pk ? ' dash' : ''}" x1="${f(x - w)}" y1="${f(y + 8)}" x2="${f(x + w)}" y2="${f(y + 8)}"/>`;
    }
    return `<g class="at k-${kind}${extra}" data-kind="${kind}" data-key="${key}">${sh}</g>`;
  }

  return { render, entBox, diaBox };
});
