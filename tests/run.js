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

console.log('1) เฉลยของทุกด่านสร้างต้องผ่านตัวตรวจของตัวเอง');
LV.LEVELS.filter((l) => l.spec).forEach((l) => {
  t(l.id + ' ' + l.title, () => {
    const b = M.boardFromSpec(l.spec);
    const r = M.checkSpec(b, l.spec);
    const bad = r.items.filter((i) => !i.ok).map((i) => i.msg);
    assert.deepStrictEqual(bad, []);
    assert.deepStrictEqual(M.lint(b).filter((x) => x.sev === 'error'), []);
  });
});

console.log('2) กระดานเปล่า / ผิดต้องไม่ผ่าน');
LV.LEVELS.filter((l) => l.spec).forEach((l) => {
  t(l.id + ' กระดานว่างไม่ผ่าน', () => assert.strictEqual(M.checkSpec(M.newBoard(), l.spec).pass, false));
});

console.log('3) กรณีผิดที่ต้องถูกจับ');
t('L3: ใส่ "อายุ" ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_ANIMAL);
  M.addAttr(b.entities[0], 'อายุ');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_ANIMAL).pass, false);
});
t('L3: ไม่เลือก PK ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_ANIMAL);
  b.entities[0].attrs[0].pk = false;
  assert.strictEqual(M.checkSpec(b, LV.SPEC_ANIMAL).pass, false);
});
t('L5: cardinality กลับด้านต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  const r = b.rels[0]; r.ea = 'N'; r.eb = '1';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, false);
});
t('L5: เส้นไม่มีชื่อต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  b.rels[0].name = '';
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, false);
});
t('L5: กลับทิศเส้น (a/b สลับ) แต่ความหมายเดิมต้องยังผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  const r = b.rels[0];
  [r.a, r.b] = [r.b, r.a]; [r.ea, r.eb] = [r.eb, r.ea];
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CLINIC).pass, true);
});
t('L6: M:N ตรง ๆ ต้องไม่ผ่าน และ lint เตือน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  const menu = b.entities.find((e) => e.name === 'Menu'), ing = b.entities.find((e) => e.name === 'Ingredient');
  M.addRel(b, menu.id, ing.id, 'N', 'N', 'ใช้');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CAFE).pass, false);
  assert.ok(M.lint(b).some((x) => x.msg.includes('Associative')));
});
t('L6: Recipe ใช้ PK ของตัวเอง (RecipeID) แทน PK ร่วม ก็ต้องผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  const rec = b.entities.find((e) => e.name === 'Recipe');
  rec.fkPk = {}; M.addAttr(rec, 'RecipeID', true);
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CAFE).pass, true);
});
t('L6: ไม่ติด PK ร่วมและไม่มี PK ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_CAFE);
  const rec = b.entities.find((e) => e.name === 'Recipe');
  rec.fkPk = {};
  assert.strictEqual(M.checkSpec(b, LV.SPEC_CAFE).pass, false);
});
t('FK ไปอยู่ฝั่ง "หลาย" (1:N)', () => {
  const b = M.boardFromSpec(LV.SPEC_CLINIC);
  const owner = b.entities.find((e) => e.name === 'Owner'), pet = b.entities.find((e) => e.name === 'Pet');
  assert.strictEqual(M.derivedFks(b, pet).length, 1);
  assert.strictEqual(M.derivedFks(b, owner).length, 0);
});
t('FK ไปอยู่ฝั่งถูกเมื่อวาดเส้นกลับทิศ (N:1)', () => {
  const b = M.newBoard();
  const a = M.addEntity(b, 'Many'), o = M.addEntity(b, 'One');
  M.addAttr(a, 'id', true); M.addAttr(o, 'id', true);
  M.addRel(b, a.id, o.id, 'N', '1', 'อยู่ใน');
  assert.strictEqual(M.derivedFks(b, a).length, 1);
  assert.strictEqual(M.derivedFks(b, o).length, 0);
});
t('L9: Entity ที่ตั้งชื่อไทยก็ต้อง match (alias)', () => {
  const spec = LV.SPEC_FEST;
  const b = M.boardFromSpec(spec);
  const st = b.entities.find((e) => e.name === 'Stage'); st.name = 'เวที';
  const r = M.checkSpec(b, spec);
  assert.deepStrictEqual(r.items.filter((i) => !i.ok), []);
});
t('L9: ลืมตารางคั่นกลาง 1 จุด ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_FEST);
  const sh = b.entities.find((e) => e.name === 'Shift');
  M.removeEntity(b, sh.id);
  assert.strictEqual(M.checkSpec(b, LV.SPEC_FEST).pass, false);
});
t('L9: ศิลปิน–รอบ ลากตรง ๆ ต้องไม่ผ่าน', () => {
  const b = M.boardFromSpec(LV.SPEC_FEST);
  const a = b.entities.find((e) => e.name === 'Artist'), p = b.entities.find((e) => e.name === 'Performance');
  M.addRel(b, a.id, p.id, 'N', 'N', 'แสดง');
  assert.strictEqual(M.checkSpec(b, LV.SPEC_FEST).pass, false);
});

console.log('4) ด่านจับผิด: ทุก key ที่เฉลยต้องชี้ไปยังของที่มีอยู่จริง');
t('bug keys valid และ lint จับได้ครบจุดที่เป็นกฎโครงสร้าง', () => {
  const b = LV.bugBoard();
  for (const e of LV.BUG_ERRORS) {
    const [k, id, i] = e.key.split(':');
    if (k === 'e') assert.ok(M.byId(b, id), e.key);
    if (k === 'r') assert.ok(b.rels.find((r) => r.id === id), e.key);
    if (k === 'a') assert.ok(M.byId(b, id).attrs[+i], e.key);
  }
  const L = M.lint(b).filter((x) => x.sev === 'error').map((x) => x.msg).join('|');
  assert.ok(L.includes('Coach') && L.includes('Primary Key'));
  assert.ok(L.includes('Associative'));
  assert.ok(L.includes('ชื่อ Relationship'));
});

console.log('5) ด่านอ่านภาพ + Chen view');
t('demo board ไม่มี error จาก lint', () => {
  assert.deepStrictEqual(M.lint(LV.demoBoard()).filter((x) => x.sev === 'error'), []);
});
LV.LEVELS.filter((l) => l.spec).forEach((l) => {
  t('Chen render ' + l.id, () => {
    const b0 = M.boardFromSpec(l.spec); const svg = CH.render(b0);
    assert.ok(svg.startsWith('<svg') && (!b0.rels.length || svg.includes('<polygon')) && svg.includes('</svg>'));
    assert.ok(!/NaN|undefined/.test(svg), 'พบ NaN/undefined ใน SVG');
  });
});
t('Chen render กระดานว่าง', () => assert.ok(CH.render(M.newBoard()).includes('<svg')));

console.log('6) stats ของ Term Project checklist');
t('SPEC_FEST: entities=9 junctions=3', () => {
  const s = M.stats(M.boardFromSpec(LV.SPEC_FEST));
  assert.strictEqual(s.entities, 9);
  assert.strictEqual(s.junctions, 3);
  assert.strictEqual(s.directMN, 0);
  assert.ok(s.allHavePk && s.allNamed);
});

console.log('\n' + pass + ' ผ่าน, ' + fail + ' ไม่ผ่าน');
process.exit(fail ? 1 : 0);
