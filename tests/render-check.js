/* Optional browser check (needs Playwright + Chromium; not part of `node --test`). Usage: node tests/render-check.js [screenshotDir]
   Opens client.html (with a questions + draft-summary link) and index.html at 375 px and 1280 px, uses the new features, and fails on
   console errors, horizontal overflow, or any request that is not file://, data: or about:. */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const E = require('../engine.js');
const root = path.join(__dirname, '..');
const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const problems = [], external = [];
  const st = E.analyze('We need a website for a florist with a shop and a blog. No gallery please. Budget is Rs 30,000.');
  const qs = E.questions(st).slice(0, 4).map((c) => c.question);
  const link = 'file://' + path.join(root, 'client.html') + '#' + E.shareFragment(qs, E.briefDigest(st));
  const report = [];
  for (const [name, vp] of [['375px', { width: 375, height: 812 }], ['desktop', { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problems.push(name + ' console: ' + m.text()); });
    page.on('pageerror', (e) => problems.push(name + ' pageerror: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) external.push(name + ' ' + r.url()); });
    const overflow = async (label) => { const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); report.push(name + ' ' + label + ': horizontal overflow ' + o + 'px'); if (o > 0) problems.push(name + ' ' + label + ' overflows by ' + o + 'px'); };

    await page.goto(link);
    await overflow('client form');
    const n = await page.locator('#list textarea').count();
    await page.locator('#a0').fill('Home, Shop, Contact');
    await page.locator('input[name="decision"][value="yes"]').check();
    await page.locator('#apname').fill('Anita Rao');
    const out = await page.locator('#out').inputValue();
    report.push(name + ' client: ' + n + ' questions, ' + (await page.locator('#brieflist li').count()) + ' summary lines, progress "' + (await page.locator('#progress').textContent()) + '"');
    if (!/APPROVAL: I approve this draft brief\./.test(out) || !/^1\. Home, Shop, Contact/.test(out)) problems.push(name + ' client reply text wrong: ' + out);
    const small = await page.evaluate(() => [...document.querySelectorAll('.client button, .client a.btn, .client .choice')].filter((e) => e.getBoundingClientRect().height < 43.5).length);
    report.push(name + ' client: ' + small + ' tap targets under 44px'); if (small) problems.push(name + ' has ' + small + ' small tap targets');
    if (shots) await page.screenshot({ path: path.join(shots, 'client-' + name + '.png'), fullPage: true });
    await page.goto('about:blank'); /* a hash-only change would not reload the page */
    await page.goto('file://' + path.join(root, 'client.html') + '#' + E.shareFragment(qs));
    report.push(name + ' client without summary: brief card hidden=' + (await page.locator('#briefcard').isHidden()));
    await page.goto('file://' + path.join(root, 'client.html'));
    report.push(name + ' client with no link: empty message visible=' + (await page.locator('#empty').isVisible()));

    await page.goto('file://' + path.join(root, 'index.html'));
    await page.locator('#example').click();
    await overflow('index');
    await page.locator('#sample2').click();
    const cards = await page.locator('#scopeout .point').count();
    const impact = await page.locator('#scopeout .impact').count();
    const note = await page.locator('#note').inputValue();
    report.push(name + ' scope guard: ' + cards + ' cards, ' + impact + ' cost/timeline prompts, note has Cost lines: ' + /^ {4}Cost: /m.test(note));
    if (!cards || !impact || !/^ {4}Timeline: /m.test(note)) problems.push(name + ' scope guard shows no cost/timeline prompts');
    await page.locator('#later').fill('ब्लॉग हटा दो। गैलरी भी चाहिए। Budget 50 hazaar kar do।'); await page.locator('#compare').click();
    report.push(name + ' scope guard (Hindi/Hinglish): ' + (await page.locator('#scopeout .point').count()) + ' cards');
    await page.locator('#withbrief').check(); await page.locator('#clientlink').click();
    const href = await page.locator('#linkbox').inputValue();
    report.push(name + ' client link built, has summary: ' + /[#&]b=/.test(href));
    if (shots) await page.screenshot({ path: path.join(shots, 'index-' + name + '.png'), fullPage: true });
    await ctx.close();
  }
  await browser.close();
  console.log(report.join('\n'));
  console.log('External network requests: ' + external.length + (external.length ? '\n' + external.join('\n') : ''));
  console.log('Console errors: ' + problems.filter((p) => /console|pageerror/.test(p)).length);
  if (problems.length || external.length) { console.log('\nPROBLEMS\n' + problems.join('\n')); process.exit(1); }
  console.log('\nRender check passed.');
})().catch((e) => { console.error(e); process.exit(1); });
