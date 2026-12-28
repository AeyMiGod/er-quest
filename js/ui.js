/* ER Quest — ui.js : หน้าเว็บ เกม และกระดานวาด (ไม่มี dependency ภายนอก) */
(function () {
  'use strict';
  const M = window.ERM, CH = window.ERChen, LV = window.ERLevels;
  const LEVELS = LV.LEVELS;
  const $ = (s, el) => (el || document).querySelector(s);

  /* ---------- helpers ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach((x) => x != null && el.append(x.nodeType ? x : document.createTextNode(x)));
      else el.append(c.nodeType ? c : document.createTextNode(c));
    }
    return el;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- store ---------- */
  const KEY = 'erquest.v1';
  let store = { done: {}, boards: {} };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  /* =====================================================================
   * BoardView — กระดานตาราง + เส้น (crow's foot)
   * ===================================================================== */
  function BoardView(opts) {
    const view = {
      board: opts.board, editable: !!opts.editable, marks: opts.marks || {},
      selEnt: null, selRel: null, onChange: opts.onChange || function () {},
      onSelect: opts.onSelect || function () {}, onPick: opts.onPick || null, onHeader: opts.onHeader || null,
      selectable: !!opts.selectable, picked: new Set(),
    };
    const canvas = h('div', { class: 'canvas' });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'lines');
    const layer = h('div', { class: 'cards' });
    canvas.append(svg, layer);
    const el = h('div', { class: 'board-wrap' }, canvas);
    view.el = el;

    function cardMarkClass(key) {
      const m = view.marks[key];
      return (m ? ' mk-' + m : '') + (view.picked.has(key) ? ' picked' : '');
    }

    function render() {
      const b = view.board;
      layer.innerHTML = '';
      b.entities.forEach((e) => {
        const key = 'e:' + e.id;
        const card = h('div', { class: 'card' + (view.selEnt === e.id ? ' sel' : '') + cardMarkClass(key), dataset: { id: e.id } });
        card.style.left = e.x + 'px';
        card.style.top = e.y + 'px';
        const head = h('div', { class: 'card-h', dataset: { kind: 'entity', key: key } },
          h('span', { class: 'nm' }, e.name || '(ไม่มีชื่อ)'),
          e.th ? h('span', { class: 'th' }, e.th) : null,
          view.editable ? h('button', { class: 'x', title: 'ลบ Entity', onclick: (ev) => { ev.stopPropagation(); M.removeEntity(b, e.id); if (view.selEnt === e.id) view.selEnt = null; view.onChange(); render(); view.onSelect(); } }, '×') : null);
        card.append(head);
        e.attrs.forEach((a, i) => {
          const akey = 'a:' + e.id + ':' + i;
          const row = h('div', { class: 'row' + cardMarkClass(akey), dataset: { kind: 'attr', key: akey } },
            h('span', { class: 'ic pk' + (a.pk ? ' on' : ''), dataset: { kind: 'pk' }, title: view.editable ? 'คลิกเพื่อตั้ง/ยกเลิก Primary Key' : 'Primary Key', onclick: (ev) => { if (!view.editable) return; ev.stopPropagation(); a.pk = !a.pk; view.onChange(); render(); } }, a.pk ? '🔑' : '○'),
            h('span', { class: 'an' + (a.pk ? ' isPk' : '') }, a.name),
            view.editable ? h('button', { class: 'x sm', onclick: (ev) => { ev.stopPropagation(); e.attrs.splice(i, 1); view.onChange(); render(); } }, '×') : null);
          card.append(row);
        });
        M.derivedFks(b, e).forEach((f) => {
          const isPk = !!e.fkPk[f.relId];
          const row = h('div', { class: 'row fk', dataset: { kind: 'fk' } },
            h('span', { class: 'ic' }, isPk ? '🔑' : '🔗'),
            h('span', { class: 'an' }, f.col + ' ', h('em', null, '→ ' + f.refName)),
            view.editable ? h('button', { class: 'pkbtn' + (isPk ? ' on' : ''), title: 'ใช้ FK นี้เป็นส่วนหนึ่งของ PK ร่วม (Composite key)', onclick: (ev) => { ev.stopPropagation(); e.fkPk[f.relId] = !e.fkPk[f.relId]; view.onChange(); render(); } }, 'PK ร่วม') : null);
          card.append(row);
        });
        if (!M.hasPk(b, e) && view.editable) card.classList.add('nopk');
        layer.append(card);
      });
      requestAnimationFrame(layout);
    }

    function layout() {
      const b = view.board;
      let mw = 600, mh = 360;
      const rects = {};
      layer.querySelectorAll('.card').forEach((c) => {
        const r = { x: c.offsetLeft, y: c.offsetTop, w: c.offsetWidth, h: c.offsetHeight };
        rects[c.dataset.id] = r;
        mw = Math.max(mw, r.x + r.w + 40);
        mh = Math.max(mh, r.y + r.h + 40);
      });
      canvas.style.width = mw + 'px';
      canvas.style.height = mh + 'px';
      svg.setAttribute('width', mw);
      svg.setAttribute('height', mh);
      drawLines(rects);
    }

    function glyph(p, d, kind, relId) {
      const px = -d.y, py = d.x; // perpendicular
      let s = '';
      if (kind === 'N') {
        const bx = p.x + d.x * 16, by = p.y + d.y * 16;
        s += `<line x1="${bx}" y1="${by}" x2="${p.x + px * 8}" y2="${p.y + py * 8}"/>`;
        s += `<line x1="${bx}" y1="${by}" x2="${p.x}" y2="${p.y}"/>`;
        s += `<line x1="${bx}" y1="${by}" x2="${p.x - px * 8}" y2="${p.y - py * 8}"/>`;
      } else {
        const bx = p.x + d.x * 12, by = p.y + d.y * 12;
        s += `<line x1="${bx + px * 8}" y1="${by + py * 8}" x2="${bx - px * 8}" y2="${by - py * 8}"/>`;
      }
      const hx = p.x + d.x * 10, hy = p.y + d.y * 10;
      s += `<circle class="hit" data-kind="${kind === 'N' ? 'many' : 'one'}" data-rel="${relId}" cx="${hx}" cy="${hy}" r="14"/>`;
      const lx = p.x + d.x * 32 + px * 13, ly = p.y + d.y * 32 + py * 13 + 5;
      s += `<text class="card-lab" x="${lx}" y="${ly}" text-anchor="middle">${kind}</text>`;
      return s;
    }

    function drawLines(rects) {
      const b = view.board;
      let out = '';
      for (const r of b.rels) {
        const A = rects[r.a], B = rects[r.b];
        if (!A || !B) continue;
        const acx = A.x + A.w / 2, acy = A.y + A.h / 2, bcx = B.x + B.w / 2, bcy = B.y + B.h / 2;
        const dx = bcx - acx, dy = bcy - acy;
        const horiz = Math.abs(dx) / (A.w / 2 + B.w / 2) > Math.abs(dy) / (A.h / 2 + B.h / 2);
        let pa, pb;
        if (horiz) {
          pa = { x: dx > 0 ? A.x + A.w : A.x, y: Math.min(Math.max(acy, A.y + 16), A.y + A.h - 16) };
          pb = { x: dx > 0 ? B.x : B.x + B.w, y: Math.min(Math.max(bcy, B.y + 16), B.y + B.h - 16) };
        } else {
          pa = { x: Math.min(Math.max(acx, A.x + 20), A.x + A.w - 20), y: dy > 0 ? A.y + A.h : A.y };
          pb = { x: Math.min(Math.max(bcx, B.x + 20), B.x + B.w - 20), y: dy > 0 ? B.y : B.y + B.h };
        }
        const len = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
        const u = { x: (pb.x - pa.x) / len, y: (pb.y - pa.y) / len };
        const mk = view.marks['r:' + r.id] ? ' mk-' + view.marks['r:' + r.id] : '';
        const sel = view.selRel === r.id ? ' sel' : '';
        const pk = view.picked.has('r:' + r.id) ? ' picked' : '';
        const mn = M.kindOf(r) === 'M:N' ? ' mn' : '';
        out += `<g class="rel${mk}${sel}${pk}${mn}" data-rel="${r.id}">`;
        out += `<line class="ln" x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}"/>`;
        out += `<line class="wide" data-kind="line" data-rel="${r.id}" x1="${pa.x}" y1="${pa.y}" x2="${pb.x}" y2="${pb.y}"/>`;
        out += `<g class="gl">${glyph(pa, u, r.ea, r.id)}${glyph(pb, { x: -u.x, y: -u.y }, r.eb, r.id)}</g>`;
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
        const nm = r.name || (view.editable ? '(ตั้งชื่อ)' : '?');
        const w = nm.length * 7.2 + 16;
        out += `<g class="nm-g" data-kind="relname" data-rel="${r.id}"><rect x="${mx - w / 2}" y="${my - 11}" width="${w}" height="22" rx="11" class="nm-bg"/><text x="${mx}" y="${my + 4}" text-anchor="middle" class="nm-t${r.name ? '' : ' empty'}">${nm.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></g>`;
        out += '</g>';
      }
      svg.innerHTML = out;
    }

    /* คลิกเส้น/ป้าย */
    svg.addEventListener('click', (ev) => {
      const t = ev.target.closest('[data-kind]') || ev.target.closest('[data-rel]');
      if (!t) return;
      const kind = t.dataset.kind, rid = t.dataset.rel;
      if (view.onPick && (kind === 'many' || kind === 'one' || kind === 'relname')) view.onPick(kind);
      if (view.selectable) { togglePick('r:' + rid); return; }
      if (view.editable) { view.selEnt = null; view.selRel = rid; render(); view.onSelect('rel', rid); }
    });
    function togglePick(key) {
      if (view.picked.has(key)) view.picked.delete(key); else view.picked.add(key);
      render();
      view.onPickChange && view.onPickChange(view.picked);
    }
    /* คลิกการ์ด */
    layer.addEventListener('click', (ev) => {
      const card = ev.target.closest('.card');
      if (!card) return;
      const kEl = ev.target.closest('[data-kind]');
      const kind = kEl ? kEl.dataset.kind : null;
      if (view.onPick && kind) view.onPick(kind);
      if (view.selectable && kEl && kEl.dataset.key && kind !== 'pk') { togglePick(kEl.dataset.key); return; }
      if (view.selectable && kind === 'pk') { const row = ev.target.closest('.row'); togglePick(row.dataset.key); return; }
      if (view.editable && kind === 'entity') {
        const id = card.dataset.id;
        if (view.onHeader && view.onHeader(id) === false) return;
        view.selEnt = id; view.selRel = null; render(); view.onSelect('ent', id);
      }
    });
    /* ลากการ์ด */
    layer.addEventListener('pointerdown', (ev) => {
      if (!view.editable) return;
      const head = ev.target.closest('.card-h');
      if (!head || ev.target.closest('button')) return;
      const card = head.parentElement, e = M.byId(view.board, card.dataset.id);
      const sx = ev.clientX, sy = ev.clientY, ox = e.x, oy = e.y;
      let moved = false;
      const mv = (m) => {
        const dx = m.clientX - sx, dy = m.clientY - sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        e.x = Math.max(0, ox + dx); e.y = Math.max(0, oy + dy);
        card.style.left = e.x + 'px'; card.style.top = e.y + 'px';
        layout();
      };
      const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        if (moved) { view.onChange(); card.dataset.dragged = '1'; setTimeout(() => delete card.dataset.dragged, 0); }
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
    layer.addEventListener('click', (ev) => { const c = ev.target.closest('.card'); if (c && c.dataset.dragged) ev.stopImmediatePropagation(); }, true);

    view.render = render;
    view.setBoard = (b) => { view.board = b; view.selEnt = null; view.selRel = null; render(); };
    return view;
  }

  /* =====================================================================
   * Dialogs
   * ===================================================================== */
  function modal(content) {
    const back = h('div', { class: 'modal-back' });
    const box = h('div', { class: 'modal' }, content);
    back.append(box);
    back.addEventListener('click', (e) => { if (e.target === back) back.remove(); });
    document.body.append(back);
    return { close: () => back.remove() };
  }

  function linkDialog(A, B, relNames, existing, done) {
    let q1 = existing ? (existing.eb === 'N' ? 'N' : '1') : null; // B ต่อ A 1 รายการ
    let q2 = existing ? (existing.ea === 'N' ? 'N' : '1') : null; // A ต่อ B 1 รายการ
    const nameIn = h('input', { type: 'text', placeholder: 'ชื่อ Relationship (คำกริยา เช่น "เลี้ยง")', value: existing ? existing.name : '' });
    const result = h('div', { class: 'dlg-result' });
    const warn = h('div', { class: 'dlg-warn' });
    const mk = (get, set, label) => {
      const wrap = h('div', { class: 'seg' });
      [['1', '1 รายการ'], ['N', 'หลายรายการ']].forEach(([v, t]) => {
        const b = h('button', { class: get() === v ? 'on' : '', onclick: () => { set(v); wrap.querySelectorAll('button').forEach((x, i) => x.classList.toggle('on', ['1', 'N'][i] === v)); upd(); } }, t);
        wrap.append(b);
      });
      return wrap;
    };
    function upd() {
      if (q1 && q2) {
        const k = q2 === '1' && q1 === '1' ? '1:1' : q2 === '1' && q1 === 'N' ? `1:N (${A.name} 1 – ${B.name} หลาย)` : q2 === 'N' && q1 === '1' ? `N:1 (${A.name} หลาย – ${B.name} 1)` : 'M:N';
        result.textContent = 'สรุป: ' + k;
        warn.textContent = q1 === 'N' && q2 === 'N' ? '⚠ หลายต่อหลาย: เส้นตรง ๆ แบบนี้ยังไม่สมบูรณ์ ต้องมี Associative Entity คั่นกลาง (ระบบจะตรวจว่าผิดจนกว่าจะแก้)' : '';
      } else { result.textContent = 'ตอบให้ครบทั้งสองข้อ'; warn.textContent = ''; }
    }
    const names = h('div', { class: 'chips' }, (relNames || []).map((n) => h('button', { class: 'chip', onclick: () => (nameIn.value = n) }, n)));
    const dlg = modal(h('div', null,
      h('h3', null, A.name + ' ↔ ' + B.name),
      h('p', { class: 'q' }, h('b', null, '① '), A.name + ' 1 รายการ เกี่ยวข้องกับ ' + B.name + ' ได้กี่รายการ?'),
      mk(() => q1, (v) => (q1 = v)),
      h('p', { class: 'q' }, h('b', null, '② '), B.name + ' 1 รายการ เกี่ยวข้องกับ ' + A.name + ' ได้กี่รายการ?'),
      mk(() => q2, (v) => (q2 = v)),
      result, warn,
      h('p', { class: 'q' }, h('b', null, '③ '), 'ตั้งชื่อเป็นคำกริยา อ่านเป็นประโยคได้ เช่น "' + A.name + ' [ชื่อ] ' + B.name + '"'),
      nameIn, names,
      h('div', { class: 'dlg-btns' },
        h('button', { class: 'btn', onclick: () => dlg.close() }, 'ยกเลิก'),
        h('button', { class: 'btn primary', onclick: () => { if (!q1 || !q2) return upd(); dlg.close(); done({ ea: q2, eb: q1, name: nameIn.value.trim() }); } }, existing ? 'บันทึก' : 'สร้างเส้น'))));
    upd();
  }

  /* =====================================================================
   * หน้าด่านแต่ละแบบ
   * ===================================================================== */
  const main = () => $('#main');
  function starsOf(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
  function complete(level, stars) {
    const prev = store.done[level.id];
    if (!prev || (stars || 1) > prev.stars) store.done[level.id] = { stars: stars || 1 };
    save(); buildNav();
  }
  function nextBtn(level) {
    const i = LEVELS.indexOf(level), n = LEVELS[i + 1];
    return n ? h('a', { class: 'btn primary', href: '#/' + n.id }, 'ด่านต่อไป: ' + n.title + ' →') : h('span', { class: 'ok' }, '🎉 จบเกมแล้ว! ต่อไปคือเอาไปวาดมือบนกระดาษ');
  }
  function header(level) {
    return h('div', { class: 'lv-head' },
      h('div', { class: 'lv-title' }, h('span', { class: 'ico' }, level.icon), level.title, store.done[level.id] ? h('span', { class: 'st' }, starsOf(store.done[level.id].stars)) : null),
      h('div', { class: 'story', html: level.story }));
  }

  /* ---- learn ---- */
  function viewLearn(level) {
    const seen = new Set();
    const info = h('div', { class: 'info' }, 'แตะส่วนใดก็ได้ในแผนภาพ…');
    const prog = h('div', { class: 'prog' });
    const kinds = Object.keys(level.kinds);
    const fin = h('div', { class: 'fin' });
    function upd() {
      prog.innerHTML = '';
      kinds.forEach((k) => prog.append(h('span', { class: 'pill' + (seen.has(k) ? ' on' : '') }, level.kinds[k][1])));
      if (seen.size === kinds.length && !fin.childNodes.length) {
        complete(level, 3);
        fin.append(h('p', { class: 'ok' }, '✓ ครบแล้ว'), h('p', null, level.outro), nextBtn(level));
      }
    }
    const view = BoardView({
      board: level.board(), editable: false,
      onPick: (kind) => {
        const k = kind === 'line' ? null : kind;
        if (k && level.kinds[k]) { seen.add(k); info.textContent = level.kinds[k][0]; upd(); }
      },
    });
    main().append(header(level), view.el, info, prog, fin);
    view.render(); upd();
  }

  /* ---- sort ---- */
  function viewSort(level) {
    const ans = {};
    const list = h('div', { class: 'sort-list' });
    const res = h('div', { class: 'result' });
    let checked = false;
    function draw() {
      list.innerHTML = '';
      level.items.forEach((it, i) => {
        const row = h('div', { class: 'sort-row' + (checked ? (ans[i] === it[1] ? ' good' : ' bad') : '') },
          h('span', { class: 'lbl' }, it[0]),
          h('div', { class: 'seg' }, level.buckets.map(([v, t]) => h('button', { class: ans[i] === v ? 'on' : '', disabled: checked, onclick: () => { ans[i] = v; draw(); } }, t))),
          checked ? h('div', { class: 'why' }, (ans[i] === it[1] ? '✓ ' : '✗ ') + it[2]) : null);
        list.append(row);
      });
    }
    const btn = h('button', { class: 'btn primary', onclick: () => {
      if (Object.keys(ans).length < level.items.length) { res.textContent = 'ตอบให้ครบทุกข้อก่อน'; return; }
      checked = true; draw();
      const right = level.items.filter((it, i) => ans[i] === it[1]).length;
      res.innerHTML = '';
      res.append(h('p', null, `ถูก ${right}/${level.items.length}`));
      if (right >= level.items.length - 1) { complete(level, right === level.items.length ? 3 : 2); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), h('p', { class: 'tip' }, level.tip), nextBtn(level)); }
      else res.append(h('p', { class: 'tip' }, 'ลองอ่านเหตุผลแล้วทำใหม่ — ' + level.tip), h('button', { class: 'btn', onclick: () => { for (const k in ans) delete ans[k]; checked = false; res.innerHTML = ''; draw(); } }, 'ทำใหม่'));
    } }, 'ตรวจคำตอบ');
    main().append(header(level), list, btn, res);
    draw();
  }

  /* ---- mcq ---- */
  function viewMcq(level) {
    const ans = {};
    const box = h('div');
    const res = h('div', { class: 'result' });
    let checked = false;
    function draw() {
      box.innerHTML = '';
      level.qs.forEach((q, i) => {
        box.append(h('div', { class: 'mcq' + (checked ? (ans[i] === q.a ? ' good' : ' bad') : '') },
          h('p', { class: 'q' }, (i + 1) + '. ' + q.q),
          h('div', { class: 'opts' }, q.c.map((c, j) => h('button', { class: 'opt' + (ans[i] === j ? ' on' : ''), disabled: checked, onclick: () => { ans[i] = j; draw(); } }, c))),
          checked ? h('div', { class: 'why' }, (ans[i] === q.a ? '✓ ' : '✗ ตอบ: ' + q.c[q.a] + ' — ') + q.why) : null));
      });
    }
    const btn = h('button', { class: 'btn primary', onclick: () => {
      if (Object.keys(ans).length < level.qs.length) { res.textContent = 'ตอบให้ครบก่อน'; return; }
      checked = true; draw();
      const right = level.qs.filter((q, i) => ans[i] === q.a).length;
      res.innerHTML = '';
      res.append(h('p', null, `ถูก ${right}/${level.qs.length}`));
      if (right >= level.qs.length - 1) { complete(level, right === level.qs.length ? 3 : 2); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), nextBtn(level)); }
      else res.append(h('button', { class: 'btn', onclick: () => { for (const k in ans) delete ans[k]; checked = false; res.innerHTML = ''; draw(); } }, 'ทำใหม่'));
    } }, 'ตรวจคำตอบ');
    main().append(header(level), box, btn, res);
    draw();
  }

  /* ---- card (two-direction) ---- */
  function viewCard(level) {
    const ans = {};
    const box = h('div');
    const res = h('div', { class: 'result' });
    let checked = false;
    const kindName = (ab, ba) => (ba === '1' && ab === '1' ? '1:1' : ba === '1' && ab === 'N' ? '1:N' : ba === 'N' && ab === '1' ? 'N:1' : 'M:N');
    function draw() {
      box.innerHTML = '';
      level.pairs.forEach((p, i) => {
        const a = ans[i] || {};
        const ok = checked && a.ab === p.ab && a.ba === p.ba;
        const seg = (key, label) => h('div', { class: 'qrow' }, h('span', null, label), h('div', { class: 'seg' }, [['1', '1 รายการ'], ['N', 'หลายรายการ']].map(([v, t]) => h('button', { class: a[key] === v ? 'on' : '', disabled: checked, onclick: () => { ans[i] = Object.assign({}, ans[i], { [key]: v }); draw(); } }, t))));
        box.append(h('div', { class: 'mcq' + (checked ? (ok ? ' good' : ' bad') : '') },
          h('p', { class: 'q' }, h('b', null, p.a), ' ↔ ', h('b', null, p.b)),
          seg('ab', p.a + ' 1 รายการ เกี่ยวข้องกับ ' + p.b + ' ได้กี่รายการ?'),
          seg('ba', p.b + ' 1 รายการ เกี่ยวข้องกับ ' + p.a + ' ได้กี่รายการ?'),
          a.ab && a.ba && !checked ? h('div', { class: 'sum' }, '→ ' + kindName(a.ab, a.ba)) : null,
          checked ? h('div', { class: 'why' }, (ok ? '✓ ' : '✗ ') + p.note) : null));
      });
    }
    const btn = h('button', { class: 'btn primary', onclick: () => {
      if (level.pairs.some((p, i) => !(ans[i] && ans[i].ab && ans[i].ba))) { res.textContent = 'ตอบให้ครบทุกคู่ก่อน'; return; }
      checked = true; draw();
      const right = level.pairs.filter((p, i) => ans[i].ab === p.ab && ans[i].ba === p.ba).length;
      res.innerHTML = '';
      res.append(h('p', null, `ถูก ${right}/${level.pairs.length}`));
      if (right >= level.pairs.length - 1) { complete(level, right === level.pairs.length ? 3 : 2); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), h('p', { class: 'tip' }, 'จำไว้: เจอ M:N เมื่อไร ต้องแทรก Associative Entity เสมอ'), nextBtn(level)); }
      else res.append(h('button', { class: 'btn', onclick: () => { for (const k in ans) delete ans[k]; checked = false; res.innerHTML = ''; draw(); } }, 'ทำใหม่'));
    } }, 'ตรวจคำตอบ');
    main().append(header(level), box, btn, res);
    draw();
  }

  /* ---- bug ---- */
  function viewBug(level) {
    const board = level.board();
    const marks = {};
    const res = h('div', { class: 'result' });
    let tries = 0, done = false;
    const count = h('div', { class: 'info' }, 'เลือกแล้ว 0 จุด');
    const view = BoardView({ board, editable: false, selectable: true, marks });
    view.onPickChange = (p) => (count.textContent = 'เลือกแล้ว ' + p.size + ' จุด (ผิดจริง ' + level.errors.length + ' จุด)');
    const submit = h('button', { class: 'btn primary', onclick: () => {
      if (done) return;
      tries++;
      const truth = new Set(level.errors.map((e) => e.key));
      const found = [...view.picked].filter((k) => truth.has(k));
      const fals = [...view.picked].filter((k) => !truth.has(k));
      res.innerHTML = '';
      res.append(h('p', null, `เจอ ${found.length}/${level.errors.length} จุด · แตะผิด ${fals.length} จุด`));
      const pass = found.length === level.errors.length && fals.length <= 1;
      if (pass || tries >= 3) {
        done = true;
        level.errors.forEach((e) => { marks[e.key] = view.picked.has(e.key) ? 'ok' : 'miss'; });
        fals.forEach((k) => (marks[k] = 'bad'));
        view.picked.clear(); view.render();
        res.append(h('ul', { class: 'whys' }, level.errors.map((e) => h('li', { class: view.picked.has(e.key) ? '' : '' }, e.why))));
        if (pass) { complete(level, tries === 1 && !fals.length ? 3 : tries === 1 ? 2 : 1); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), nextBtn(level)); }
        else res.append(h('p', null, 'ลองใหม่ได้ที่ปุ่มรีเซ็ต'), h('button', { class: 'btn', onclick: () => route() }, 'เริ่มด่านนี้ใหม่'));
      } else {
        res.append(h('p', { class: 'tip' }, found.length < level.errors.length ? 'ยังมีจุดผิดที่ยังไม่เจอ ลองดูทีละ Entity: มี key ไหม? attribute ไหนคำนวณได้/ซ้ำซ้อน? เส้นไหนไม่มีชื่อหรือเป็นหลายต่อหลาย?' : 'แตะผิดเกินไป ลองเอาที่ไม่แน่ใจออก'));
      }
    } }, 'ส่งคำตอบ');
    main().append(header(level), view.el, count, submit, res);
    view.render();
  }

  /* ---- build / sandbox ---- */
  function viewBuild(level, sandbox) {
    const saved = store.boards[level.id];
    const board = saved || M.newBoard();
    const st = { tool: false, from: null, attempts: 0, hints: 0, chen: false };
    const feedback = h('div', { class: 'result' });
    const panel = h('div', { class: 'panel' });
    const chenBox = h('div', { class: 'chen-box', hidden: true });
    const solBox = h('div', { class: 'sol-box' });
    const persist = () => { store.boards[level.id] = view.board; save(); };

    const view = BoardView({
      board, editable: true,
      onChange: () => { persist(); drawPanel(); if (st.chen) drawChen(); if (sandbox) drawLint(); },
      onSelect: () => { drawPanel(); },
      onHeader: (id) => {
        if (!st.tool) return true;
        if (!st.from) { st.from = id; drawPanel(); toast('เลือก Entity ตัวที่สอง…'); return false; }
        if (st.from === id) { st.from = null; drawPanel(); return false; }
        const A = M.byId(view.board, st.from), B = M.byId(view.board, id);
        const ex = M.relBetween(view.board, A.id, B.id);
        st.from = null; st.tool = false;
        if (ex) { view.selRel = ex.id; view.selEnt = null; view.render(); drawPanel(); toast('มีเส้นเชื่อมคู่นี้อยู่แล้ว (เลือกให้แก้ไขได้ด้านล่าง)'); return false; }
        linkDialog(A, B, level.relNames, null, (v) => {
          M.addRel(view.board, A.id, B.id, v.ea, v.eb, v.name);
          view.render(); view.onChange();
        });
        drawPanel();
        return false;
      },
    });
    function toast(t) { feedback.innerHTML = ''; feedback.append(h('p', { class: 'tip' }, t)); }

    const bank = level.bank;
    function addEntity(name, th) {
      const n = view.board.entities.length;
      const e = M.addEntity(view.board, name, th || '', 30 + (n % 3) * 340, 20 + Math.floor(n / 3) * 260);
      view.selEnt = e.id; view.selRel = null;
      view.render(); view.onChange();
    }

    function drawPanel() {
      panel.innerHTML = '';
      const b = view.board;
      /* 1. entity */
      const s1 = h('div', { class: 'sec' }, h('h4', null, '① เพิ่ม Entity'));
      if (bank) {
        s1.append(h('div', { class: 'chips' }, bank.entities.map(([n, th]) => {
          const has = b.entities.some((e) => e.name === n);
          return h('button', { class: 'chip', disabled: has, onclick: () => addEntity(n, th) }, n, h('small', null, ' ' + th));
        })));
      }
      if (level.allowCustom || sandbox) {
        const ni = h('input', { type: 'text', placeholder: 'ชื่อ Entity (เช่น Ticket)' });
        const ti = h('input', { type: 'text', placeholder: 'คำอธิบายภาษาไทย (เช่น บัตร)' });
        s1.append(h('div', { class: 'inline' }, ni, ti, h('button', { class: 'btn', onclick: () => { if (ni.value.trim()) { addEntity(ni.value.trim(), ti.value.trim()); ni.value = ti.value = ''; } } }, '+ เพิ่ม')));
      }
      panel.append(s1);
      /* 2. attributes */
      const sel = view.selEnt ? M.byId(b, view.selEnt) : null;
      const s2 = h('div', { class: 'sec' }, h('h4', null, '② เพิ่ม Attribute' + (sel ? ' ของ ' + sel.name : '')));
      if (!sel) s2.append(h('p', { class: 'muted' }, 'แตะที่ "หัวการ์ด" ของ Entity เพื่อเลือก'));
      else {
        if (bank && bank.attrs[sel.name]) s2.append(h('div', { class: 'chips' }, bank.attrs[sel.name].map((a) => {
          const has = sel.attrs.some((x) => x.name === a);
          return h('button', { class: 'chip', disabled: has, onclick: () => { M.addAttr(sel, a, false); view.render(); view.onChange(); } }, a);
        })));
        if (level.allowCustom || sandbox) {
          const ai = h('input', { type: 'text', placeholder: 'ชื่อ attribute' });
          const go = () => { if (ai.value.trim()) { M.addAttr(sel, ai.value.trim(), false); ai.value = ''; view.render(); view.onChange(); ai.focus(); } };
          ai.addEventListener('keydown', (e) => e.key === 'Enter' && go());
          const ti = h('input', { type: 'text', placeholder: 'คำอธิบายไทยของ Entity', value: sel.th, onchange: () => { sel.th = ti.value.trim(); view.render(); view.onChange(); } });
          s2.append(h('div', { class: 'inline' }, ai, h('button', { class: 'btn', onclick: go }, '+ เพิ่ม')), h('div', { class: 'inline' }, h('label', null, 'ไทย:'), ti));
        }
        s2.append(h('p', { class: 'muted' }, 'กดไอคอน ○ หน้า attribute เพื่อตั้งเป็น PK 🔑'));
      }
      panel.append(s2);
      /* 3. link */
      const s3 = h('div', { class: 'sec' }, h('h4', null, '③ เชื่อมความสัมพันธ์'),
        h('button', { class: 'btn' + (st.tool ? ' primary' : ''), onclick: () => { st.tool = !st.tool; st.from = null; drawPanel(); } }, st.tool ? (st.from ? 'เลือก Entity ตัวที่สอง…' : 'เลือก Entity ตัวแรก… (กดอีกครั้งเพื่อยกเลิก)') : '🔗 เริ่มลากเส้น'),
        h('p', { class: 'muted' }, 'แตะหัวการ์ด 2 ใบ → ตอบคำถามสองทิศ → ตั้งชื่อ'));
      if (view.selRel) {
        const r = b.rels.find((x) => x.id === view.selRel);
        if (r) {
          const A = M.byId(b, r.a), B = M.byId(b, r.b);
          s3.append(h('div', { class: 'relbox' },
            h('b', null, `${A.name} ${r.ea} — ${r.eb} ${B.name}`), ' ', h('span', { class: 'tag' }, M.kindOf(r)),
            h('div', { class: 'inline' },
              h('button', { class: 'btn', onclick: () => linkDialog(A, B, level.relNames, r, (v) => { r.ea = v.ea; r.eb = v.eb; r.name = v.name; view.render(); view.onChange(); }) }, 'แก้ไข'),
              h('button', { class: 'btn danger', onclick: () => { M.removeRel(b, r.id); view.selRel = null; view.render(); view.onChange(); } }, 'ลบเส้น'))));
        }
      }
      panel.append(s3);
    }

    function drawChen() {
      chenBox.innerHTML = '';
      chenBox.append(h('p', { class: 'muted' }, 'แบบห้องเรียน (Chen): ▭ Entity · ◯ Attribute (ขีดเส้นใต้ = PK) · ◇ Relationship · ตัวเลข 1/N = cardinality · ใช้เป็นแบบฝึกวาดมือ (FK ไม่ต้องวาดในแบบนี้) · ถ้าแน่น ให้ลากการ์ดให้ห่างกัน'));
      const w = h('div', { class: 'chen-scroll', html: CH.render(view.board) });
      chenBox.append(w);
    }
    const chenBtn = h('button', { class: 'btn', onclick: () => { st.chen = !st.chen; chenBox.hidden = !st.chen; chenBtn.textContent = st.chen ? 'ซ่อนแบบห้องเรียน' : '✏️ ดูแบบห้องเรียน (ไว้ฝึกวาดมือ)'; if (st.chen) drawChen(); } }, '✏️ ดูแบบห้องเรียน (ไว้ฝึกวาดมือ)');
    const resetBtn = h('button', { class: 'btn danger', onclick: () => { if (confirm('ล้างกระดานของด่านนี้ทั้งหมด?')) { delete store.boards[level.id]; save(); route(); } } }, 'เริ่มใหม่');

    let lintBox = null;
    function drawLint() {
      const b = view.board, s = M.stats(b), L = M.lint(b, { requireTh: true });
      lintBox.innerHTML = '';
      const row = (ok, t) => h('li', { class: ok ? 'good' : 'bad' }, (ok ? '✓ ' : '✗ ') + t);
      lintBox.append(h('h4', null, 'เช็กลิสต์ข้อกำหนดขั้นต่ำ (Term Project)'),
        h('ul', { class: 'checks' },
          row(s.entities >= 10, `Entity ≥ 10 (ตอนนี้ ${s.entities})`),
          row(s.lines >= 10, `จำนวนเส้นความสัมพันธ์ ≥ 10 (ตอนนี้ ${s.lines} เส้น · ถ้านับ M:N ผ่านตารางคั่นกลางเป็น 1 ความสัมพันธ์ = ${s.conceptualRels})`),
          row(s.junctions >= 2, `M:N พร้อม Associative Entity ≥ 2 (ตอนนี้ ${s.junctions})`),
          row(s.directMN === 0, 'ไม่มีเส้น M:N ตรง ๆ'),
          row(s.allHavePk, 'ทุก Entity มี Primary Key'),
          row(s.allNamed, 'ทุกเส้นมีชื่อ Relationship')),
        h('p', { class: 'muted' }, '⚠ "ความสัมพันธ์ 10 อัน" นับ M:N เป็น 1 หรือ 2 เส้น — ควรถามอาจารย์ให้ชัด'),
        L.length ? h('ul', { class: 'lint' }, L.map((l) => h('li', { class: l.sev }, (l.sev === 'error' ? '✗ ' : '! ') + l.msg))) : h('p', { class: 'ok' }, 'ไม่พบข้อผิดพลาดเชิงโครงสร้าง'));
    }

    const actions = h('div', { class: 'actions' });
    if (!sandbox) {
      const hintBox = h('div', { class: 'hintbox' });
      const hintBtn = h('button', { class: 'btn', onclick: () => {
        if (st.hints >= level.hints.length) return;
        hintBox.append(h('p', null, '💡 ' + level.hints[st.hints++]));
        hintBtn.textContent = `ขอคำใบ้ (${st.hints}/${level.hints.length})`;
      } }, `ขอคำใบ้ (0/${level.hints.length})`);
      const checkBtn = h('button', { class: 'btn primary', onclick: () => {
        st.attempts++;
        const r = M.checkSpec(view.board, level.spec);
        feedback.innerHTML = '';
        feedback.append(h('ul', { class: 'checks' }, r.items.map((i) => h('li', { class: i.ok ? 'good' : 'bad' }, (i.ok ? '✓ ' : '✗ ') + i.msg))));
        if (r.pass) {
          const stars = Math.max(1, 3 - (st.hints > 0 ? 1 : 0) - (st.attempts > 3 ? 1 : 0));
          complete(level, stars);
          feedback.append(h('p', { class: 'ok' }, '✓ ผ่าน ' + starsOf(stars)), nextBtn(level), solBtn());
        } else if (st.attempts >= 3 && !level.free) feedback.append(solBtn());
      } }, 'ตรวจคำตอบ');
      function solBtn() {
        return h('button', { class: 'btn', onclick: () => {
          solBox.innerHTML = '';
          const sv = BoardView({ board: M.boardFromSpec(level.spec), editable: false });
          solBox.append(h('h4', null, 'ตัวอย่างเฉลย (มีได้หลายแบบที่ถูก)'), sv.el);
          sv.render();
        } }, 'ดูเฉลย');
      }
      actions.append(checkBtn, hintBtn, chenBtn, resetBtn);
      main().append(header(level), h('ol', { class: 'tasks' }, (level.tasks || []).map((t) => h('li', null, t))), view.el, panel, actions, hintBox, feedback, chenBox, solBox);
    } else {
      lintBox = h('div', { class: 'lintbox' });
      actions.append(chenBtn, resetBtn);
      main().append(header(level), h('div', { class: 'warnbox', html: level.warn }), view.el, panel, actions, lintBox, chenBox);
    }
    view.render(); drawPanel();
    if (sandbox) drawLint();
  }

  /* ---- home ---- */
  function viewHome() {
    main().append(
      h('div', { class: 'home' },
        h('h1', null, 'ER Quest 🎮'),
        h('p', { class: 'lead' }, 'เรียนวาด ER Diagram ผ่านด่านเกม — จากอ่านภาพ ไปจนสร้างเองได้ทั้งหมด'),
        h('ol', { class: 'steps' },
          h('li', null, h('b', null, 'อ่าน'), ' แผนภาพให้เป็น (ด่าน 0–2)'),
          h('li', null, h('b', null, 'สร้าง'), ' ตารางและเส้นทีละขั้น พร้อมตัวช่วย (ด่าน 3–6, 8)'),
          h('li', null, h('b', null, 'ตรวจ'), ' หาข้อผิดของคนอื่น (ด่าน 7)'),
          h('li', null, h('b', null, 'ทำเอง'), ' จากโจทย์ที่ไม่มีตัวช่วย (ด่าน 9) และกระดานซ้อม (ด่าน 10)')),
        h('div', { class: 'warnbox', html: '<b>ข้อควรรู้:</b> เกมนี้เป็นเครื่องมือฝึกที่ตรวจตามกฎ (ไม่ใช่ AI) และใช้เรื่องสมมติทั้งหมด ไม่เกี่ยวกับหัวข้อ Term Project ของใคร หัวข้อและแผนภาพของงานจริงต้องคิดและ <b>วาดด้วยมือ</b> เอง ปุ่ม "ดูแบบห้องเรียน" ในเกมช่วยให้เห็นว่าภาพแบบตาราง (crow\'s foot) ตรงกับสี่เหลี่ยม/วงรี/ข้าวหลามตัดอย่างไร' }),
        h('a', { class: 'btn primary big', href: '#/L0' }, 'เริ่มเล่น →'),
        h('p', { class: 'muted' }, 'ความคืบหน้าและกระดานของคุณเก็บไว้ในเบราว์เซอร์เครื่องนี้ (localStorage)')));
  }

  /* ---------- router / nav ---------- */
  function buildNav() {
    const nav = $('#nav');
    nav.innerHTML = '';
    nav.append(h('a', { href: '#/', class: 'navitem' }, '🏠 หน้าแรก'));
    LEVELS.forEach((l, i) => {
      const d = store.done[l.id];
      nav.append(h('a', { href: '#/' + l.id, class: 'navitem' + (location.hash === '#/' + l.id ? ' active' : '') + (d ? ' done' : '') },
        h('span', { class: 'n' }, String(i)), h('span', { class: 't' }, l.title), d ? h('span', { class: 'st' }, '★'.repeat(d.stars)) : null));
    });
    nav.append(h('button', { class: 'navitem reset', onclick: () => { if (confirm('ล้างความคืบหน้าทั้งหมด?')) { store = { done: {}, boards: {} }; save(); route(); } } }, 'ล้างความคืบหน้า'));
  }
  function route() {
    const id = (location.hash.match(/#\/(\w+)/) || [])[1];
    main().innerHTML = '';
    document.querySelectorAll('.modal-back').forEach((x) => x.remove());
    const lv = LEVELS.find((l) => l.id === id);
    if (!lv) viewHome();
    else if (lv.type === 'learn') viewLearn(lv);
    else if (lv.type === 'sort') viewSort(lv);
    else if (lv.type === 'mcq') viewMcq(lv);
    else if (lv.type === 'card') viewCard(lv);
    else if (lv.type === 'bug') viewBug(lv);
    else if (lv.type === 'build') viewBuild(lv, false);
    else if (lv.type === 'sandbox') viewBuild(lv, true);
    buildNav();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', route);
})();
