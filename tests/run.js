/* รัน: node tests/run.js */
const assert = require('assert');
const M = require('../js/model.js');
const CH = require('../js/chen.js');
const LV = require('../js/levels.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
const ent = (b, n) => b.entities.find((e) => e.name === n);
const errs = (b) => M.lint(b).filter((x) => x.sev === 'error').map((x) => x.msg);

console.log('1) เฉลยของทุกด่านสร้างต้องผ่านตัวตรวจของตัวเอง');
LV.LEVELS.filter((l) => l.spec).forEach((l) => {
  t(l.id + ' ' + l.title, () => {
    const b = M.boardFromSpec(l.spec);
    const bad = M.checkSpec(b, l.spec).items.filter((i) => !i.ok).map((i) => i.msg);
    assert.deepStrictEqual(bad, []);
    assert.deepStrictEqual(errs(b), []);
  });
  t(l.id + ' กระดานว่างไม่ผ่าน', () => assert.strictEqual(M.checkSpec(M.newBoard(), l.spec).pass, false));
});

console.log('2) กรณีผิดที่ต้องถูกจับ');
t('L6: ใส่ "อายุ" แบบธรรมดาต้องไม่ผ่าน แต่แบบ derived ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_ANIMAL);
  const a = M.addAttr(b.entities[0], 'อายุ');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_ANIMAL).pass, false);
  a.kind = 'derived';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_ANIMAL).pass, true);
});
t('L6: ไม่เลือก Key ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_ANIMAL);
  b.entities[0].attrs[0].pk = false;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_ANIMAL).pass, false);
});
t('L7: cardinality กลับด้านต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  const r = b.rels[0]; r.ea = 'N'; r.eb = '1';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, false);
});
t('L7: ความสัมพันธ์ไม่มีชื่อต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  b.rels[0].name = '';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, false);
});
t('L7: สลับทิศ a/b ของเส้น (ความหมายเดิม) ต้องยังผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  const r = b.rels[0];
  [r.a, r.b] = [r.b, r.a]; [r.ea, r.eb] = [r.eb, r.ea];
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, true);
});
t('L7: เบอร์โทรเป็นแบบธรรมดา (ควรเป็นหลายค่า) ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  ent(b, 'Owner').attrs.find((a) => a.name === 'เบอร์โทร').kind = 'simple';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, false);
});
t('L8: ปริมาณไปอยู่ที่ Ingredient แทนข้าวหลามตัด ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  b.rels[0].attrs = [];
  M.addAttr(ent(b, 'Ingredient'), 'ปริมาณที่ใช้ต่อแก้ว');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CAFE).pass, false);
});
t('L8: ติ๊ก Associative Entity แล้วยังต้องผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  b.rels[0].assoc = true;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CAFE).pass, true);
});
t('L9: Shelf ไม่เป็น Weak ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_LIBRARY);
  ent(b, 'Shelf').weak = false;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_LIBRARY).pass, false);
});
t('L9: ไม่ติ๊ก identifying ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_LIBRARY);
  b.rels[0].identifying = false;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_LIBRARY).pass, false);
});
t('L9: ลืมเส้นคู่ที่ฝั่ง Shelf ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_LIBRARY);
  b.rels[0].tb = false;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_LIBRARY).pass, false);
});
t('L10: ไม่ใส่ Role ต้องไม่ผ่าน และ lint เตือน', () => {
  const b = M.boardFromSpec(LV.SPEC_EMP);
  b.rels[0].ra = ''; b.rels[0].rb = '';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_EMP).pass, false);
  assert.ok(errs(b).some((m) => m.includes('บทบาท')));
});
t('L10: กลับด้านบทบาท (ลูกน้องเป็นปลาย a) ต้องยังผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_EMP);
  const r = b.rels[0]; r.ea = 'N'; r.eb = '1'; r.ra = 'Supervisee'; r.rb = 'Supervisor';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_EMP).pass, true);
});
t('L12: ลากเส้น Vendor–Customer แปลก ๆ ไม่ทำให้พัง (ยังผ่านถ้าครบ)', () => {
  const b = M.boardFromSpec(LV.SPEC_MARKET);
  M.addRel(b, ent(b, 'Vendor').id, ent(b, 'Customer').id, '1', 'N', 'รู้จัก');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_MARKET).pass, true);
});
t('L12: ค่าเช่าไปอยู่ที่ Vendor ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_MARKET);
  M.addAttr(ent(b, 'Vendor'), 'ค่าเช่า');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_MARKET).pass, false);
});
t('L13: ตั้งชื่อ Entity ภาษาไทยก็ต้อง match (alias)', () => {
  const b = M.boardFromSpec(LV.SPEC_FEST);
  ent(b, 'Stage').name = 'เวที';
  assert.deepStrictEqual(M.checkSpec(b, LV.SPEC_FEST).items.filter((i) => !i.ok), []);
});
t('L13: ลืมข้อมูลของ M:N 1 จุด ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_FEST);
  const r = M.relBetween(b, ent(b, 'Ticket').id, ent(b, 'Performance').id);
  r.attrs = [];
  assert.strictEqual(M.checkSpec(b, LV.SPEC_FEST).pass, false);
});
t('L13: ศิลปิน–เวที ลากตรง ๆ ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_FEST);
  M.addRel(b, ent(b, 'Artist').id, ent(b, 'Stage').id, 'N', 'N', 'แสดงบน');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_FEST).pass, false);
});

