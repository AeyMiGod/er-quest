/* ER Quest — ui.js : หน้าเว็บ เกม และกระดานวาดแบบ Chen (ไม่มี dependency ภายนอก) */
(function () {
  'use strict';
  const M = window.ERM, CH = window.ERChen, LV = window.ERLevels;
  const LEVELS = LV.LEVELS;
  const $ = (s, el) => (el || document).querySelector(s);

  function h(tag, attrs) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'value') el.value = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) {
      const c = arguments[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) c.forEach((x) => x != null && x !== false && el.append(x.nodeType ? x : document.createTextNode(x)));
      else el.append(c.nodeType ? c : document.createTextNode(c));
    }
    return el;
  }

  /* ---------- store ---------- */
  const KEY = 'erquest.v2';
  let store = { done: {}, boards: {} };
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  /* =====================================================================
   * BoardView — กระดาน Chen (SVG) คลิกเลือก ลากย้ายได้
   * ===================================================================== */
  function BoardView(opts) {
    const view = {
      board: opts.board, editable: !!opts.editable, marks: opts.marks || {}, sel: null, picked: new Set(),
      selectable: !!opts.selectable, onChange: opts.onChange || function () {}, onSelect: opts.onSelect || function () {},
      onPick: opts.onPick || null, onHeader: opts.onHeader || null, onPickChange: null,
    };
    const el = h('div', { class: 'board-wrap' + (view.editable ? ' editable' : '') });
    view.el = el;
    function render() {
      el.innerHTML = CH.render(view.board, { fixed: true, marks: view.marks, picked: view.picked, sel: view.sel });
    }
    let dragged = false;
    function togglePick(key) {
      if (view.picked.has(key)) view.picked.delete(key); else view.picked.add(key);
      render();
      if (view.onPickChange) view.onPickChange(view.picked);
    }
    el.addEventListener('click', (ev) => {
      if (dragged) return;
      const t = ev.target.closest('[data-kind]');
      if (!t) return;
      const kind = t.dataset.kind, key = t.dataset.key || '';
      if (view.onPick) view.onPick(kind);
      if (view.selectable) { if (/^(e|a|ra|r):/.test(key)) togglePick(key); return; }
      if (!view.editable) return;
      const p = key.split(':');
      if (p[0] === 'e' || p[0] === 'a') {
        if (view.onHeader && view.onHeader(p[1]) === false) return;
        view.sel = 'e:' + p[1]; render(); view.onSelect('ent', p[1]);
      } else if (p[0] === 'r' || p[0] === 'ra') {
        view.sel = 'r:' + p[1]; render(); view.onSelect('rel', p[1]);
      }
    });
    el.addEventListener('pointerdown', (ev) => {
      if (!view.editable) return;
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      const g = ev.target.closest('.ent, .rel');
      if (!g) return;
      const isEnt = g.classList.contains('ent'), id = g.dataset.id;
      const obj = isEnt ? M.byId(view.board, id) : view.board.rels.find((r) => r.id === id);
      if (!obj) return;
      const sx = ev.clientX, sy = ev.clientY, ox = isEnt ? obj.x : obj.dx || 0, oy = isEnt ? obj.y : obj.dy || 0;
      let moved = false;
      const mv = (m) => {
        const dx = m.clientX - sx, dy = m.clientY - sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
        moved = true;
        if (isEnt) { obj.x = Math.max(130, ox + dx); obj.y = Math.max(100, oy + dy); } else { obj.dx = ox + dx; obj.dy = oy + dy; }
        render();
      };
      const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        if (moved) { dragged = true; setTimeout(() => (dragged = false), 80); view.onChange(); }
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
    view.render = render;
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

  /* ตอบคำถามสองทิศ + ชื่อ + เส้นคู่ + บทบาท + identifying */
  function linkDialog(A, B, relNames, existing, done) {
    const self = A.id === B.id;
    let q1 = existing ? (existing.eb === 'N' ? 'N' : '1') : null; // B ต่อ A 1 รายการ  (eb)
    let q2 = existing ? (existing.ea === 'N' ? 'N' : '1') : null; // A ต่อ B 1 รายการ  (ea)
    let ta = existing ? !!existing.ta : false, tb = existing ? !!existing.tb : false, ident = existing ? !!existing.identifying : false;
    const nameIn = h('input', { type: 'text', placeholder: 'ชื่อความสัมพันธ์ (คำกริยา เช่น "เลี้ยง")', value: existing ? existing.name : '' });
    const raIn = h('input', { type: 'text', placeholder: 'บทบาทปลายที่ 1 (เช่น Supervisor)', value: existing ? existing.ra : '' });
    const rbIn = h('input', { type: 'text', placeholder: 'บทบาทปลายที่ 2 (เช่น Supervisee)', value: existing ? existing.rb : '' });
    const result = h('div', { class: 'dlg-result' });
    const warn = h('div', { class: 'dlg-warn' });
    const nA = () => (self ? raIn.value.trim() || 'ปลายที่ 1' : A.name);
    const nB = () => (self ? rbIn.value.trim() || 'ปลายที่ 2' : B.name);
    const qa = h('span'), qb = h('span'), la = h('span'), lb = h('span'), cbaL = h('span'), cbbL = h('span');
    const seg = (get, set) => {
      const wrap = h('div', { class: 'seg' });
      [['1', '1 รายการ'], ['N', 'หลายรายการ']].forEach(([v, t]) => {
        wrap.append(h('button', { class: get() === v ? 'on' : '', type: 'button', onclick: () => { set(v); [...wrap.children].forEach((x, i) => x.classList.toggle('on', ['1', 'N'][i] === v)); upd(); } }, t));
      });
      return wrap;
    };
    function upd() {
      qa.textContent = nA() + ' 1 รายการ เกี่ยวข้องกับ ' + nB() + ' ได้กี่รายการ?';
      qb.textContent = nB() + ' 1 รายการ เกี่ยวข้องกับ ' + nA() + ' ได้กี่รายการ?';
      cbaL.textContent = 'ทุก ' + nA() + ' ต้องมีส่วนร่วมเสมอ (เส้นคู่)';
      cbbL.textContent = 'ทุก ' + nB() + ' ต้องมีส่วนร่วมเสมอ (เส้นคู่)';
      if (q1 && q2) {
        const k = q2 === '1' && q1 === '1' ? '1:1' : q2 === '1' && q1 === 'N' ? `1:N (${nA()} 1 – ${nB()} หลาย)` : q2 === 'N' && q1 === '1' ? `N:1 (${nA()} หลาย – ${nB()} 1)` : 'M:N (ข้อมูลของคู่ให้แขวนที่ข้าวหลามตัด)';
        result.textContent = 'สรุป: ' + k;
      } else result.textContent = 'ตอบให้ครบทั้งสองข้อ';
      warn.textContent = '';
    }
    raIn.addEventListener('input', upd); rbIn.addEventListener('input', upd);
    const cb = (get, set, label) => h('label', { class: 'cb' }, h('input', { type: 'checkbox', checked: get() ? true : null, onchange: (e) => set(e.target.checked) }), ' ', label);
    const chips = h('div', { class: 'chips' }, (relNames || []).map((n) => h('button', { class: 'chip', type: 'button', onclick: () => (nameIn.value = n) }, n)));
    const dlg = modal(h('div', null,
      h('h3', null, self ? A.name + ' ↻ เชื่อมกับตัวเอง' : A.name + ' ↔ ' + B.name),
      self ? h('div', null, h('p', { class: 'q' }, 'บทบาทของแต่ละปลาย (ต้องใส่ทั้งสอง)'), raIn, rbIn) : null,
      h('p', { class: 'q' }, h('b', null, '① '), qa), seg(() => q1, (v) => (q1 = v)),
      h('p', { class: 'q' }, h('b', null, '② '), qb), seg(() => q2, (v) => (q2 = v)),
      result,
      h('p', { class: 'q' }, h('b', null, '③ '), 'ตั้งชื่อเป็นคำกริยา อ่านเป็นประโยคได้'),
      nameIn, chips,
      h('p', { class: 'q' }, h('b', null, '④ '), 'ตัวเลือกเพิ่มเติม (ถ้าโจทย์บอก)'),
      cb(() => ta, (v) => (ta = v), cbaL),
      cb(() => tb, (v) => (tb = v), cbbL),
      A.weak || B.weak ? cb(() => ident, (v) => (ident = v), 'Identifying relationship (ข้าวหลามตัดสองชั้น) — ความสัมพันธ์ที่ระบุตัว Weak entity') : null,
      warn,
      h('div', { class: 'dlg-btns' },
        h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'ยกเลิก'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          if (!q1 || !q2) return upd();
          if (self && (!raIn.value.trim() || !rbIn.value.trim())) { warn.textContent = 'ต้องใส่บทบาททั้งสองปลาย'; return; }
          dlg.close();
          done({ ea: q2, eb: q1, name: nameIn.value.trim(), ta: ta, tb: tb, ra: raIn.value.trim(), rb: rbIn.value.trim(), identifying: ident });
        } }, existing ? 'บันทึก' : 'สร้างความสัมพันธ์'))));
    upd();
  }

  /* =====================================================================
   * หน้าด่านแต่ละแบบ
   * ===================================================================== */
  const main = () => $('#main');
  const starsOf = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
  function complete(level, stars) {
    const prev = store.done[level.id];
    if (!prev || (stars || 1) > prev.stars) store.done[level.id] = { stars: stars || 1 };
    save(); buildNav();
  }
  function nextBtn(level) {
    const i = LEVELS.indexOf(level), n = LEVELS[i + 1];
    return n ? h('a', { class: 'btn primary', href: '#/' + n.id }, 'ด่านต่อไป: ' + n.title + ' →') : h('span', { class: 'ok' }, '🎉 จบเกมแล้ว');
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
        if (level.kinds[kind]) { seen.add(kind); info.innerHTML = level.kinds[kind][0]; upd(); }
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
        list.append(h('div', { class: 'sort-row' + (checked ? (ans[i] === it[1] ? ' good' : ' bad') : '') },
          h('span', { class: 'lbl' }, it[0]),
          h('div', { class: 'seg' }, level.buckets.map(([v, t]) => h('button', { class: ans[i] === v ? 'on' : '', disabled: checked, onclick: () => { ans[i] = v; draw(); } }, t))),
          checked ? h('div', { class: 'why' }, (ans[i] === it[1] ? '✓ ' : '✗ ') + it[2]) : null));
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
      if (right >= level.pairs.length - 1) { complete(level, right === level.pairs.length ? 3 : 2); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), h('p', { class: 'tip' }, 'จำไว้: เจอ M:N เมื่อไร ข้อมูลของ "คู่" ต้องแขวนที่ข้าวหลามตัด'), nextBtn(level)); }
      else res.append(h('button', { class: 'btn', onclick: () => { for (const k in ans) delete ans[k]; checked = false; res.innerHTML = ''; draw(); } }, 'ทำใหม่'));
    } }, 'ตรวจคำตอบ');
    main().append(header(level), box, btn, res);
    draw();
  }

  /* ---- bug ---- */
  function viewBug(level) {
    const marks = {};
    const res = h('div', { class: 'result' });
    let tries = 0, done = false;
    const count = h('div', { class: 'info' }, 'เลือกแล้ว 0 จุด');
    const view = BoardView({ board: level.board(), editable: false, selectable: true, marks });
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
        res.append(h('ul', { class: 'whys' }, level.errors.map((e) => h('li', null, e.why))));
        if (pass) { complete(level, tries === 1 && !fals.length ? 3 : tries === 1 ? 2 : 1); res.append(h('p', { class: 'ok' }, '✓ ผ่าน'), nextBtn(level)); }
        else res.append(h('p', null, 'ลองใหม่ได้'), h('button', { class: 'btn', onclick: () => route() }, 'เริ่มด่านนี้ใหม่'));
      } else {
        res.append(h('p', { class: 'tip' }, found.length < level.errors.length ? 'ยังมีจุดผิดที่ยังไม่เจอ ลองดูทีละ Entity: มี key ไหม? attribute ไหนคำนวณได้/ซ้ำซ้อน/เป็นของคู่? cardinality ตรงกับโจทย์ไหม?' : 'แตะผิดเกินไป ลองเอาที่ไม่แน่ใจออก'));
      }
    } }, 'ส่งคำตอบ');
    main().append(header(level), view.el, count, submit, res);
    view.render();
  }

  /* ---- build / sandbox ---- */
  const nAttr = (x) => (typeof x === 'string' ? { n: x, k: 'simple' } : x);
  const KIND_OPTS = [['simple', 'ธรรมดา'], ['composite', 'ประกอบ'], ['multi', 'หลายค่า'], ['derived', 'คำนวณได้']];

  function viewBuild(level, sandbox) {
    const board = store.boards[level.id] || M.newBoard();
    const st = { tool: false, from: null, attempts: 0, hints: 0, tables: false };
    const feedback = h('div', { class: 'result' });
    const panel = h('div', { class: 'panel' });
    const tableBox = h('div', { class: 'table-box', hidden: true });
    const solBox = h('div', { class: 'sol-box' });
    const persist = () => { store.boards[level.id] = view.board; save(); };
    const toast = (t) => { feedback.innerHTML = ''; feedback.append(h('p', { class: 'tip' }, t)); };
    const free = level.allowCustom || sandbox;
    const bank = level.bank;

    const view = BoardView({
      board, editable: true,
      onChange: () => { persist(); drawPanel(); if (st.tables) drawTables(); if (sandbox) drawLint(); },
      onSelect: () => drawPanel(),
      onHeader: (id) => {
        if (!st.tool) return true;
        if (!st.from) { st.from = id; drawPanel(); toast('เลือก Entity ตัวที่สอง…'); return false; }
        if (st.from === id) { st.from = null; drawPanel(); return false; }
        const A = M.byId(view.board, st.from), B = M.byId(view.board, id);
        st.from = null; st.tool = false;
        linkDialog(A, B, level.relNames, null, (v) => {
          const r = M.addRel(view.board, A.id, B.id, v.ea, v.eb, v.name, null, { ta: v.ta, tb: v.tb, ra: v.ra, rb: v.rb, identifying: v.identifying });
          view.sel = 'r:' + r.id; view.render(); view.onChange(); view.onSelect('rel', r.id);
        });
        drawPanel();
        return false;
      },
    });

    function addEntity(name, th) {
      const n = view.board.entities.length;
      const e = M.addEntity(view.board, name, th || '', 190 + (n % 3) * 430, 190 + Math.floor(n / 3) * 330);
      view.sel = 'e:' + e.id; view.render(); view.onChange();
    }
    const selEnt = () => (view.sel && view.sel[0] === 'e' ? M.byId(view.board, view.sel.slice(2)) : null);
    const selRel = () => (view.sel && view.sel[0] === 'r' ? view.board.rels.find((r) => r.id === view.sel.slice(2)) : null);
    const redraw = () => { view.render(); view.onChange(); };

    function attrRow(e, a, i) {
      const keyOn = e.weak ? a.partial : a.pk;
      const kindSel = h('select', { onchange: (ev) => { a.kind = ev.target.value; if (a.kind === 'composite' && !a.parts.length) a.parts = ['ส่วนที่ 1', 'ส่วนที่ 2']; redraw(); } },
        KIND_OPTS.map(([v, t]) => h('option', { value: v, selected: a.kind === v ? true : null }, t)));
      const row = h('div', { class: 'arow' },
        h('button', { class: 'keybtn' + (keyOn ? ' on' : ''), title: e.weak ? 'ตั้ง/ยกเลิก partial key (ขีดเส้นใต้ประ)' : 'ตั้ง/ยกเลิก Key (ขีดเส้นใต้)', onclick: () => { if (e.weak) a.partial = !a.partial; else a.pk = !a.pk; redraw(); } }, e.weak ? '🔑 บางส่วน' : '🔑'),
        h('span', { class: 'aname' }, a.name), kindSel,
        h('button', { class: 'x', onclick: () => { e.attrs.splice(i, 1); redraw(); } }, '×'));
      if (a.kind === 'composite') {
        const pi = h('input', { type: 'text', value: (a.parts || []).join(', '), placeholder: 'ส่วนย่อย คั่นด้วย , เช่น ชื่อ, นามสกุล', onchange: (ev) => { a.parts = ev.target.value.split(',').map((x) => x.trim()).filter(Boolean); redraw(); } });
        return h('div', null, row, h('div', { class: 'inline sub' }, h('label', null, 'ส่วนย่อย:'), pi));
      }
      return row;
    }

    function drawPanel() {
      panel.innerHTML = '';
      const b = view.board;
      /* ① entity */
      const s1 = h('div', { class: 'sec' }, h('h4', null, '① เพิ่ม Entity (สี่เหลี่ยม)'));
      if (bank) s1.append(h('div', { class: 'chips' }, bank.entities.map(([n, th]) => h('button', { class: 'chip', disabled: b.entities.some((e) => e.name === n), onclick: () => addEntity(n, th) }, n, h('small', null, ' ' + th)))));
      if (free) {
        const ni = h('input', { type: 'text', placeholder: 'ชื่อ Entity (เช่น Ticket)' });
        const ti = h('input', { type: 'text', placeholder: 'คำอธิบายไทย (เช่น บัตร)' });
        s1.append(h('div', { class: 'inline' }, ni, ti, h('button', { class: 'btn', onclick: () => { if (ni.value.trim()) { addEntity(ni.value.trim(), ti.value.trim()); ni.value = ti.value = ''; } } }, '+ เพิ่ม')));
      }
      panel.append(s1);
      /* ② attributes */
      const sel = selEnt();
      const s2 = h('div', { class: 'sec' }, h('h4', null, '② Attribute (วงรี)' + (sel ? ' ของ ' + sel.name : '')));
      if (!sel) s2.append(h('p', { class: 'muted' }, 'แตะที่ Entity (สี่เหลี่ยม) ในแผนภาพเพื่อเลือก'));
      else {
        s2.append(h('label', { class: 'cb' }, h('input', { type: 'checkbox', checked: sel.weak ? true : null, onchange: (ev) => { sel.weak = ev.target.checked; redraw(); } }), ' Weak entity (กล่องสองชั้น)'));
        if (bank && bank.attrs[sel.name]) s2.append(h('div', { class: 'chips' }, bank.attrs[sel.name].map(nAttr).map((x) => h('button', { class: 'chip', disabled: sel.attrs.some((y) => y.name === x.n), onclick: () => { M.addAttr(sel, x.n, false, x.k, x.parts || []); redraw(); } }, x.n, x.k !== 'simple' ? h('small', null, ' (' + M.KIND_TH[x.k].split(' ')[0] + ')') : null))));
        if (free) {
          const ai = h('input', { type: 'text', placeholder: 'ชื่อ attribute' });
          const go = () => { if (ai.value.trim()) { M.addAttr(sel, ai.value.trim(), false); ai.value = ''; redraw(); ai.focus(); } };
          ai.addEventListener('keydown', (e) => e.key === 'Enter' && go());
          const ti = h('input', { type: 'text', value: sel.th, placeholder: 'คำอธิบายไทยของ Entity', onchange: (ev) => { sel.th = ev.target.value.trim(); redraw(); } });
          s2.append(h('div', { class: 'inline' }, ai, h('button', { class: 'btn', onclick: go }, '+ เพิ่ม')), h('div', { class: 'inline' }, h('label', null, 'ไทย:'), ti));
        }
        if (sel.attrs.length) s2.append(h('div', { class: 'alist' }, sel.attrs.map((a, i) => attrRow(sel, a, i))));
        s2.append(h('p', { class: 'muted' }, 'กด 🔑 = Key (ขีดเส้นใต้) · เลือกชนิดวงรีในรายการ (ซ้อน = หลายค่า, เส้นประ = คำนวณได้)'));
      }
      panel.append(s2);
      /* ③ relationship */
      const s3 = h('div', { class: 'sec' }, h('h4', null, '③ ความสัมพันธ์ (ข้าวหลามตัด)'),
        h('button', { class: 'btn' + (st.tool ? ' primary' : ''), onclick: () => { st.tool = !st.tool; st.from = null; drawPanel(); } }, st.tool ? (st.from ? 'เลือก Entity ตัวที่สอง…' : 'เลือก Entity ตัวแรก… (กดอีกครั้งเพื่อยกเลิก)') : '🔗 เริ่มเชื่อม 2 Entity'),
        sel ? h('button', { class: 'btn', onclick: () => linkDialog(sel, sel, level.relNames, null, (v) => { const r = M.addRel(view.board, sel.id, sel.id, v.ea, v.eb, v.name, null, { ta: v.ta, tb: v.tb, ra: v.ra, rb: v.rb }); view.sel = 'r:' + r.id; redraw(); drawPanel(); }) }, '↻ เชื่อมกับตัวเอง') : null,
        h('p', { class: 'muted' }, 'แตะ Entity 2 ตัว → ตอบคำถามสองทิศ → ตั้งชื่อ · ลากกล่อง/ข้าวหลามตัดเพื่อจัดวางได้'));
      const rel = selRel();
      if (rel) {
        const A = M.byId(b, rel.a), B = M.byId(b, rel.b);
        const box = h('div', { class: 'relbox' },
          h('b', null, `${A.name} ${rel.ea} — ${rel.name || '(ไม่มีชื่อ)'} — ${rel.eb} ${B.name}`), ' ', h('span', { class: 'tag' }, M.kindOf(rel)),
          h('div', { class: 'inline' },
            h('button', { class: 'btn', onclick: () => linkDialog(A, B, level.relNames, rel, (v) => { Object.assign(rel, { ea: v.ea, eb: v.eb, name: v.name, ta: v.ta, tb: v.tb, ra: v.ra, rb: v.rb, identifying: v.identifying }); redraw(); }) }, 'แก้ไข'),
            h('button', { class: 'btn danger', onclick: () => { M.removeRel(b, rel.id); view.sel = null; redraw(); drawPanel(); } }, 'ลบ')),
          h('div', { class: 'sub-h' }, 'ข้อมูลของความสัมพันธ์ (วงรีที่ต่อกับข้าวหลามตัด)'));
        if (bank && bank.relAttrs) box.append(h('div', { class: 'chips' }, bank.relAttrs.map((n) => h('button', { class: 'chip', disabled: rel.attrs.some((y) => y.name === n), onclick: () => { rel.attrs.push({ name: n }); redraw(); drawPanel(); } }, n))));
        if (free) {
          const ri = h('input', { type: 'text', placeholder: 'เช่น เวลาเข้า' });
          const go = () => { if (ri.value.trim()) { rel.attrs.push({ name: ri.value.trim() }); ri.value = ''; redraw(); drawPanel(); } };
          ri.addEventListener('keydown', (e) => e.key === 'Enter' && go());
          box.append(h('div', { class: 'inline' }, ri, h('button', { class: 'btn', onclick: go }, '+ เพิ่ม')));
        }
        rel.attrs.forEach((a, i) => box.append(h('div', { class: 'arow' }, h('span', { class: 'aname' }, a.name), h('button', { class: 'x', onclick: () => { rel.attrs.splice(i, 1); redraw(); drawPanel(); } }, '×'))));
        if (M.kindOf(rel) === 'M:N') box.append(h('label', { class: 'cb' }, h('input', { type: 'checkbox', checked: rel.assoc ? true : null, onchange: (ev) => { rel.assoc = ev.target.checked; redraw(); } }), ' ทำเป็น Associative Entity (กล่องซ้อนข้าวหลามตัด)'));
        s3.append(box);
      }
      panel.append(s3);
    }

    function drawTables() {
      tableBox.innerHTML = '';
      tableBox.append(h('p', { class: 'muted' }, 'แปลง ER → ตาราง (Relational): 🔑 = Primary Key, 🔗 = Foreign Key · attribute คำนวณได้ไม่ถูกเก็บ · หลายค่า → ตารางแยก · M:N → ตารางคั่นกลาง'));
      const ts = M.tables(view.board);
      if (!ts.length) { tableBox.append(h('p', { class: 'muted' }, 'ยังไม่มี Entity')); return; }
      tableBox.append(h('div', { class: 'tbls' }, ts.map((t) => h('div', { class: 'tbl' + (t.junction ? ' jn' : '') },
        h('div', { class: 'th' }, t.name, t.junction ? h('small', null, ' (ตารางคั่นกลาง)') : null),
        t.cols.map((c) => h('div', { class: 'tr' + (c.fk ? ' fk' : '') }, h('span', { class: 'ic' }, c.pk ? '🔑' : c.fk ? '🔗' : ''), c.name))))));
    }
    const tblBtn = h('button', { class: 'btn', onclick: () => { st.tables = !st.tables; tableBox.hidden = !st.tables; tblBtn.textContent = st.tables ? 'ซ่อนตาราง' : '📋 ดูเป็นตาราง (ER → Relational)'; if (st.tables) drawTables(); } }, '📋 ดูเป็นตาราง (ER → Relational)');
    const resetBtn = h('button', { class: 'btn danger', onclick: () => { if (confirm('ล้างกระดานของด่านนี้ทั้งหมด?')) { delete store.boards[level.id]; save(); route(); } } }, 'เริ่มใหม่');

    let lintBox = null;
    function drawLint() {
      const b = view.board, s = M.stats(b), L = M.lint(b, { requireTh: true });
      lintBox.innerHTML = '';
      const row = (ok, t) => h('li', { class: ok ? 'good' : 'bad' }, (ok ? '✓ ' : '✗ ') + t);
      lintBox.append(h('h4', null, 'เช็กลิสต์ข้อกำหนดขั้นต่ำ (Term Project)'),
        h('ul', { class: 'checks' },
          row(s.entities >= 10, `Entity ≥ 10 (ตอนนี้ ${s.entities})`),
          row(s.rels >= 10, `Relationship ≥ 10 (ตอนนี้ ${s.rels})`),
          row(s.mn >= 2, `M:N ≥ 2 (ตอนนี้ ${s.mn} · มีข้อมูลที่ข้าวหลามตัด ${s.mnWithAttrs} · ทำเป็น Associative Entity ${s.assoc})`),
          row(s.allHavePk, 'ทุก Entity มี Key'),
          row(s.allNamed, 'ทุก Relationship มีชื่อ')),
        h('p', { class: 'muted' }, '⚠ โจทย์ให้ M:N "พร้อมสร้าง Associative Entity" — ควรถามอาจารย์ให้ชัดว่าห้องเรียนวาดแบบข้าวหลามตัดที่มีวงรีข้อมูล หรือกล่องซ้อนข้าวหลามตัด (เกมนี้มีให้ทั้งสองแบบ)'),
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
      const solBtn = () => h('button', { class: 'btn', onclick: () => {
        solBox.innerHTML = '';
        const sv = BoardView({ board: M.boardFromSpec(level.spec), editable: false });
        solBox.append(h('h4', null, 'ตัวอย่างเฉลย (มีได้หลายแบบที่ถูก)'), sv.el);
        sv.render();
      } }, 'ดูเฉลย');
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
      actions.append(checkBtn, hintBtn, tblBtn, resetBtn);
      main().append(header(level), h('ol', { class: 'tasks' }, (level.tasks || []).map((t) => h('li', null, t))), view.el, panel, actions, hintBox, feedback, tableBox, solBox);
    } else {
      lintBox = h('div', { class: 'lintbox' });
      actions.append(tblBtn, resetBtn);
      main().append(header(level), h('div', { class: 'warnbox', html: level.warn }), view.el, panel, actions, lintBox, tableBox);
    }
    view.render(); drawPanel();
    if (sandbox) drawLint();
  }

  /* ---- home ---- */
  function viewHome() {
    main().append(
      h('div', { class: 'home' },
        h('h1', null, 'ER Quest 🎮'),
        h('p', { class: 'lead' }, 'ฝึกวาด ER Diagram แบบ Chen (สี่เหลี่ยม / วงรี / ข้าวหลามตัด) ทีละด่าน — จากอ่านภาพ ไปจนสร้างเองได้ทั้งหมด'),
        h('ol', { class: 'steps' },
          h('li', null, h('b', null, 'อ่าน'), ' สัญลักษณ์ให้ครบ: Entity, Attribute, Key, Relationship, Cardinality, Weak, เส้นคู่, Role (ด่าน 0–5)'),
          h('li', null, h('b', null, 'สร้าง'), ' ทีละขั้นพร้อมตัวช่วย: Entity → Attribute → Relationship → M:N → Weak (ด่าน 6–10, 12)'),
          h('li', null, h('b', null, 'ตรวจ'), ' หาข้อผิดของคนอื่น (ด่าน 11)'),
          h('li', null, h('b', null, 'ทำเอง'), ' จากโจทย์ที่ไม่มีตัวช่วย (ด่าน 13) และกระดานซ้อม (ด่าน 14)')),
        h('div', { class: 'warnbox', html: '<b>ข้อควรรู้:</b> เกมนี้เป็นเครื่องมือฝึกที่ตรวจตามกฎ (ไม่ใช่ AI) และใช้เรื่องสมมติทั้งหมด ไม่เกี่ยวกับหัวข้อ Term Project ของใคร หัวข้อและแผนภาพของงานจริงต้องคิดและ <b>วาดด้วยมือ</b> เอง ปุ่ม "ดูเป็นตาราง" ช่วยให้เห็นว่า ER แปลงเป็นตาราง (PK/FK) ได้อย่างไร' }),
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
