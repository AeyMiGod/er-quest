/* ER Quest — model.js
 * ตรรกะล้วน (ไม่ผูกกับ DOM) ใช้ได้ทั้งในเบราว์เซอร์และ node (สำหรับเทสต์)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ERM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  let seq = 1;
  const uid = (p) => (p || 'i') + (seq++);
  const norm = (s) =>
    String(s == null ? '' : s).toLowerCase().replace(/[\s_\-().·:,/]/g, '');

  /* ---------- board ---------- */
  const newBoard = () => ({ entities: [], rels: [] });
  const byId = (b, id) => b.entities.find((e) => e.id === id);

  function addEntity(b, name, th, x, y, id) {
    const e = {
      id: id || uid('e'),
      name: name,
      th: th || '',
      x: x == null ? 40 : x,
      y: y == null ? 40 : y,
      attrs: [],
      fkPk: {},
    };
    b.entities.push(e);
    return e;
  }
  function addAttr(e, name, pk) {
    e.attrs.push({ name: name, pk: !!pk });
  }
  function addRel(b, a, bb, ea, eb, name, id) {
    const r = { id: id || uid('r'), a: a, b: bb, ea: ea, eb: eb, name: name || '' };
    b.rels.push(r);
    return r;
  }
  function removeEntity(b, id) {
    b.entities = b.entities.filter((e) => e.id !== id);
    b.rels = b.rels.filter((r) => r.a !== id && r.b !== id);
  }
  function removeRel(b, id) {
    b.rels = b.rels.filter((r) => r.id !== id);
    b.entities.forEach((e) => delete e.fkPk[id]);
  }
  function relBetween(b, x, y) {
    return b.rels.find((r) => (r.a === x && r.b === y) || (r.a === y && r.b === x));
  }

  /* ea = จำนวน A ต่อ B 1 รายการ (ป้ายที่ปลาย A)
   * eb = จำนวน B ต่อ A 1 รายการ (ป้ายที่ปลาย B)
   * 1:N  => A หนึ่งรายการมี B ได้หลายรายการ => FK อยู่ที่ B */
  const kindOf = (r) =>
    r.ea === '1' && r.eb === '1'
      ? '1:1'
      : r.ea === '1' && r.eb === 'N'
      ? '1:N'
      : r.ea === 'N' && r.eb === '1'
      ? 'N:1'
      : 'M:N';

  const pkName = (e) => (e.attrs.find((a) => a.pk) || {}).name || 'id';

  /* FK ที่ "เกิดขึ้นเอง" จากเส้นความสัมพันธ์ (ไม่ได้อยู่ใน attrs) */
  function derivedFks(b, e) {
    const out = [];
    for (const r of b.rels) {
      const k = kindOf(r);
      let ref = null;
      if ((k === '1:N' || k === '1:1') && r.b === e.id) ref = r.a;
      else if (k === 'N:1' && r.a === e.id) ref = r.b;
      if (ref) {
        const re = byId(b, ref);
        if (re) out.push({ relId: r.id, refId: ref, refName: re.name, col: pkName(re) });
      }
    }
    return out;
  }
  const hasPk = (b, e) =>
    e.attrs.some((a) => a.pk) || derivedFks(b, e).some((f) => e.fkPk[f.relId]);
  const isJunction = (b, e) => derivedFks(b, e).length >= 2;

  /* ---------- lint (กฎทั่วไป ใช้ได้กับทุกโจทย์) ---------- */
  function lint(b, opts) {
    opts = opts || {};
    const out = [];
    const push = (sev, msg, extra) => out.push(Object.assign({ sev: sev, msg: msg }, extra || {}));
    const seen = {};
    for (const e of b.entities) {
      const label = e.name || '(ยังไม่มีชื่อ)';
      if (!e.name) push('error', 'มี Entity ที่ยังไม่ตั้งชื่อ', { ent: e.id });
      const n = norm(e.name);
      if (n && seen[n]) push('error', 'ชื่อ Entity ซ้ำกัน: ' + label, { ent: e.id });
      seen[n] = true;
      if (!hasPk(b, e)) push('error', label + ': ยังไม่มี Primary Key', { ent: e.id });
      if (e.attrs.length === 0 && derivedFks(b, e).length === 0)
        push('warn', label + ': ยังไม่มี attribute เลย', { ent: e.id });
      if (opts.requireTh && /[A-Za-z]/.test(e.name) && !e.th)
        push('warn', label + ': ชื่อภาษาอังกฤษต้องมีคำอธิบายภาษาไทย', { ent: e.id });
      for (const a of e.attrs) {
        if (/[,;]/.test(a.name) || /หลาย|list|รายชื่อ/i.test(a.name))
          push('warn', label + '.' + a.name + ': ดูเหมือนเก็บหลายค่าในช่องเดียว ควรแยกเป็น Entity', { ent: e.id });
      }
    }
    const pairs = {};
    for (const r of b.rels) {
      const A = byId(b, r.a), B = byId(b, r.b);
      if (!A || !B) continue;
      const lab = A.name + ' – ' + B.name;
      if (kindOf(r) === 'M:N')
        push('error', lab + ': เส้นหลายต่อหลายต้องมี Associative Entity คั่นกลาง', { rel: r.id });
      if (!String(r.name || '').trim())
        push('error', lab + ': ยังไม่ได้ตั้งชื่อ Relationship', { rel: r.id });
      const key = [r.a, r.b].sort().join('|');
      if (pairs[key]) push('warn', lab + ': มีเส้นเชื่อมคู่นี้มากกว่า 1 เส้น', { rel: r.id });
      pairs[key] = true;
    }
    if (b.entities.length > 1) {
      for (const e of b.entities) {
        if (!b.rels.some((r) => r.a === e.id || r.b === e.id))
          push('warn', (e.name || '(ไม่มีชื่อ)') + ': ยังไม่เชื่อมกับ Entity ใดเลย', { ent: e.id });
      }
    }
    return out;
  }

  function stats(b) {
    const junctions = b.entities.filter((e) => isJunction(b, e)).length;
    return {
      entities: b.entities.length,
      lines: b.rels.length,
      junctions: junctions,
      conceptualRels: b.rels.length - junctions, // นับ M:N เป็น 1 ความสัมพันธ์ (แต่ละ associative ใช้ 2 เส้น)
      allHavePk: b.entities.every((e) => hasPk(b, e)),
      allNamed: b.rels.every((r) => String(r.name || '').trim()),
      directMN: b.rels.filter((r) => kindOf(r) === 'M:N').length,
    };
  }

  /* ---------- checkSpec (ตรวจด่านที่มีเฉลย) ---------- */
  function matchEntities(b, spec) {
    const map = {};
    const used = new Set();
    const keys = Object.keys(spec.entities);
    const als = (k) => [k].concat(spec.entities[k].al || []).map(norm);
    for (const k of keys) {
      const e = b.entities.find((x) => !used.has(x.id) && als(k).indexOf(norm(x.name)) >= 0);
      if (e) { map[k] = e; used.add(e.id); }
    }
    if (spec.fuzzy) {
      for (const k of keys) {
        if (map[k]) continue;
        const e = b.entities.find(
          (x) => !used.has(x.id) && als(k).some((a) => a.length >= 3 && norm(x.name).indexOf(a) >= 0)
        );
        if (e) { map[k] = e; used.add(e.id); }
      }
    }
    return map;
  }
  function attrMatches(attr, group, fuzzy) {
    const n = norm(attr.name);
    return group.al.some((a) => {
      const m = norm(a);
      return n === m || (fuzzy && m.length >= 3 && n.indexOf(m) >= 0);
    });
  }

  function checkSpec(b, spec) {
    const items = [];
    const ok = (msg) => items.push({ ok: true, msg: msg });
    const bad = (msg) => items.push({ ok: false, msg: msg });
    const map = matchEntities(b, spec);
    const keys = Object.keys(spec.entities);

    for (const k of keys) {
      const def = spec.entities[k];
      const e = map[k];
      const nm = def.desc || k;
      if (!e) { bad('ยังไม่มี Entity สำหรับ "' + nm + '"'); continue; }
      ok('มี Entity: ' + e.name);
      if (hasPk(b, e)) ok(e.name + ': มี Primary Key');
      else bad(e.name + ': ยังไม่ได้เลือก Primary Key (กดไอคอนกุญแจ 🔑 หน้า attribute)');
      for (const g of def.attrs || []) {
        if (e.attrs.some((a) => attrMatches(a, g, spec.fuzzy))) ok(e.name + ': มี ' + (g.desc || g.show));
        else bad(e.name + ': ยังขาดข้อมูล "' + (g.desc || g.show) + '"');
      }
      if (def.minAttrs) {
        const non = e.attrs.filter((a) => !a.pk).length;
        if (non >= def.minAttrs) ok(e.name + ': มี attribute อย่างน้อย ' + def.minAttrs + ' ตัว (ไม่นับ key)');
        else bad(e.name + ': ควรมี attribute (ไม่นับ key) อย่างน้อย ' + def.minAttrs + ' ตัว');
      }
    }

    for (const sr of spec.rels || []) {
      const A = map[sr.a], B = map[sr.b];
      const nm = (spec.entities[sr.a].desc || sr.a) + ' – ' + (spec.entities[sr.b].desc || sr.b);
      if (!A || !B) { bad('ความสัมพันธ์ ' + nm + ': ยังตรวจไม่ได้ เพราะ Entity ยังไม่ครบ'); continue; }
      const r = relBetween(b, A.id, B.id);
      if (!r) { bad('ยังไม่มีเส้นความสัมพันธ์ระหว่าง ' + A.name + ' กับ ' + B.name); continue; }
      const swapped = r.a !== A.id;
      const ea = swapped ? r.eb : r.ea;
      const eb = swapped ? r.ea : r.eb;
      if (ea === sr.ea && eb === sr.eb) {
        if (String(r.name || '').trim()) ok(A.name + ' – ' + B.name + ': cardinality และชื่อถูกต้อง');
        else bad(A.name + ' – ' + B.name + ': cardinality ถูกแล้ว แต่ยังไม่ได้ตั้งชื่อ Relationship');
      } else {
        bad(A.name + ' – ' + B.name + ': cardinality ยังไม่ถูก ลองถามสองทิศอีกครั้ง (A 1 รายการ ↔ B กี่รายการ และกลับกัน)');
      }
    }

    for (const fr of spec.forbidRels || []) {
      const A = map[fr.a], B = map[fr.b];
      if (A && B && relBetween(b, A.id, B.id)) bad(fr.msg);
    }
    for (const fa of spec.forbidAttrs || []) {
      const targets = fa.ent === '*' ? b.entities : map[fa.ent] ? [map[fa.ent]] : [];
      for (const e of targets) {
        if (e.attrs.some((a) => attrMatches(a, fa, spec.fuzzy))) bad(e.name + ': ' + fa.msg);
      }
    }
    if (spec.requireJunctions) {
      const j = b.entities.filter((e) => isJunction(b, e)).length;
      if (j >= spec.requireJunctions) ok('มี Associative Entity อย่างน้อย ' + spec.requireJunctions + ' ตัว');
      else bad('ยังมี Associative Entity ไม่ครบ ต้องการอย่างน้อย ' + spec.requireJunctions + ' ตัว (ตอนนี้มี ' + j + ')');
    }
    if (spec.minEntities) {
      if (b.entities.length >= spec.minEntities) ok('มี Entity อย่างน้อย ' + spec.minEntities + ' ตัว');
      else bad('ต้องมี Entity อย่างน้อย ' + spec.minEntities + ' ตัว (ตอนนี้มี ' + b.entities.length + ')');
    }
    // lint errors ก็นับเป็นข้อผิด
    for (const l of lint(b)) if (l.sev === 'error') bad(l.msg);
    // ตัดซ้ำ
    const seen = new Set();
    const uniq = items.filter((i) => {
      const k = i.ok + i.msg;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return { items: uniq, pass: uniq.every((i) => i.ok) };
  }

  /* ---------- สร้างกระดานเฉลยจาก spec ---------- */
  function boardFromSpec(spec) {
    const b = newBoard();
    const map = {};
    Object.keys(spec.entities).forEach((k) => {
      const d = spec.entities[k];
      const e = addEntity(b, k, d.th || '', d.x, d.y, 'sol_' + k);
      map[k] = e;
      if (d.pk && d.pk.show) addAttr(e, d.pk.show, true);
      (d.attrs || []).forEach((g) => addAttr(e, g.show, false));
      (d.sample || []).forEach((n) => addAttr(e, n, false));
    });
    (spec.rels || []).forEach((r, i) =>
      addRel(b, map[r.a].id, map[r.b].id, r.ea, r.eb, r.name || r.show || 'มี', 'sol_r' + i)
    );
    Object.keys(spec.entities).forEach((k) => {
      const d = spec.entities[k];
      if (d.pk && d.pk.composite) derivedFks(b, map[k]).forEach((f) => (map[k].fkPk[f.relId] = true));
    });
    return b;
  }

  return {
    uid, norm, newBoard, byId, addEntity, addAttr, addRel, removeEntity, removeRel,
    relBetween, kindOf, pkName, derivedFks, hasPk, isJunction, lint, stats,
    checkSpec, boardFromSpec, matchEntities,
  };
});
