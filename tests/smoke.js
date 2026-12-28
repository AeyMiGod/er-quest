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
  const ok = (c, m) => { if (!c) { errs.push('FAIL: ' + m); } else console.log('  ✓ ' + m); };

  // เปิดทุกด่านต้องไม่ error
  await page.goto(url);
  for (let i = 0; i <= 10; i++) {
    await page.goto(url + '#/L' + i);
    await page.waitForTimeout(150);
    const n = await page.locator('#main .lv-head').count();
    ok(n === 1, 'เปิดด่าน ' + i);
  }

  // L0: แตะให้ครบทุกชนิด
  await page.goto(url + '#/L0'); await page.waitForTimeout(200);
  await page.locator('.card-h').first().click();
  await page.locator('.row[data-kind=attr] .an').first().click();
  await page.locator('.ic.pk').first().click();
  await page.locator('.row.fk').first().click();
  await page.locator('.hit[data-kind=many]').first().click({ force: true });
  await page.locator('.hit[data-kind=one]').first().click({ force: true });
  await page.locator('.nm-g').first().click({ force: true });
  ok((await page.locator('.pill.on').count()) === 7, 'L0 ครบ 7 ชนิด');
  ok((await page.locator('.fin .btn').count()) === 1, 'L0 ขึ้นปุ่มด่านต่อไป');

  // L3: สร้างจริงผ่านปุ่ม
  await page.goto(url + '#/L3'); await page.waitForTimeout(200);
  await page.locator('.chip', { hasText: 'Animal' }).click();
  for (const a of ['AnimalID', 'ชื่อสัตว์', 'สายพันธุ์', 'วันเกิด']) await page.locator('.chip', { hasText: new RegExp('^' + a + '$') }).click();
  await page.locator('.row[data-kind=attr] .ic.pk').first().click();
  await page.locator('.actions .btn.primary').click();
  await page.waitForTimeout(150);
  ok((await page.locator('.result .ok', { hasText: 'ผ่าน' }).count()) === 1, 'L3 สร้างแล้วผ่าน');

  // L5: ลากเส้นผ่าน dialog
  await page.goto(url + '#/L5'); await page.waitForTimeout(200);
  for (const n of ['Owner', 'Pet']) {
    await page.locator('.sec .chip', { hasText: n }).first().click();
    const attrs = n === 'Owner' ? ['OwnerID', 'ชื่อเจ้าของ', 'เบอร์โทร'] : ['PetID', 'ชื่อสัตว์', 'ชนิด', 'วันเกิด'];
    for (const a of attrs) await page.locator('.chip', { hasText: new RegExp('^' + a + '$') }).click();
    await page.locator('.card', { hasText: n }).locator('.row[data-kind=attr] .ic.pk').first().click();
  }
  await page.getByRole('button', { name: /เริ่มลากเส้น/ }).click();
  await page.locator('.card-h', { hasText: 'Owner' }).click();
  await page.locator('.card-h', { hasText: 'Pet' }).click();
  // ① Owner 1 รายการ -> Pet กี่รายการ = หลาย ; ② Pet 1 -> Owner = 1
  const segs = page.locator('.modal .seg');
  await segs.nth(0).locator('button').nth(1).click();
  await segs.nth(1).locator('button').nth(0).click();
  await page.locator('.modal input[type=text]').fill('เลี้ยง');
  await page.locator('.modal .btn.primary').click();
  await page.waitForTimeout(200);
  ok((await page.locator('.card:has(.card-h .nm:text-is("Pet"))').locator('.row.fk').count()) === 1, 'L5 FK ขึ้นที่ Pet');
  ok((await page.locator('.card:has(.card-h .nm:text-is("Owner"))').locator('.row.fk').count()) === 0, 'L5 Owner ไม่มี FK');
  await page.locator('.actions .btn.primary').click();
  await page.waitForTimeout(150);
  ok((await page.locator('.result .ok', { hasText: 'ผ่าน' }).count()) === 1, 'L5 ผ่าน');
  await page.screenshot({ path: out + '/shot-L5.png' });
  await page.getByRole('button', { name: /ดูแบบห้องเรียน/ }).click();
  await page.waitForTimeout(150);
  ok((await page.locator('.chen-scroll svg polygon').count()) === 1, 'L5 Chen view มีข้าวหลามตัด 1 อัน');
  await page.locator('.chen-box').screenshot({ path: out + '/shot-L5-chen.png' });

  // L7: จับผิดให้ครบ
  await page.goto(url + '#/L7'); await page.waitForTimeout(200);
  await page.screenshot({ path: out + '/shot-L7.png' });
  const clickKey = async (sel) => page.locator(sel).first().click({ force: true });
  await page.locator('.card-h[data-key="e:b_c"]').click();
  await page.locator('.card[data-id=b_s]').locator('.row[data-kind=attr]', { hasText: 'อายุ' }).click();
  await page.locator('.card[data-id=b_s]').locator('.row[data-kind=attr]', { hasText: 'ชื่อโค้ช' }).click();
  await page.locator('.card[data-id=b_k]').locator('.row[data-kind=attr]', { hasText: 'รายชื่อผู้เรียน' }).click();
  await page.locator('.wide[data-rel=b_r1]').click({ force: true });
  await page.locator('.wide[data-rel=b_r2]').click({ force: true });
  await page.getByRole('button', { name: 'ส่งคำตอบ' }).click();
  await page.waitForTimeout(150);
  ok((await page.locator('.result .ok', { hasText: 'ผ่าน' }).count()) === 1, 'L7 จับผิดครบ 6 จุดแล้วผ่าน');

  // L10 sandbox
  await page.goto(url + '#/L10'); await page.waitForTimeout(200);
  ok((await page.locator('.lintbox .checks li').count()) === 6, 'L10 มีเช็กลิสต์ 6 ข้อ');

  // มือถือ
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(url + '#/L8'); await page.waitForTimeout(200);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 400, 'มือถือไม่มีเลื่อนซ้ายขวาทั้งหน้า (scrollWidth=' + sw + ')');

  await browser.close();
  const fails = errs.filter((e) => e.startsWith('FAIL') || e.startsWith('page') || e.startsWith('console'));
  console.log(fails.length ? '\n' + fails.join('\n') : '\nSMOKE OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
