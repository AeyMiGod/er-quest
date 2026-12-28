/* ER Quest — chen.js
 * แปลงกระดานเป็น "แบบห้องเรียน" (Chen): สี่เหลี่ยม=Entity วงรี=Attribute ข้าวหลามตัด=Relationship
 * คืนค่าเป็น string ของ <svg> ใช้ได้ทั้งเบราว์เซอร์และ node
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./model.js'));
  else root.ERChen = factory(root.ERM);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const SC = 1.7;

  function render(b) {
    if (!b.entities.length) return '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="80"><text x="10" y="40" fill="#9aa4b2" font-size="14">ยังไม่มี Entity</text></svg>';
    const C = {};
    b.entities.forEach((e) => (C[e.id] = { x: (e.x + 100) * SC, y: (e.y + 60) * SC }));
    const parts = [];
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    const grow = (x, y, rx, ry) => {
      minX = Math.min(minX, x - rx); maxX = Math.max(maxX, x + rx);
      minY = Math.min(minY, y - ry); maxY = Math.max(maxY, y + ry);
    };

    // เส้น relationship + ข้าวหลามตัด (วาดก่อน เพื่อให้ entity ทับปลายเส้น)
    const diamonds = [];
    for (const r of b.rels) {
      const A = C[r.a], B = C[r.b];
      if (!A || !B) continue;
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
      const name = r.name || '?';
      const hw = Math.max(44, name.length * 6.5 + 18), hh = 26;
      parts.push(`<line x1="${A.x}" y1="${A.y}" x2="${mx}" y2="${my}" stroke="#c9d1d9" stroke-width="1.5"/>`);
      parts.push(`<line x1="${B.x}" y1="${B.y}" x2="${mx}" y2="${my}" stroke="#c9d1d9" stroke-width="1.5"/>`);
      const lab = (P, txt) => {
        const dx = mx - P.x, dy = my - P.y, L = Math.hypot(dx, dy) || 1;
        const ux = dx / L, uy = dy / L;
        const d = Math.min(92, L * 0.45);
        const lx = P.x + ux * d - uy * 12, ly = P.y + uy * d + ux * 12 + 5;
        return `<text x="${lx}" y="${ly}" fill="#ffd479" font-size="15" font-weight="700" text-anchor="middle">${txt}</text>`;
      };
      parts.push(lab(A, r.ea));
      parts.push(lab(B, r.eb));
      diamonds.push({ mx, my, hw, hh, name });
      grow(mx, my, hw, hh);
    }
    diamonds.forEach((d) => {
      parts.push(`<polygon points="${d.mx},${d.my - d.hh} ${d.mx + d.hw},${d.my} ${d.mx},${d.my + d.hh} ${d.mx - d.hw},${d.my}" fill="#2a2f3a" stroke="#e0a458" stroke-width="1.6"/>`);
      parts.push(`<text x="${d.mx}" y="${d.my + 5}" fill="#f2e2c4" font-size="13" text-anchor="middle">${esc(d.name)}</text>`);
    });

    // entities + attributes
    for (const e of b.entities) {
      const c = C[e.id];
      const attrs = e.attrs.slice();
      // มุมที่ถูกเส้น relationship ใช้
      const blocked = [];
      for (const r of b.rels) {
        const o = r.a === e.id ? C[r.b] : r.b === e.id ? C[r.a] : null;
        if (o) blocked.push(Math.atan2(o.y - c.y, o.x - c.x));
      }
      const cand = [];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2 - Math.PI;
        const near = blocked.some((bl) => {
          let d = Math.abs(ang - bl) % (Math.PI * 2);
          if (d > Math.PI) d = Math.PI * 2 - d;
          return d < 0.62;
        });
        if (!near) cand.push(ang);
      }
      const pool = cand.length >= attrs.length ? cand : Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
      const R = 104 + (attrs.length > 7 ? 26 : 0);
      attrs.forEach((a, i) => {
        const ang = pool[Math.floor((i * pool.length) / Math.max(attrs.length, 1))];
        const ax = c.x + Math.cos(ang) * R, ay = c.y + Math.sin(ang) * R * 0.78;
        const rx = Math.max(38, a.name.length * 5.4 + 14), ry = 15;
        parts.unshift(`<line x1="${c.x}" y1="${c.y}" x2="${ax}" y2="${ay}" stroke="#7d8590" stroke-width="1.2"/>`);
        parts.push(`<ellipse cx="${ax}" cy="${ay}" rx="${rx}" ry="${ry}" fill="#1c2128" stroke="#7d8590"/>`);
        parts.push(`<text x="${ax}" y="${ay + 4}" fill="#e6edf3" font-size="12" text-anchor="middle"${a.pk ? ' text-decoration="underline" font-weight="700"' : ''}>${esc(a.name)}</text>`);
        grow(ax, ay, rx, ry);
      });
      const w = Math.max(104, e.name.length * 8 + 28);
      parts.push(`<rect x="${c.x - w / 2}" y="${c.y - 23}" width="${w}" height="46" rx="3" fill="#12303a" stroke="#4fd1c5" stroke-width="2"/>`);
      parts.push(`<text x="${c.x}" y="${c.y + (e.th ? 0 : 5)}" fill="#e6fffb" font-size="14" font-weight="700" text-anchor="middle">${esc(e.name)}</text>`);
      if (e.th) parts.push(`<text x="${c.x}" y="${c.y + 15}" fill="#9fd9d2" font-size="11" text-anchor="middle">${esc(e.th)}</text>`);
      grow(c.x, c.y, w / 2, 23);
    }
    const pad = 30;
    const vw = maxX - minX + pad * 2, vh = maxY - minY + pad * 2;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX - pad} ${minY - pad} ${vw} ${vh}" width="${Math.round(vw)}" height="${Math.round(vh)}" font-family="system-ui, 'Noto Sans Thai', sans-serif">${parts.join('')}</svg>`;
  }
  return { render };
});