console.log('3) lint / กฎความถูกต้อง');
t('Weak ที่ไม่มี identifying relationship ต้องเป็น error', () => {
  const b = M.newBoard();
  const w = M.addEntity(b, 'Child', '', 200, 200, null, true);
  M.addAttr(w, 'No', false, 'simple', [], true);
  assert.ok(errs(b).some((m) => m.includes('Weak')));
});
t('Key ที่เป็นแบบหลายค่า/คำนวณได้ ต้องเป็น error', () => {
  const b = M.newBoard();
  const e = M.addEntity(b, 'X'); M.addAttr(e, 'k', true, 'multi');
  assert.ok(errs(b).some((m) => m.includes('Key ห้าม')));
});
t('identifying ที่ไม่มี weak ต้องเป็น error', () => {
  const b = M.newBoard();
  const a = M.addEntity(b, 'A'), c = M.addEntity(b, 'C'); M.addAttr(a, 'id', true); M.addAttr(c, 'id', true);
  M.addRel(b, a.id, c.id, '1', 'N', 'มี', null, { identifying: true });
  assert.ok(errs(b).some((m) => m.includes('Identifying')));
});
t('ชื่อ Entity ซ้ำ / ไม่ตั้งชื่อความสัมพันธ์ ถูกจับ', () => {
  const b = M.newBoard();
  const a = M.addEntity(b, 'A'), c = M.addEntity(b, 'a');
  M.addAttr(a, 'id', true); M.addAttr(c, 'id', true);
  M.addRel(b, a.id, c.id, '1', 'N', '');
  const e = errs(b).join('|');
  assert.ok(e.includes('ซ้ำ') && e.includes('ชื่อ Relationship'));
});

console.log('4) แปลง ER → ตาราง (FK/PK)');
const tbl = (b, n) => M.tables(b).find((x) => x.name === n);
t('1:N: FK อยู่ฝั่ง N', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  assert.ok(tbl(b, 'Pet').cols.some((c) => c.fk && c.name === 'OwnerID'));
  assert.ok(!tbl(b, 'Owner').cols.some((c) => c.fk));
});
t('N:1 (วาดกลับทิศ): FK อยู่ฝั่ง N เช่นกัน', () => {
  const b = M.newBoard();
  const m = M.addEntity(b, 'Many'), o = M.addEntity(b, 'One'); M.addAttr(m, 'id', true); M.addAttr(o, 'oid', true);
  M.addRel(b, m.id, o.id, 'N', '1', 'อยู่ใน');
  assert.ok(tbl(b, 'Many').cols.some((c) => c.fk && c.name === 'oid'));
});
t('M:N: เกิดตารางคั่นกลางที่มี PK ร่วม + ข้อมูลของคู่', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  const j = M.tables(b).find((x) => x.junction);
  assert.ok(j && j.cols.filter((c) => c.pk && c.fk).length === 2 && j.cols.some((c) => c.name === 'ปริมาณที่ใช้ต่อแก้ว'));
});
t('Weak: PK ของ Shelf = FK ของ Branch + ShelfNo', () => {
  const b = M.boardFromSpec(LV.SPEC_LIBRARY);
  const s = tbl(b, 'Shelf');
  assert.deepStrictEqual(s.cols.filter((c) => c.pk).map((c) => c.name).sort(), ['BranchID', 'ShelfNo']);
});
t('หลายค่า → ตารางแยก, derived ไม่ถูกเก็บ, composite → แตกเป็นส่วนย่อย', () => {
  const b = M.boardFromSpec(LV.SPEC_EMP);
  M.addAttr(ent(b, 'Employee'), 'อายุ', false, 'derived');
  const names = M.tables(b).map((x) => x.name);
  assert.ok(names.includes('Employee_เบอร์โทร'));
  const e = tbl(b, 'Employee');
  assert.ok(e.cols.some((c) => c.name === 'ชื่อ') && e.cols.some((c) => c.name === 'นามสกุล'));
  assert.ok(!e.cols.some((c) => c.name === 'อายุ'));
});
t('Recursive: FK ชี้กลับตัวเองและตั้งชื่อตาม Role', () => {
  const b = M.boardFromSpec(LV.SPEC_EMP);
  assert.ok(tbl(b, 'Employee').cols.some((c) => c.fk && c.name.includes('Supervisor')));
});
t('1:1: FK อยู่ฝั่งที่มีส่วนร่วมทั้งหมด', () => {
  const b = M.newBoard();
  const a = M.addEntity(b, 'A'), c = M.addEntity(b, 'C'); M.addAttr(a, 'aid', true); M.addAttr(c, 'cid', true);
  M.addRel(b, a.id, c.id, '1', '1', 'ถือ', null, { ta: true });
  assert.ok(tbl(b, 'A').cols.some((x) => x.fk));
});

