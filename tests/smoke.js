/* ทดสอบหน้าเว็บจริงด้วย Playwright: node tests/smoke.js */
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../index.html');
const out = process.env.SHOT_DIR || '/tmp';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push('console: ' + m.text()));
  page.on('dialog', (d) => d.accept());
  const ok = (c, m) => { if (!c) errs.push('FAIL: ' + m); else console.log('  ✓ ' + m); };
  const go = async (id) => { await page.goto(url + '#/' + id); await page.reload(); await page.waitForTimeout(150); };
  const ent = (n) => page.locator('g.ent', { has: page.locator('text.nm', { hasText: new RegExp('^' + n + '$') }) });
  const chip = (t) => page.locator('.chip', { hasText: new RegExp('^' + t) }).first();
  const passed = async () => (await page.locator('.result .ok', { hasText: 'ผ่าน' }).count()) === 1;

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());

  for (let i = 0; i <= 14; i++) {
    await go('L' + i);
    ok((await page.locator('#main .lv-head').count()) === 1, 'เปิดด่าน ' + i);
  }

  // L0 / L1: แตะให้ครบ
  await go('L0');
  for (const k of ['entity', 'attr', 'key', 'rel', 'card', 'relattr']) await page.locator('.chen [data-kind=' + k + ']').first().click({ force: true });
  ok((await page.locator('.pill.on').count()) === 6, 'L0 ครบ 6 ชนิด');
  await go('L1');
  await page.screenshot({ path: out + '/shot-L1-before.png' });
  for (const k of ['composite', 'multi', 'derived', 'weak', 'identifying', 'total', 'role']) await page.locator('.chen [data-kind=' + k + ']').first().click({ force: true });
  ok((await page.locator('.pill.on').count()) === 7, 'L1 ครบ 7 ชนิด');
  await page.locator('.board-wrap .chen').screenshot({ path: out + '/shot-L1.png' });

  // L6: สร้าง Entity แรก
  await go('L6');
  await chip('Animal').click();
  for (const a of ['AnimalID', 'ชื่อสัตว์', 'สายพันธุ์', 'วันเกิด']) await chip(a + '$').click();
  await page.locator('.keybtn').first().click();
  await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
  ok(await passed(), 'L6 สร้างแล้วผ่าน');

  // L7: เชื่อมเส้น + multi
  await go('L7');
  await chip('Owner').click();
  for (const a of ['OwnerID', 'ชื่อเจ้าของ', 'เบอร์โทร']) await chip(a + '$').click();
  await page.locator('.arow', { hasText: 'OwnerID' }).locator('.keybtn').click();
  await page.locator('.arow', { hasText: 'เบอร์โทร' }).locator('select').selectOption('multi');
  await chip('Pet').click();
  for (const a of ['PetID', 'ชื่อสัตว์', 'ชนิด', 'วันเกิด']) await chip(a + '$').click();
  await page.locator('.arow', { hasText: 'PetID' }).locator('.keybtn').click();
  await page.getByRole('button', { name: /เริ่มเชื่อม 2 Entity/ }).click();
  await ent('Owner').click(); await ent('Pet').click();
  const segs = page.locator('.modal .seg');
  await segs.nth(0).locator('button').nth(1).click();
  await segs.nth(1).locator('button').nth(0).click();
  await page.locator('.modal input[type=text]').fill('เลี้ยง');
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(150);
  ok((await page.locator('g.rel').count()) === 1, 'L7 มีข้าวหลามตัด 1 อัน');
  ok((await page.locator('.chen [data-kind=multi]').count()) >= 1, 'L7 เบอร์โทรเป็นวงรีซ้อน');
  await page.getByRole('button', { name: /ดูเป็นตาราง/ }).click();
  ok((await page.locator('.tbl', { hasText: 'Pet' }).locator('.tr.fk').count()) === 1, 'L7 ตาราง Pet มี FK');
  ok((await page.locator('.tbl .th', { hasText: 'Owner_เบอร์โทร' }).count()) === 1, 'L7 เบอร์โทรหลายค่าแยกตาราง');
  await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
  await page.waitForTimeout(150);
  ok(await passed(), 'L7 ผ่าน');
  await page.locator('.board-wrap').screenshot({ path: out + '/shot-L7.png' });

  // L8: M:N + attr ที่ข้าวหลามตัด + associative
  await go('L8');
  await chip('Menu').click();
  for (const a of ['MenuID', 'ชื่อเมนู', 'ราคา']) await chip(a + '$').click();
  await page.locator('.arow', { hasText: 'MenuID' }).locator('.keybtn').click();
  await chip('Ingredient').click();
  for (const a of ['IngredientID', 'ชื่อวัตถุดิบ', 'หน่วยนับ']) await chip(a + '$').click();
  await page.locator('.arow', { hasText: 'IngredientID' }).locator('.keybtn').click();
  await page.getByRole('button', { name: /เริ่มเชื่อม 2 Entity/ }).click();
  await ent('Menu').click(); await ent('Ingredient').click();
  await page.locator('.modal .seg').nth(0).locator('button').nth(1).click();
  await page.locator('.modal .seg').nth(1).locator('button').nth(1).click();
  await page.locator('.modal input[type=text]').fill('ใช้');
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(100);
  await chip('ปริมาณที่ใช้ต่อแก้ว').click();
  ok((await page.locator('.chen [data-kind=relattr]').count()) === 1, 'L8 วงรีข้อมูลต่อที่ข้าวหลามตัด');
  await page.locator('.relbox label.cb input').check();
  ok((await page.locator('.chen rect.assoc').count()) === 1, 'L8 กล่อง Associative ซ้อนข้าวหลามตัด');
  await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
  await page.waitForTimeout(100);
  ok(await passed(), 'L8 ผ่าน');
  await page.getByRole('button', { name: /ดูเป็นตาราง/ }).click();
  ok((await page.locator('.tbl.jn').count()) === 1, 'L8 เกิดตารางคั่นกลาง');

  // L9: Weak + เส้นคู่ + identifying
  await go('L9');
  await chip('Branch').click();
  for (const a of ['BranchID', 'ชื่อสาขา', 'โทรศัพท์']) await chip(a).click();
  await page.locator('.arow', { hasText: 'BranchID' }).locator('.keybtn').click();
  await chip('Shelf').click();
  await page.getByText('Weak entity (กล่องสองชั้น)').click();
  for (const a of ['ShelfNo', 'ความจุ']) await chip(a).click();
  await page.locator('.arow', { hasText: 'ShelfNo' }).locator('.keybtn').click();
  await chip('Librarian').click();
  for (const a of ['LibID', 'ชื่อบรรณารักษ์']) await chip(a).click();
  await page.locator('.arow', { hasText: 'LibID' }).locator('.keybtn').click();
  await page.getByRole('button', { name: /เริ่มเชื่อม 2 Entity/ }).click();
  await ent('Branch').click(); await ent('Shelf').click();
  await page.locator('.modal .seg').nth(0).locator('button').nth(1).click();
  await page.locator('.modal .seg').nth(1).locator('button').nth(0).click();
  await page.locator('.modal input[type=text]').fill('มี');
  await page.locator('.modal .cb input').nth(1).check();
  await page.locator('.modal .cb input').nth(2).check();
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: /เริ่มเชื่อม 2 Entity/ }).click();
  await ent('Branch').click(); await ent('Librarian').click();
  await page.locator('.modal .seg').nth(0).locator('button').nth(1).click();
  await page.locator('.modal .seg').nth(1).locator('button').nth(0).click();
  await page.locator('.modal input[type=text]').fill('จ้าง');
  await page.locator('.modal .cb input').nth(1).check();
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(100);
  ok((await page.locator('.chen [data-kind=weak]').count()) === 1, 'L9 Shelf เป็นกล่องสองชั้น');
  ok((await page.locator('.chen [data-kind=identifying]').count()) === 1, 'L9 ข้าวหลามตัดสองชั้น');
  ok((await page.locator('.chen [data-kind=total]').count()) >= 2, 'L9 มีเส้นคู่');
  await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
  await page.waitForTimeout(100);
  ok(await passed(), 'L9 ผ่าน');
  await page.locator('.board-wrap').screenshot({ path: out + '/shot-L9.png' });

  // L10: เชื่อมกับตัวเอง
  await go('L10');
  await chip('Employee').click();
  for (const a of ['EmpID', 'ชื่อพนักงาน', 'เบอร์โทร']) await chip(a).click();
  await page.locator('.arow', { hasText: 'EmpID' }).locator('.keybtn').click();
  await page.getByRole('button', { name: /เชื่อมกับตัวเอง/ }).click();
  const tin = page.locator('.modal input[type=text]');
  await tin.nth(0).fill('Supervisor'); await tin.nth(1).fill('Supervisee'); await tin.nth(2).fill('บังคับบัญชา');
  await page.locator('.modal .seg').nth(0).locator('button').nth(1).click();
  await page.locator('.modal .seg').nth(1).locator('button').nth(0).click();
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(100);
  ok((await page.locator('.chen [data-kind=role]').count()) === 2, 'L10 มีบทบาท 2 ปลาย');
  await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
  await page.waitForTimeout(100);
  ok(await passed(), 'L10 ผ่าน');

  // L11: จับผิด
  await go('L11');
  await page.screenshot({ path: out + '/shot-L11.png' });
  for (const k of ['e:b_c', 'a:b_s:3', 'a:b_s:4', 'a:b_s:5', 'a:b_k:3']) await page.locator('.chen g[data-key="' + k + '"]').first().click({ force: true });
  await page.locator('.chen g.rel[data-key="r:b_r2"]').click({ force: true });
  await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
  await page.waitForTimeout(100);
  ok(await passed(), 'L11 จับผิดครบ 6 จุดแล้วผ่าน');

  // L12 / L13: ใส่เฉลยเข้า localStorage แล้วให้หน้าเว็บตรวจเอง
  for (const [id, spec] of [['L12', 'SPEC_MARKET'], ['L13', 'SPEC_FEST']]) {
    await page.goto(url + '#/' + id);
    await page.evaluate(([id, spec]) => {
      const b = window.ERM.boardFromSpec(window.ERLevels[spec]);
      localStorage.setItem('erquest.v2', JSON.stringify({ done: {}, boards: { [id]: b } }));
    }, [id, spec]);
    await page.reload(); await page.waitForTimeout(200);
    await page.getByRole('button', { name: 'ตรวจคำตอบ' }).click();
    await page.waitForTimeout(150);
    ok(await passed(), id + ' เฉลยที่โหลดเข้าไปผ่านตัวตรวจบนหน้าเว็บ');
    await page.locator('.board-wrap .chen').first().screenshot({ path: out + '/shot-' + id + '.png' });
  }

  // L14 sandbox
  await go('L14');
  ok((await page.locator('.lintbox .checks li').count()) === 5, 'L14 มีเช็กลิสต์ 5 ข้อ');

  // มือถือ
  await page.setViewportSize({ width: 390, height: 800 });
  await go('L12');
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 400, 'มือถือไม่มีเลื่อนซ้ายขวาทั้งหน้า (scrollWidth=' + sw + ')');

  await browser.close();
  const fails = errs.filter((e) => /^(FAIL|page|console)/.test(e));
  console.log(fails.length ? '\n' + fails.join('\n') : '\nSMOKE OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
