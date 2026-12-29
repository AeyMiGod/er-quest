/* ER Quest — model.js (v2: แบบ Chen)
 * ตรรกะล้วน ไม่ผูกกับ DOM ใช้ได้ทั้งในเบราว์เซอร์และ node
 *
 * Entity   : { id, name, th, x, y, weak, attrs: [Attr] }      x,y = จุดกึ่งกลางกล่อง (px)
 * Attr     : { name, pk, partial, kind: simple|composite|multi|derived, parts: [] }
 * Rel      : { id, name, a, b, ea, eb, ta, tb, ra, rb, attrs: [{name}], identifying, assoc, dx, dy }
 *   ea = จำนวน A ต่อ B 1 รายการ (ป้ายที่ปลาย A), eb = จำนวน B ต่อ A 1 รายการ (ป้ายที่ปลาย B)
 *   ta/tb = เส้นคู่ (ต้องมีส่วนร่วมเสมอ), ra/rb = บทบาท (ใช้กับความสัมพันธ์ที่เชื่อมกับตัวเอง)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ERM = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  let seq = 1;
  const uid = (p) => (p || 'i') + (seq++);
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[\s_\-().·:,/]/g, '');
  const KIND_TH = {
    simple: 'ธรรมดา',
    composite: 'ประกอบ (composite)',
    multi: 'หลายค่า (multivalued)',
    derived: 'คำนวณได้ (derived)',
  };
  const many = (c) => c === 'N' || c === 'M';

  /* ---------- board ---------- */
  const newBoard = () => ({ entities: [], rels: [] });
  const byId = (b, id) => b.entities.find((e) => e.id === id);

  function addEntity(b, name, th, x, y, id, weak) {
    const e = { id: id || uid('e'), name: name, th: th || '', x: x == null ? 170 : x, y: y == null ? 130 : y, weak: !!weak, attrs: [] };
    b.entities.push(e);
    return e;
  }
  function addAttr(e, name, pk, kind, parts, partial) {
    const a = { name: name, pk: !!pk, partial: !!partial, kind: kind || 'simple', parts: parts || [] };
    e.attrs.push(a);
    return a;
  }
  function addRel(b, a, bb, ea, eb, name, id, o) {
    const r = Object.assign(
      { id: id || uid('r'), name: name || '', a: a, b: bb, ea: ea, eb: eb, ta: false, tb: false, ra: '', rb: '', attrs: [], identifying: false, assoc: false, dx: 0, dy: 0 },
      o || {}
    );
    b.rels.push(r);
    return r;
  }
  function removeEntity(b, id) {
    b.entities = b.entities.filter((e) => e.id !== id);
    b.rels = b.rels.filter((r) => r.a !== id && r.b !== id);
  }
  function removeRel(b, id) {
    b.rels = b.rels.filter((r) => r.id !== id);
  }
  function relBetween(b, x, y) {
    return b.rels.find((r) => (r.a === x && r.b === y) || (r.a === y && r.b === x));
  }
  const kindOf = (r) =>
    !many(r.ea) && !many(r.eb) ? '1:1' : !many(r.ea) && many(r.eb) ? '1:N' : many(r.ea) && !many(r.eb) ? 'N:1' : 'M:N';

  const pkName = (e) => {
    const a = e.attrs.find((x) => x.pk) || e.attrs.find((x) => x.partial);
    return a ? a.name : 'id';
  };

  /* ---------- FK ที่เกิดจากการแปลง ER → ตาราง ---------- */
  function fkPlan(r) {
    const k = kindOf(r);
    if (k === '1:N') return { fk: r.b, ref: r.a, refRole: r.ra };
    if (k === 'N:1') return { fk: r.a, ref: r.b, refRole: r.rb };
    if (k === '1:1') return r.ta && !r.tb ? { fk: r.a, ref: r.b, refRole: r.rb } : { fk: r.b, ref: r.a, refRole: r.ra };
    return null;
  }
  function derivedFks(b, e) {
    const out = [];
    for (const r of b.rels) {
      const p = fkPlan(r);
      if (!p || p.fk !== e.id) continue;
      const re = byId(b, p.ref);
      if (!re) continue;
      const self = r.a === r.b;
      out.push({
        relId: r.id, refId: p.ref, refName: re.name,
        col: self ? (p.refRole || 'Parent') + '_' + pkName(re) : pkName(re),
        ident: !!r.identifying,
      });
    }
    return out;
  }
  function ownerOf(b, e) {
    for (const r of b.rels) {
      if (!r.identifying || r.a === r.b) continue;
      if (r.a === e.id) return byId(b, r.b);
      if (r.b === e.id) return byId(b, r.a);
    }
    return null;
  }
  const hasPk = (b, e) =>
    e.weak
      ? e.attrs.some((a) => a.partial) && !!ownerOf(b, e)
      : e.attrs.some((a) => a.pk && a.kind !== 'multi' && a.kind !== 'derived');

  /* ---------- แปลงเป็นตาราง (relational schema) ---------- */
  function tables(b) {
    const out = [];
    for (const e of b.entities) {
      const cols = [], names = new Set(), extra = [];
      const add = (name, pk, fk) => {
        let n = name;
        while (names.has(n)) n += '_2';
        names.add(n);
        cols.push({ name: n, pk: !!pk, fk: !!fk });
      };
      const fks = derivedFks(b, e);
      fks.filter((f) => f.ident).forEach((f) => add(f.col, true, true));
      e.attrs.forEach((a) => {
        if (a.kind === 'derived') return;
        if (a.kind === 'multi') { extra.push(a); return; }
        if (a.kind === 'composite') { (a.parts || []).forEach((p) => add(p, false, false)); return; }
        add(a.name, e.weak ? a.partial : a.pk, false);
      });
      fks.filter((f) => !f.ident).forEach((f) => add(f.col, false, true));
      for (const r of b.rels) {
        const p = fkPlan(r);
        if (p && p.fk === e.id) (r.attrs || []).forEach((ra) => add(ra.name, false, false));
      }
      out.push({ name: e.name || '(ไม่มีชื่อ)', cols: cols });
      extra.forEach((a) =>
        out.push({ name: (e.name || '?') + '_' + a.name, cols: [{ name: pkName(e), pk: true, fk: true }, { name: a.name, pk: true, fk: false }] })
      );
    }
    for (const r of b.rels) {
      if (kindOf(r) !== 'M:N') continue;
      const A = byId(b, r.a), B = byId(b, r.b);
      if (!A || !B) continue;
      const cols = [], names = new Set();
      const add = (name, pk, fk) => {
        let n = name;
        while (names.has(n)) n += '_2';
        names.add(n);
        cols.push({ name: n, pk: !!pk, fk: !!fk });
      };
      add(pkName(A), true, true);
      add(pkName(B), true, true);
      (r.attrs || []).forEach((ra) => add(ra.name, false, false));
      out.push({ name: r.name || 'Relationship', cols: cols, junction: true });
    }
    return out;
  }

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
      if (!hasPk(b, e)) {
        push('error', e.weak ? label + ': Weak entity ต้องมี partial key และมี identifying relationship กับ owner' : label + ': ยังไม่มี Primary Key (attribute ที่ขีดเส้นใต้)', { ent: e.id });
      }
      if (e.attrs.length === 0) push('warn', label + ': ยังไม่มี attribute เลย', { ent: e.id });
      if (opts.requireTh && /[A-Za-z]/.test(e.name) && !e.th) push('warn', label + ': ชื่อภาษาอังกฤษต้องมีคำอธิบายภาษาไทย', { ent: e.id });
      for (const a of e.attrs) {
        if (a.pk && (a.kind === 'multi' || a.kind === 'derived')) push('error', label + '.' + a.name + ': Key ห้ามเป็น attribute หลายค่าหรือคำนวณได้', { ent: e.id });
        if (a.kind === 'composite' && !(a.parts && a.parts.length)) push('warn', label + '.' + a.name + ': attribute ประกอบ ควรระบุส่วนย่อย (เช่น ชื่อ + นามสกุล)', { ent: e.id });
        if (a.kind === 'simple' && (/[,;]/.test(a.name) || /หลาย|รายชื่อ|list/i.test(a.name)))
          push('warn', label + '.' + a.name + ': ดูเหมือนเก็บหลายค่าในช่องเดียว ควรเป็น attribute หลายค่า (วงรีซ้อน) หรือแยกเป็น Entity', { ent: e.id });
      }
      if (!e.weak && e.attrs.some((a) => a.partial)) push('warn', label + ': มี partial key แต่ไม่ได้เป็น Weak entity', { ent: e.id });
    }
    const pairs = {};
    for (const r of b.rels) {
      const A = byId(b, r.a), B = byId(b, r.b);
      if (!A || !B) continue;
      const lab = A.name + ' – ' + B.name;
      if (!String(r.name || '').trim()) push('error', lab + ': ยังไม่ได้ตั้งชื่อ Relationship', { rel: r.id });
      if (r.a === r.b && (!String(r.ra || '').trim() || !String(r.rb || '').trim()))
        push('error', lab + ': ความสัมพันธ์ที่เชื่อมกับตัวเองต้องระบุบทบาททั้งสองปลาย (เช่น Supervisor / Supervisee)', { rel: r.id });
      if (r.identifying) {
        if (!(A.weak || B.weak)) push('error', lab + ': Identifying relationship ต้องมี Weak entity ที่ปลายด้านใดด้านหนึ่ง', { rel: r.id });
        else if ((A.weak && !r.ta) || (B.weak && !r.tb)) push('warn', lab + ': Weak entity ต้องมีส่วนร่วมทั้งหมดใน identifying relationship (เส้นคู่)', { rel: r.id });
      }
      if (r.assoc && kindOf(r) !== 'M:N') push('warn', lab + ': Associative Entity ใช้กับความสัมพันธ์หลายต่อหลาย', { rel: r.id });
      if (r.a !== r.b) {
        const key = [r.a, r.b].sort().join('|');
        if (pairs[key]) push('warn', lab + ': มีความสัมพันธ์คู่นี้มากกว่า 1 อัน (ตั้งใจหรือไม่?)', { rel: r.id });
        pairs[key] = true;
      }
    }
    if (b.entities.length > 1) {
      for (const e of b.entities)
        if (!b.rels.some((r) => r.a === e.id || r.b === e.id)) push('warn', (e.name || '(ไม่มีชื่อ)') + ': ยังไม่เชื่อมกับ Entity ใดเลย', { ent: e.id });
    }
    return out;
  }

  function stats(b) {
    const mn = b.rels.filter((r) => kindOf(r) === 'M:N');
    return {
      entities: b.entities.length,
      rels: b.rels.length,
      mn: mn.length,
      assoc: mn.filter((r) => r.assoc).length,
      mnWithAttrs: mn.filter((r) => (r.attrs || []).length > 0).length,
      allHavePk: b.entities.every((e) => hasPk(b, e)),
      allNamed: b.rels.every((r) => String(r.name || '').trim()),
    };
  }

  /* ---------- checkSpec (ตรวจด่านที่มีเฉลย) ---------- */
  function matchEntities(b, spec) {
    const map = {}, used = new Set();
    const keys = Object.keys(spec.entities);
    const als = (k) => [k].concat(spec.entities[k].al || []).map(norm);
    for (const k of keys) {
      const e = b.entities.find((x) => !used.has(x.id) && als(k).indexOf(norm(x.name)) >= 0);
      if (e) { map[k] = e; used.add(e.id); }
    }
    if (spec.fuzzy) {
      for (const k of keys) {
        if (map[k]) continue;
        const e = b.entities.find((x) => !used.has(x.id) && als(k).some((a) => a.length >= 3 && norm(x.name).indexOf(a) >= 0));
        if (e) { map[k] = e; used.add(e.id); }
      }
    }
    return map;
  }
  function attrMatches(attr, group, fuzzy) {
    const n = norm(attr.name);
    return (group.al || [group.show]).some((a) => {
      const m = norm(a);
      return n === m || (fuzzy && m.length >= 3 && n.indexOf(m) >= 0);
    });
  }

  function checkAttrGroups(owner, label, list, groups, fuzzy, ok, bad) {
    for (const g of groups || []) {
      const found = list.find((a) => attrMatches(a, g, fuzzy));
      const nm = g.desc || g.show;
      if (!found) { bad(label + ': ยังขาดข้อมูล "' + nm + '"'); continue; }
      if (g.kind && (found.kind || 'simple') !== g.kind) { bad(label + ': "' + nm + '" ควรเป็น attribute แบบ ' + KIND_TH[g.kind]); continue; }
      if (g.kind === 'composite' && (found.parts || []).length < 2) { bad(label + ': "' + nm + '" เป็นแบบประกอบ ต้องระบุส่วนย่อยอย่างน้อย 2 ส่วน'); continue; }
      ok(label + ': มี ' + nm + (g.kind ? ' (' + KIND_TH[g.kind] + ')' : ''));
    }
  }

  function checkSpec(b, spec) {
    const items = [];
    const ok = (msg) => items.push({ ok: true, msg: msg });
    const bad = (msg) => items.push({ ok: false, msg: msg });
    const map = matchEntities(b, spec);
    const keys = Object.keys(spec.entities);

    for (const k of keys) {
      const def = spec.entities[k], e = map[k];
      if (!e) { bad('ยังไม่มี Entity สำหรับ "' + (def.desc || k) + '"'); continue; }
      ok('มี Entity: ' + e.name);
      if (def.weak && !e.weak) bad(e.name + ': ต้องเป็น Weak entity (กล่องสองชั้น) เพราะระบุตัวเองไม่ได้ ต้องอาศัย owner');
      else if (!def.weak && e.weak) bad(e.name + ': ไม่ควรเป็น Weak entity (มี key ของตัวเองได้)');
      else if (def.weak) ok(e.name + ': เป็น Weak entity');
      if (def.weak && def.partial && !e.attrs.some((a) => a.partial && attrMatches(a, { al: def.partial.al || [def.partial.show] }, spec.fuzzy)))
        bad(e.name + ': ยังไม่ได้ตั้ง partial key "' + def.partial.show + '" (ขีดเส้นใต้ประ)');
      if (hasPk(b, e)) ok(e.name + (e.weak ? ': มี partial key + owner (ระบุตัวตนได้)' : ': มี Primary Key'));
      else bad(e.weak ? e.name + ': Weak entity ต้องมี partial key และ identifying relationship กับ owner' : e.name + ': ยังไม่ได้เลือก Primary Key (กดปุ่ม 🔑 ที่ attribute)');
      checkAttrGroups(e, e.name, e.attrs, def.attrs, spec.fuzzy, ok, bad);
      if (def.minAttrs) {
        const non = e.attrs.filter((a) => !a.pk && !a.partial).length;
        if (non >= def.minAttrs) ok(e.name + ': มี attribute อย่างน้อย ' + def.minAttrs + ' ตัว (ไม่นับ key)');
        else bad(e.name + ': ควรมี attribute (ไม่นับ key) อย่างน้อย ' + def.minAttrs + ' ตัว');
      }
    }

    for (const sr of spec.rels || []) {
      const A = map[sr.a], B = map[sr.b];
      const nm = (spec.entities[sr.a].desc || sr.a) + ' – ' + (spec.entities[sr.b].desc || sr.b);
      if (!A || !B) { bad('ความสัมพันธ์ ' + nm + ': ยังตรวจไม่ได้ เพราะ Entity ยังไม่ครบ'); continue; }
      const r = relBetween(b, A.id, B.id);
      if (!r) { bad('ยังไม่มีความสัมพันธ์ (ข้าวหลามตัด) ระหว่าง ' + A.name + ' กับ ' + B.name); continue; }
      const self = A.id === B.id;
      const swapped = !self && r.a !== A.id;
      const ea = swapped ? r.eb : r.ea, eb = swapped ? r.ea : r.eb;
      const lab = self ? A.name + ' (เชื่อมกับตัวเอง)' : A.name + ' – ' + B.name;
      const norm1 = (c) => (many(c) ? 'N' : '1');
      const same = norm1(ea) === sr.ea && norm1(eb) === sr.eb;
      const rev = self && norm1(ea) === sr.eb && norm1(eb) === sr.ea;
      if (same || rev) {
        ok(lab + ': cardinality ถูกต้อง');
        if (String(r.name || '').trim()) ok(lab + ': ตั้งชื่อ Relationship แล้ว');
        else bad(lab + ': ยังไม่ได้ตั้งชื่อ Relationship');
      } else bad(lab + ': cardinality ยังไม่ถูก ลองถามสองทิศอีกครั้ง (A 1 รายการ ↔ B กี่รายการ และกลับกัน)');
      checkAttrGroups(r, lab + ' (ข้อมูลของความสัมพันธ์)', r.attrs || [], sr.attrs, spec.fuzzy, ok, bad);
      if (sr.total) {
        const ta = swapped ? r.tb : r.ta, tb = swapped ? r.ta : r.tb;
        if (sr.total.a != null) (!!ta === !!sr.total.a ? ok : bad)(lab + (sr.total.a ? ': ปลาย ' + A.name + ' ต้องเป็นเส้นคู่ (ต้องมีส่วนร่วมเสมอ)' : ': ปลาย ' + A.name + ' ไม่ควรเป็นเส้นคู่'));
        if (sr.total.b != null) (!!tb === !!sr.total.b ? ok : bad)(lab + (sr.total.b ? ': ปลาย ' + B.name + ' ต้องเป็นเส้นคู่ (ต้องมีส่วนร่วมเสมอ)' : ': ปลาย ' + B.name + ' ไม่ควรเป็นเส้นคู่'));
      }
      if (sr.identifying != null) (!!r.identifying === !!sr.identifying ? ok : bad)(lab + (sr.identifying ? ': ต้องเป็น Identifying relationship (ข้าวหลามตัดสองชั้น)' : ': ไม่ใช่ Identifying relationship'));
      if (sr.assoc) (r.assoc ? ok : bad)(lab + (r.assoc ? ': เป็น Associative Entity' : ': ยังไม่ได้ทำเป็น Associative Entity'));
      if (sr.roles) {
        if (String(r.ra || '').trim() && String(r.rb || '').trim()) ok(lab + ': ระบุบทบาททั้งสองปลายแล้ว');
        else bad(lab + ': ต้องระบุบทบาทของทั้งสองปลาย (เช่น Supervisor / Supervisee)');
      }
    }

    for (const fr of spec.forbidRels || []) {
      const A = map[fr.a], B = map[fr.b];
      if (A && B && relBetween(b, A.id, B.id)) bad(fr.msg);
    }
    for (const fa of spec.forbidAttrs || []) {
      const targets = fa.ent === '*' ? b.entities : map[fa.ent] ? [map[fa.ent]] : [];
      for (const e of targets)
        if (e.attrs.some((a) => attrMatches(a, fa, spec.fuzzy) && !(fa.unlessKind && a.kind === fa.unlessKind))) bad(e.name + ': ' + fa.msg);
    }
    if (spec.minEntities) (b.entities.length >= spec.minEntities ? ok : bad)(b.entities.length >= spec.minEntities ? 'มี Entity อย่างน้อย ' + spec.minEntities + ' ตัว' : 'ต้องมี Entity อย่างน้อย ' + spec.minEntities + ' ตัว (ตอนนี้มี ' + b.entities.length + ')');
    if (spec.minRels) (b.rels.length >= spec.minRels ? ok : bad)(b.rels.length >= spec.minRels ? 'มี Relationship อย่างน้อย ' + spec.minRels + ' อัน' : 'ต้องมี Relationship อย่างน้อย ' + spec.minRels + ' อัน (ตอนนี้มี ' + b.rels.length + ')');
    for (const l of lint(b)) if (l.sev === 'error') bad(l.msg);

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
    const addG = (e, g) => addAttr(e, g.show, false, g.kind || 'simple', g.kind === 'composite' ? g.parts || ['ส่วนที่ 1', 'ส่วนที่ 2'] : []);
    Object.keys(spec.entities).forEach((k) => {
      const d = spec.entities[k];
      const e = addEntity(b, k, d.th || '', d.x, d.y, 'sol_' + k, d.weak);
      map[k] = e;
      if (d.pk && d.pk.show) addAttr(e, d.pk.show, true);
      if (d.partial) addAttr(e, d.partial.show, false, 'simple', [], true);
      (d.attrs || []).forEach((g) => addG(e, g));
      (d.sample || []).forEach((n) => addAttr(e, n, false));
    });
    (spec.rels || []).forEach((sr, i) => {
      const r = addRel(b, map[sr.a].id, map[sr.b].id, sr.ea, sr.eb, sr.name || 'มี', 'sol_r' + i, {
        ta: !!(sr.total && sr.total.a), tb: !!(sr.total && sr.total.b),
        ra: sr.ra || '', rb: sr.rb || '', identifying: !!sr.identifying, assoc: !!sr.assoc,
      });
      (sr.attrs || []).forEach((g) => r.attrs.push({ name: g.show }));
    });
    return b;
  }

  return {
    uid, norm, KIND_TH, newBoard, byId, addEntity, addAttr, addRel, removeEntity, removeRel,
    relBetween, kindOf, pkName, fkPlan, derivedFks, ownerOf, hasPk, tables, lint, stats,
    checkSpec, boardFromSpec, matchEntities,
  };
});