console.log('5) ด่านจับผิด');
t('key ของเฉลยชี้ไปยังของที่มีอยู่จริง', () => {
  const b = LV.bugBoard();
  for (const e of LV.BUG_ERRORS) {
    const [k, id, i] = e.key.split(':');
    if (k === 'e') assert.ok(M.byId(b, id), e.key);
    if (k === 'r') assert.ok(b.rels.find((r) => r.id === id), e.key);
    if (k === 'a') assert.ok(M.byId(b, id).attrs[+i], e.key);
  }
  assert.strictEqual(LV.BUG_ERRORS.length, 6);
  assert.ok(errs(b).some((m) => m.includes('Coach') && m.includes('Key')));
});
t('learn boards ไม่มี error จาก lint', () => {
  assert.deepStrictEqual(errs(LV.learnBoard1()), []);
  assert.deepStrictEqual(errs(LV.learnBoard2()), []);
});

console.log('6) ตัววาด Chen (SVG)');
const all = [['learn1', LV.learnBoard1()], ['learn2', LV.learnBoard2()], ['bug', LV.bugBoard()]].concat(LV.LEVELS.filter((l) => l.spec).map((l) => [l.id, M.boardFromSpec(l.spec)]));
all.forEach(([n, b]) => t('render ' + n + ' ไม่มี NaN/undefined', () => {
  for (const fixed of [true, false]) {
    const svg = CH.render(b, { fixed: fixed });
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'));
    assert.ok(!/NaN|undefined|Infinity/.test(svg), 'พบค่าผิดปกติใน SVG');
  }
}));
t('สัญลักษณ์ครบ (learn2): weak, identifying, total, role, multi, derived, composite', () => {
  const svg = CH.render(LV.learnBoard2());
  for (const k of ['data-kind="weak"', 'data-kind="identifying"', 'data-kind="total"', 'data-kind="role"', 'data-kind="multi"', 'data-kind="derived"', 'data-kind="composite"', 'data-kind="key"', 'data-kind="partial"', 'data-kind="part"'])
    assert.ok(svg.includes(k), 'ขาด ' + k);
});
t('สัญลักษณ์ learn1: card, relattr, rel, entity, key, attr', () => {
  const svg = CH.render(LV.learnBoard1());
  for (const k of ['data-kind="card"', 'data-kind="relattr"', 'data-kind="rel"', 'data-kind="entity"', 'data-kind="key"', 'data-kind="attr"'])
    assert.ok(svg.includes(k), 'ขาด ' + k);
});
t('M:N แสดงป้าย M และ N', () => {
  const svg = CH.render(M.boardFromSpec(LV.SPEC_CAFE));
  assert.ok(/>M<\/text>/.test(svg) && /cardlab[^>]*>N<\/text>/.test(svg));
});
t('Associative แสดงกล่องซ้อน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE); b.rels[0].assoc = true;
  assert.ok(CH.render(b).includes('class="assoc"'));
});
t('กระดานว่าง', () => assert.ok(CH.render(M.newBoard()).includes('<svg')));

console.log('7) stats ของ Term Project checklist');
t('SPEC_FEST: entities=6 rels=5 mn=3', () => {
  const s = M.stats(M.boardFromSpec(LV.SPEC_FEST));
  assert.strictEqual(s.entities, 6); assert.strictEqual(s.rels, 5); assert.strictEqual(s.mn, 3);
  assert.ok(s.allHavePk && s.allNamed);
});

console.log('\n' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
process.exit(fail ? 1 : 0);
