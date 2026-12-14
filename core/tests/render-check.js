/* Optional browser check (needs Playwright + Chromium; not part of `node --test`). Usage: node tests/render-check.js [screenshotDir]
   At 375x812 and 1280x800 it opens client.html (questions with tappable (a)/(b)/(c) pills, a draft summary and a #chg= scope change) and
   index.html (risk banner, demo buttons, change approval link, print view, chained seal). It fails on console errors, horizontal overflow,
   tap targets under 44px, or any request that is not file://, data: or about:. */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const E = require('../engine.js');
const root = path.join(__dirname, '..');
const shots = process.argv[2];
if (shots) fs.mkdirSync(shots, { recursive: true });
const url = (f, hash) => 'file://' + path.join(root, f) + (hash ? '#' + hash : '');

(async () => {
  const browser = await chromium.launch();
  const problems = [], external = [], report = [];
  const st = E.analyze('We need a modern website for a florist with a shop and a blog. No gallery please. Budget is Rs 30,000.');
  const all = E.questions(E.analyze('We want a modern, fast and simple website for a florist. Clear vision. Budget Rs 30,000.')).map((c) => c.question);
  const qs = [...all.filter((q) => E.parseChoices(q).length).slice(0, 3), ...all.filter((q) => !E.parseChoices(q).length).slice(0, 2)];
  const base = E.analyze('We need a website for a clinic with a booking form and a blog. 5 pages. Budget is Rs 40,000.');
  const items = E.compare(base, 'Blog hata do. Gallery bhi add karo. Ab 8 pages chahiye.');
  const clientLink = url('client.html', E.shareFragment(qs, E.briefDigest(st)) + '&' + E.changeFragment(items, { cost: '+Rs 12,000', time: '+5 days' }));
  const chgOnly = url('client.html', E.changeFragment(items, {}));

  for (const [name, vp] of [['375px', { width: 375, height: 812 }], ['desktop', { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    const page = await ctx.newPage();
    const ok = (cond, msg) => { if (!cond) problems.push(name + ': ' + msg); };
    page.on('console', (m) => { if (m.type() === 'error') problems.push(name + ' console: ' + m.text()); });
    page.on('pageerror', (e) => problems.push(name + ' pageerror: ' + e.message));
    page.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) external.push(name + ' ' + r.url()); });
    const overflow = async (label) => { const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); report.push(name + ' ' + label + ': horizontal overflow ' + o + 'px'); ok(o <= 0, label + ' overflows by ' + o + 'px'); };
    const taps = async (label) => {
      const small = await page.evaluate(() => [...document.querySelectorAll('.client button, .client a.btn, .client .choice')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent.slice(0, 20)));
      report.push(name + ' ' + label + ': ' + small.length + ' tap targets under 44px'); ok(!small.length, label + ' small tap targets: ' + small.join(', '));
    };

    /* ---- client.html: pills + draft summary + #chg= ---- */
    await page.goto(clientLink);
    await overflow('client form'); await taps('client form');
    const pillCount = await page.locator('#list .pills button.choice').count();
    report.push(name + ' client: ' + pillCount + ' answer pills over ' + (await page.locator('#list textarea').count()) + ' questions');
    ok(pillCount >= 3, 'expected (a)/(b)/(c) pills, found ' + pillCount);
    const first = page.locator('#list .pills button.choice').first();
    const label = (await first.textContent()).replace(/^\([a-z]\)\s*/, '');
    ok((await first.getAttribute('aria-pressed')) === 'false', 'pill starts unpressed');
    await first.click();
    const askBox = first.locator('xpath=ancestor::div[contains(@class,"ask")]').locator('textarea');
    ok((await first.getAttribute('aria-pressed')) === 'true', 'pill is pressed after a tap');
    ok((await askBox.inputValue()) === label, 'tap fills the box with the option words');
    await askBox.fill(label + ' and more'); ok((await first.getAttribute('aria-pressed')) === 'false', 'typing releases the pill');
    await first.click(); await first.click(); ok((await askBox.inputValue()) === '', 'a second tap clears the answer');
    await first.click();
    const chgItems = await page.locator('#chglist li').count();
    const impact = await page.locator('#chgimpact').textContent();
    report.push(name + ' client: change card ' + (await page.locator('#chgcard').isVisible()) + ', ' + chgItems + ' items, impact "' + impact + '"');
    ok(chgItems === 3 && /\+Rs 12,000/.test(impact) && /\+5 days/.test(impact), 'change card content');
    await page.locator('#chgyes').click();
    await page.waitForFunction(() => /CLIENT-SIG: v1\./.test(document.getElementById('out').value));
    let out = await page.locator('#out').inputValue();
    ok(/CHANGE APPROVAL: Approved\./.test(out) && /Agreed cost: \+Rs 12,000\./.test(out) && out.includes(label), 'approved reply text: ' + out);
    /* the client page signs the approval in the browser: ECDSA P-256 lines, buttons usable, no network, and the signature verifies over the lines on screen */
    ok(/^CLIENT-TS: \S+\nCLIENT-DIGEST: [0-9a-f]{64}\nCLIENT-SIG: v1\.[\w-]+\.[\w-]+\nKEY-FP: [0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/m.test(out), 'signature block shape: ' + out);
    ok(/Signed on this device \(key [0-9A-F-]+\)/.test(await page.locator('#sigline').textContent()) && await page.locator('#copy').isEnabled(), 'signed: status line shown and Copy enabled');
    ok((await page.locator('#wa').getAttribute('href')).includes(encodeURIComponent('CLIENT-SIG: v1.')) && (await page.locator('#wa').getAttribute('aria-disabled')) === 'false', 'WhatsApp link carries the signature');
    const lineCheck = await page.evaluate((o) => { const B = window.BriefReady, S = window.BriefSeal, c = B.parseChange(location.hash); const r = S.checkClientSig(o, B.changeLines(c)), bad = S.checkClientSig(o.replace('+Rs 12,000', '+Rs 1,200'), B.changeLines(c)); return { ok: r.ok, trust: r.trustLevel, bad: bad.ok, verdict: bad.verdict }; }, out);
    ok(lineCheck.ok === true && lineCheck.trust === 'dual-signed-ecdsa' && lineCheck.bad === false && /does not match this brief/.test(lineCheck.verdict), 'in-browser signature verifies and an edited cost does not: ' + JSON.stringify(lineCheck));
    await page.locator('input[name="decision"][value="yes"]').check();
    await page.waitForFunction(() => /APPROVAL: I approve this draft brief\./.test(document.getElementById('out').value) && /CLIENT-SIG: v1\./.test(document.getElementById('out').value));
    const both = await page.locator('#out').inputValue();
    ok((both.match(/CLIENT-SIG:/g) || []).length === 1 && /KEY-FP: /.test(both), 'a combined brief + change approval carries exactly one signature');
    await page.locator('input[name="decision"][value=""]').check();
    ok((await page.locator('#chgyes').getAttribute('aria-pressed')) === 'true' && (await page.locator('#chgno').getAttribute('aria-pressed')) === 'false', 'approve pill state');
    await page.locator('#chgno').click();
    out = await page.locator('#out').inputValue();
    ok(/CHANGE APPROVAL: Not approved\./.test(out) && !/Approved\.\n/.test(out), 'keep-original reply text: ' + out);
    ok(!/CLIENT-SIG/.test(out) && (await page.locator('#sigline').textContent()) === '', 'a refusal is never signed');
    await taps('client form after taps');
    if (shots) await page.screenshot({ path: path.join(shots, 'client-' + name + '.png'), fullPage: true });
    await page.goto('about:blank'); await page.goto(chgOnly);
    ok(await page.locator('#qcard').isHidden() && await page.locator('#approvecard').isHidden() && await page.locator('#chgcard').isVisible(), 'a change-only link shows just the change card');
    ok(/has not written a cost or timeline/.test(await page.locator('#chgimpact').textContent()), 'missing cost warns the client');
    await overflow('client change-only'); await taps('client change-only');
    await page.goto('about:blank'); await page.goto(url('client.html', 'chg=%7Bbroken'));
    ok(await page.locator('#empty').isVisible(), 'a damaged chg link shows the empty message');

    /* ---- index.html ---- */
    await page.goto(url('index.html'));
    await page.locator('#exhi').click();
    const riskHi = (await page.locator('#quoterisk').textContent()).replace(/\s+/g, ' ').trim();
    report.push(name + ' index: Hinglish demo risk -> ' + riskHi.slice(0, 60));
    ok(/Wait before quoting: 2 budget traps/.test(riskHi) && /ceiling or a range/.test(riskHi) && /Diwali se pehle/.test(riskHi), 'risk banner for the Hinglish demo');
    await page.locator('#exhn').click();
    ok(/Ready to quote/.test(await page.locator('#quoterisk').textContent()), 'Hindi demo is ready to quote');
    await page.locator('#exhi').click(); await overflow('index');

    /* Dispute Stress-Test panel: title, score, six rows, evidence jump, no overflow inside the panel */
    ok(/Stress-test against 6 common disputes/.test(await page.locator('#h-dispute').textContent()), 'stress-test panel title');
    const dScore = (await page.locator('#disputescore').textContent()).trim();
    report.push(name + ' index: stress-test -> ' + dScore + ', ' + (await page.locator('#disputelist li').count()) + ' rows');
    ok(/^Dispute checks: \d \/ 6 backed$/.test(dScore), 'stress-test score line: ' + dScore);
    ok((await page.locator('#disputelist li').count()) === 6, 'six dispute rows');
    ok(/Exposed/.test(await page.locator('#disputelist li').nth(5).textContent()), 'post-approval dispute is exposed before sealing');
    /* Round 3 polish: the three long panels start collapsed to one line, so the points sit right under the step 2 heading */
    ok(await page.evaluate(() => ['riskdetails', 'disputedetails', 'tldetails'].every((id) => !document.getElementById(id).open)), 'risk, stress-test and timeline panels start collapsed');
    const gap = await page.evaluate(() => document.getElementById('points').getBoundingClientRect().top - document.getElementById('h-rev').getBoundingClientRect().top);
    report.push(name + ' index: first point sits ' + Math.round(gap) + 'px below the step 2 heading'); ok(gap < 400, 'points are pushed ' + Math.round(gap) + 'px below the step 2 heading');
    ok(await page.locator('#points .point').first().isVisible() && /^Dispute checks: \d \/ 6 backed$/.test(dScore) && /\u2014 click to expand/.test(await page.locator('#disputedetails > summary').textContent()), 'collapsed one-line summaries are readable');
    ok(/Start here \u2014 no login or account needed\./.test(await page.locator('#starthere').textContent()) && /Or load a sample:/.test(await page.locator('.samples').textContent()) && await page.evaluate(() => document.getElementById('starthere').getBoundingClientRect().top < document.getElementById('h-in').getBoundingClientRect().top), 'start line above step 1 and a labelled sample row');
    ok(await page.locator('#langnotice').isHidden(), 'no language notice for a supported request');
    const dBox = await page.evaluate(() => { const e = document.getElementById('disputesim'); return e.scrollWidth - e.clientWidth; });
    ok(dBox <= 0, 'stress-test panel overflows its box by ' + dBox + 'px');
    await page.locator('#disputedetails > summary').click();
    ok(await page.locator('#disputelist li').first().isVisible(), 'expanding the stress-test shows its rows');
    await page.locator('#disputelist li').first().locator('button.dgo').first().click();
    ok((await page.locator('mark.on').count()) > 0, 'an evidence button highlights the words in the original wording');
    await page.locator('#example').click();
    ok(/Wait before quoting/.test(await page.locator('#quoterisk').textContent()), 'english example has traps');
    await page.locator('#exhi').click();

    /* Unsupported language: a visible amber notice and no invented Confirmed point */
    await page.locator('#request').fill('\u0C2E\u0C3E\u0C15\u0C41 \u0C2C\u0C47\u0C15\u0C30\u0C40 \u0C15\u0C4B\u0C38\u0C02 \u0C35\u0C46\u0C2C\u0C4D\u200C\u0C38\u0C48\u0C1F\u0C4D \u0C15\u0C3E\u0C35\u0C3E\u0C32\u0C3F. \u0C2C\u0C21\u0C4D\u0C1C\u0C46\u0C1F\u0C4D 30000.');
    await page.locator('#go').click();
    ok(await page.locator('#langnotice').isVisible() && /^Language not recognised\. Rules support English, Romanized Hinglish, Devanagari Hindi, Marathi and Tamil only/.test((await page.locator('#langnotice').textContent()).trim()), 'Telugu request shows the language notice');
    ok((await page.locator('#points article.confirmed').count()) === 0, 'no invented Confirmed point for an unsupported language');
    await overflow('index with language notice');
    await page.locator('#exhi').click();
    ok(await page.locator('#langnotice').isHidden(), 'the notice goes away for a Hinglish request');

    /* Marathi, Tamil demos and in-page Evidence Gate Ablation table */
    await page.locator('#exmr').click();
    ok(await page.locator('#langnotice').isHidden() && (await page.locator('#points article.confirmed').count()) >= 4, 'Marathi demo runs without language notice');
    await page.locator('#exta').click();
    ok(await page.locator('#langnotice').isHidden() && (await page.locator('#points article.confirmed').count()) >= 4, 'Tamil demo runs without language notice');
    await page.locator('#benchrun').click();
    ok(await page.locator('#benchablation').isVisible() && (await page.locator('#benchablation table tr').count()) === 3, 'Evidence Gate ablation table renders inside Benchmark');
    await overflow('index with ablation table');
    await page.locator('#exhi').click();

    /* Client hints: suggested for Hinglish and Hindi, off until ticked, and carried to client.html without touching the pills */
    for (const [demo, word, script] of [['#exhi', 'Hinglish', 'hi-Latn'], ['#exhn', 'Hindi', 'hi'], ['#example', '', '']]) {
      await page.locator(demo).click();
      const tip = await page.locator('#hintsuggest').textContent();
      ok(!(await page.locator('#hints').isChecked()) && (word ? tip.includes(word) : tip === ''), demo + ' hint suggestion: ' + tip);
    }
    await page.locator('#request').fill('Hamare gym ke liye modern website chahiye. फीस पेज भी रखना।');
    await page.locator('#go').click();
    await page.locator('#allq').check();
    await page.locator('#clientlink').click();
    ok(!/&h=/.test(await page.locator('#linkbox').inputValue()), 'no hints in the link while the box is off');
    await page.locator('#hints').check();
    ok(await page.locator('#linkbox').isHidden() && await page.locator('#hintpreview li').count() > 3, 'ticking drops the stale link and shows a preview');
    await overflow('index with hint preview');
    await page.locator('#clientlink').click();
    const hinted = await page.locator('#linkbox').inputValue();
    const hp = await ctx.newPage(); hp.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) external.push(name + ' ' + r.url()); });
    hp.on('console', (m) => { if (m.type() === 'error') problems.push(name + ' hinted client console: ' + m.text()); });
    hp.on('pageerror', (e) => problems.push(name + ' hinted client pageerror: ' + e.message));
    await hp.goto(hinted);
    const nq = await hp.locator('#list .ask').count(), nh = await hp.locator('#list .qhint[lang="hi"]').count();
    report.push(name + ' client: ' + nh + ' Hindi hints under ' + nq + ' questions, ' + (await hp.locator('#list .pills button').count()) + ' pills');
    ok(nq > 3 && nh === nq && await hp.locator('#list .pills button').count() >= 3, 'every question has a hint and pills still work');
    ok((await hp.locator('#list .pills button').allTextContents()).every((t) => !/[\u0900-\u097F]/.test(t)), 'pill text stays English');
    const ho = await hp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    report.push(name + ' hinted client form: horizontal overflow ' + ho + 'px'); ok(ho <= 0, 'hinted client form overflows by ' + ho);
    if (shots) await hp.screenshot({ path: path.join(shots, 'client-hints-' + name + '.png'), fullPage: true });
    await hp.close();
    await page.locator('#allq').uncheck();
    /* Link length check: a long Hindi link with hints and the summary warns with its exact length; a short one does not */
    await page.locator('#exhn').click(); await page.locator('#allq').check(); await page.locator('#withbrief').check(); await page.locator('#hints').check();
    await page.locator('#clientlink').click(); await page.waitForFunction(() => /Client link copied|Ctrl\+C/.test(document.getElementById('status').textContent));
    const longLen = (await page.locator('#linkbox').inputValue()).length, longMsg = await page.locator('#status').textContent();
    ok(longLen > 1800 && longMsg.includes('this link is ' + longLen + ' characters') && /still works/.test(longMsg), 'long Hindi link warns with its exact length: ' + longLen);
    await overflow('index with link warning');
    await page.locator('#hints').uncheck(); await page.locator('#withbrief').uncheck();
    await page.locator('#clientlink').click(); await page.waitForFunction(() => /Client link copied|Ctrl\+C/.test(document.getElementById('status').textContent));
    ok(!/Warning: this link/.test(await page.locator('#status').textContent()), 'a short link shows no warning');
    await page.locator('#withbrief').uncheck();
    report.push(name + ' index: link length warning at ' + longLen + ' characters checked');
    await page.locator('#exhi').click();

    await page.locator('#sample3').click();
    const cards = await page.locator('#scopeout .point').count();
    report.push(name + ' index: Hinglish scope change -> ' + cards + ' cards');
    ok(cards >= 4, 'Hinglish scope change cards');
    await page.locator('#chgcost').fill('+Rs 9,000'); await page.locator('#chgtime').fill('+4 days');
    await page.locator('#chglink').click();
    const link = await page.locator('#chglinkbox').inputValue();
    ok(/client\.html#chg=/.test(link), 'change link built'); ok(/%2B4%20days|\+4/.test(decodeURIComponent(link)), 'timeline in link');
    const lp = await ctx.newPage(); lp.on('request', (r) => { if (!/^(file|data|about|blob):/.test(r.url())) external.push(name + ' ' + r.url()); });
    lp.on('console', (m) => { if (m.type() === 'error') problems.push(name + ' linked page console: ' + m.text()); });
    await lp.goto(link); await lp.locator('#chgyes').click();
    await lp.waitForFunction(() => /CLIENT-SIG: v1\./.test(document.getElementById('out').value));
    const approval = await lp.locator('#out').inputValue(); await lp.close();
    ok(/CHANGE APPROVAL: Approved\./.test(approval) && /Agreed cost: \+Rs 9,000\./.test(approval), 'approval from the generated link');

    /* first seal, then chained seal after the approved change */
    await page.locator('#sealsample').click(); await page.locator('#seal').click();
    if (await page.locator('#sealopen').isVisible()) { await page.locator('#sealack').check(); await page.locator('#seal').click(); }
    const seal1 = (await page.locator('#sealstatus').textContent());
    const id1 = (/BR-[A-F0-9-]+/.exec(seal1) || [''])[0];
    ok(!!id1, 'first seal made: ' + seal1);
    ok(/Shielded/.test(await page.locator('#disputelist li').nth(5).textContent()) && /^Dispute checks: \d \/ 6 backed$/.test((await page.locator('#disputescore').textContent()).trim()), 'post-approval dispute is shielded once the brief is sealed');
    ok(/Checksum Only \(plain-text approval\)/.test(await page.locator('#trustbadge').textContent()) && /Checksum only \(plain-text approval\)/.test(await page.locator('#disputelist li').nth(5).textContent()), 'plain seal: badge and dispute #6 say checksum only');
    await overflow('index with a sealed brief');
    await page.locator('#adopt').click();
    await page.locator('#sealmsg').fill(approval);
    await page.locator('#seal').click();
    if (await page.locator('#sealopen').isVisible() && !(await page.locator('#sealack').isChecked())) { await page.locator('#sealack').check(); await page.locator('#seal').click(); }
    const sealed2 = await page.locator('#sealout').inputValue();
    report.push(name + ' index: chained seal ' + (/\nSEAL (BR-[A-F0-9-]+)/.exec(sealed2) || [])[1] + ' replaces ' + (/Replaces seal: (BR-[A-F0-9-]+)/.exec(sealed2) || [])[1] + ' (first seal ' + id1 + ')');
    ok((/\nSEAL (BR-[A-F0-9-]+)/.exec(sealed2) || [])[1] !== id1, 'the new seal must have a different number');
    ok(sealed2.includes('Replaces seal: ' + id1), 'second seal must replace ' + id1);
    ok(sealed2.includes('"CHANGE APPROVAL: Approved."'), 'approval sentence stored in the seal');
    /* The chained seal carries the client's ECDSA signature: badge, dispute #6, Check seal, and a re-seal attack. */
    ok(/CLIENT-SIG: v1\./.test(sealed2) && /CLIENT-SIGNED SUMMARY/.test(sealed2), 'the signed approval is sealed with its signed summary');
    ok(/Cryptographically Client-Signed \(ECDSA P-256\)/.test(await page.locator('#trustbadge').textContent()) && await page.locator('#trustbadge').isVisible(), 'trust badge: ' + await page.locator('#trustbadge').textContent());
    ok(/Shielded/.test(await page.locator('#disputelist li').nth(5).textContent()) && /Dual-Signed \(ECDSA P-256\)/.test(await page.locator('#disputelist li').nth(5).textContent()), 'dispute #6 says dual-signed');
    await page.locator('#sealcheck').fill(sealed2); await page.locator('#verify').click();
    ok(/Seal intact/.test(await page.locator('#verdict .badge').first().textContent()) && /Client ECDSA P-256 Verified/.test(await page.locator('#verdict').textContent()), 'Check seal shows the verified client signature: ' + await page.locator('#verdict').textContent());
    const attack = await page.evaluate((t) => {
      const S = window.BriefSeal, rows = t.replace('+Rs 9,000', '+Rs 90').split('\n'), end = rows.findIndex((l) => /^SEAL BR-/.test(l));
      const body = S.canon(rows.slice(0, end).join('\n')), h = S.sha256(body);
      return body + '\n\nSEAL ' + S.sealId(h) + '\nSHA-256 ' + h;
    }, sealed2);
    ok(attack !== sealed2, 'attack text differs');
    await page.locator('#sealcheck').fill(attack); await page.locator('#verify').click();
    const forgedText = await page.locator('#verdict').textContent();
    ok(/Client signature does not match/.test(await page.locator('#verdict .badge').first().textContent()) && /Client ECDSA signature does not match this brief/.test(forgedText) && !/Seal intact/.test(forgedText), 'a re-sealed edit fails the client signature: ' + forgedText);
    await overflow('index with a forged-signature verdict');
    report.push(name + ' index: dual-signed seal verified in page; re-sealed edit rejected');
    await page.locator('#sealmsg').fill(await (async () => { const c = await ctx.newPage(); await c.goto(link); await c.locator('#chgno').click(); const t = await c.locator('#out').inputValue(); await c.close(); return t; })());
    await page.locator('#seal').click();
    ok(/refuses or cancels approval/.test(await page.locator('#sealstatus').textContent()), 'the keep-original reply must be refused by the Seal');

    /* Scope Evolution Timeline after: request, adopted change, seals */
    const titles = await page.locator('#timeline > li > h3').allTextContents();
    report.push(name + ' index: timeline -> ' + titles.join(' | '));
    ok(titles.length === 4 && titles[0] === 'Original request' && /^Seal #1: BR-/.test(titles[1]) && /^Scope change adopted/.test(titles[2]) && /^Seal #2: BR-/.test(titles[3]), 'timeline steps: ' + titles.join(' | '));
    ok(/Conflicted/.test(await page.locator('#timeline > li').nth(2).textContent()), 'the adopted change shows its conflicts');
    await page.locator('#points button', { hasText: 'Conflict: keep this one' }).first().click();
    ok((await page.locator('#timeline > li').last().textContent()).includes('Resolved'), 'resolving a conflict adds a step');
    await page.locator('#tldetails > summary').click();
    await page.locator('#timeline button.quote').first().click();
    ok((await page.locator('mark.on').count()) > 0, 'a timeline quote highlights the words');
    const tlBox = await page.evaluate(() => { const e = document.getElementById('timeline'); return e.scrollWidth - e.clientWidth; });
    ok(tlBox <= 0, 'timeline overflows its box by ' + tlBox + 'px');
    await overflow('index with timeline');
    if (shots) await page.locator('#timeline').screenshot({ path: path.join(shots, 'timeline-' + name + '.png') });

    /* print view */
    await page.locator('#printbtn').click();
    ok((await page.evaluate(() => window.__printed)) === 1, 'window.print was called once');
    const pv = await page.locator('#printview').textContent();
    ok(/Confirmed scope and deliverables/.test(pv) && /Explicitly out of scope/.test(pv) && /Open items and assumptions/.test(pv) && /SEAL BR-/.test(pv) && /does not prove who approved it/.test(pv), 'print view sections');
    ok(/Client wrote: "/.test(pv), 'print view carries client quotes');
    ok(await page.locator('#printview').isHidden(), 'print view is hidden on screen');
    await page.emulateMedia({ media: 'print' });
    ok(await page.locator('#printview').isVisible() && await page.locator('main').isHidden() && await page.locator('#benchrun').isHidden() && await page.locator('#airun').isHidden(), 'in print only the print view shows (workbench, benchmark and AI are hidden)');
    const pdf = await page.pdf({ format: 'A4', printBackground: true });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    report.push(name + ' index: print view -> ' + pages + ' A4 page(s)'); ok(pages === 1, 'print view should fit one A4 page, got ' + pages);
    if (shots) await page.screenshot({ path: path.join(shots, 'print-' + name + '.png'), fullPage: true });
    await page.emulateMedia({ media: 'screen' });
    await overflow('index after flow');
    if (shots) await page.screenshot({ path: path.join(shots, 'index-' + name + '.png'), fullPage: true });

    /* Portable case file: export from step 8 (no Groq key inside), import into a cleared page, a bad file leaves the work alone */
    await page.goto(url('index.html'));
    await page.locator('#request').fill('We need a site for a ceramics class. 4 pages. Budget is Rs 18,000.');
    await page.locator('#go').click();
    await page.evaluate(() => { document.getElementById('aikey').value = 'gsk_' + 'Zx91'.repeat(10); });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#exportcase').click()]);
    ok(dl.suggestedFilename() === 'briefready-case.json', 'download is named briefready-case.json: ' + dl.suggestedFilename());
    const caseJson = fs.readFileSync(await dl.path(), 'utf8');
    ok(JSON.parse(caseJson).version === 1 && !/gsk_/.test(caseJson), 'case file has a version and no Groq key');
    await page.locator('#clear').click();
    await page.locator('#importfile').setInputFiles({ name: 'case.json', mimeType: 'application/json', buffer: Buffer.from(caseJson) });
    await page.waitForFunction(() => /^Case file opened/.test(document.getElementById('status').textContent));
    ok(/ceramics class/.test(await page.locator('#request').inputValue()) && await page.locator('#results').isVisible(), 'import restores the review');
    await page.locator('#importfile').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1}') });
    await page.waitForFunction(() => /could not be opened/.test(document.getElementById('status').textContent));
    ok(/ceramics class/.test(await page.locator('#request').inputValue()) && await page.locator('#results').isVisible(), 'a bad file leaves the review alone');
    await overflow('index after case import');
    /* WhatsApp .txt import: a tour is running, the file has noise, the same file can be picked twice, bad files change nothing. */
    await page.locator('#clear').click(); await page.locator('#tourbtn').click();
    const chatFile = { name: 'WhatsApp Chat.txt', mimeType: 'text/plain', buffer: Buffer.from('\ufeff04/03/2027, 6:00 pm - Messages and calls are end-to-end encrypted.\n\u200e04/03/2027, 6:01 pm - Farah: Website for a pottery studio.\n04/03/2027, 6:02 pm - Farah: <Media omitted>\n04/03/2027, 6:03 pm - Me: Should I add a blog?\n04/03/2027, 6:04 pm - Farah: Budget is Rs 27,000.\n') };
    for (let k = 0; k < 2; k++) {
      await page.locator('#status').evaluate((n) => { n.textContent = ''; });
      await page.locator('#chatfile').setInputFiles(chatFile);
      await page.locator('#status', { hasText: 'WhatsApp export loaded (removed 2 system/media line(s)).' }).waitFor({ timeout: 5000 });
    }
    ok(await page.locator('#threadbar').isVisible() && await page.locator('#tourbar').isHidden(), 'chat import shows Speaker Lock and ends the tour');
    ok(!/omitted|encrypted/.test(await page.locator('#request').inputValue()), 'system lines are not in the request');
    await overflow('index after chat import');
    const before = await page.locator('#request').inputValue();
    for (const [buffer, message] of [[Buffer.from('  \n\n'), 'No usable messages'], [Buffer.alloc(2 * 1024 * 1024 + 1, 97), 'over 2 MB']]) {
      await page.locator('#chatfile').setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer });
      await page.locator('#status', { hasText: message }).waitFor({ timeout: 5000 });
      ok(await page.locator('#request').inputValue() === before && await page.locator('#results').isVisible(), 'a rejected chat file leaves the review alone');
    }
    await page.locator('#chatfile').setInputFiles({ name: 'long.txt', mimeType: 'text/plain', buffer: Buffer.from('04/03/2027, 6:00 pm - Farah: older small talk\n'.repeat(300) + '04/03/2027, 7:00 pm - Me: Noted.\n04/03/2027, 7:01 pm - Farah: Budget is Rs 27,000.\n') });
    await page.locator('#status', { hasText: 'kept the latest 5,000 characters; skipped' }).waitFor({ timeout: 5000 });
    await overflow('index after long chat import');
    report.push(name + ' index: case file export and import checked');

    /* Saved copy on this device: a good one comes back, a damaged one is cleared without an error */
    await page.locator('#request').fill('We need a website for a florist. Budget is Rs 30,000.');
    await page.locator('#go').click(); await page.locator('#save').check();
    await page.reload();
    ok(await page.locator('#results').isVisible() && (await page.locator('#request').inputValue()).startsWith('We need a website for a florist'), 'a saved review is restored after a reload');
    for (const bad of ['{"state":{"sources":[7]},"edited":{},"text":{}}', '{"state":{"sources":["x"],"claims":[1]},"edited":{},"text":{}}', '{"state":{"sources":["x"],"claims":[]},"edited":null,"text":{}}', '{"state":', 'null']) {
      await page.evaluate((v) => localStorage.setItem('briefready', v), bad);
      await page.reload();
      ok(await page.locator('#results').isHidden() && (await page.evaluate(() => localStorage.getItem('briefready'))) === null, 'damaged saved copy is cleared: ' + bad);
    }
    report.push(name + ' index: saved copy restored; 5 damaged copies cleared without errors');

    /* Thread-Aware Speaker Lock in step 7: a "Me:" line in a pasted follow-up is shown as open and never reaches the approval link */
    await page.goto(url('index.html'));
    await page.locator('#example').click();
    await page.locator('#later').fill('[11/12/2026, 9:05 PM] Me: Should we also add a gallery or make it 8 pages?\n[11/12/2026, 9:07 PM] Ravi: Add a blog only.');
    await page.locator('#compare').click();
    ok((await page.locator('#scopeout .sc-open').count()) >= 1 && /Proposed by you in chat, not confirmed by the client/.test(await page.locator('#scopeout .sc-open').first().textContent()) && /You wrote in chat: "/.test(await page.locator('#scopeout .sc-open').first().textContent()), 'a Me: suggestion is shown as open and labelled as yours');
    ok(!/gallery|8 pages/i.test(await page.locator('#note').inputValue().then((t) => t.split('Not settled yet')[0])), 'the Change Note Added/Changed part has no Me: suggestion');
    await page.locator('#chglink').click();
    const thr = decodeURIComponent(await page.locator('#chglinkbox').inputValue());
    ok(/Blog/.test(thr) && !/gallery|8 pages/i.test(thr), 'the change approval link carries only the client line');
    report.push(name + ' index: thread-aware Speaker Lock in step 7 checked');

    /* Over-long input, repeated clicks and unmarked chat senders, typed into the real page */
    await page.goto('about:blank'); await page.goto(url('index.html'));
    await page.locator('#request').fill('A nursery school wants a small site. ' + 'z'.repeat(5100));
    ok((await page.locator('#request').inputValue()).length === 5137, 'the request box keeps the whole paste');
    await page.locator('#go').click();
    ok(/Only the first 5,000 characters were read \(trimmed 137 characters\)\./.test(await page.locator('#status').textContent()), 'long request warns: ' + await page.locator('#status').textContent());
    await overflow('index with length warning');
    /* A hedged item stays unsettled, so comparing the same message again offers Adopt again: the real route to a duplicate */
    for (let k = 0; k < 2; k++) { await page.locator('#later').fill('Maybe a photo gallery of the classrooms later.'); await page.locator('#compare').click(); await page.locator('#adopt').click(); }
    ok(/^Nothing added: this is the same message/.test(await page.locator('#status').textContent()) && (await page.locator('#sources h3').count()) === 2, 'the same change is adopted once: ' + await page.locator('#status').textContent());
    await page.locator('#reply').fill('Add a blog please.'); await page.locator('#apply').dblclick();
    ok(/Reply applied/.test(await page.locator('#status').textContent()) && (await page.locator('#sources h3').count()) === 3, 'a double click on Apply adds once and keeps its message: ' + await page.locator('#status').textContent());
    await page.locator('#reply').fill('Add a blog please.'); await page.locator('#apply').click();
    ok(/^Nothing added: this is the same message/.test(await page.locator('#status').textContent()) && (await page.locator('#sources h3').count()) === 3, 'the same reply pasted again adds nothing');
    await page.locator('#request').fill('Ravi: our nursery wants an admissions form\nAmit: we could add a fee calculator'); await page.locator('#go').click();
    ok(/Multiple speakers detected/.test(await page.locator('#threadbar').textContent()) && /Multiple speakers detected/.test(await page.locator('#quoterisk').textContent()), 'unmarked senders warn');
    await overflow('index with speaker warning');
    await page.locator('#threadbar button', { hasText: 'Amit' }).click();
    ok(!/Multiple speakers detected/.test(await page.locator('#threadbar').textContent()), 'marking a sender clears the warning');
    report.push(name + ' index: length warning, repeat guard and speaker warning checked');

    /* 60-second Guided Tour: #tourbtn, steps 1-6, Restart, Exit. Nothing may be written to the saved copy. */
    await page.goto(url('index.html'));
    ok(await page.locator('#tourbtn').isVisible() && await page.locator('#tourbar').isHidden(), 'tour button shows and the tour bar starts hidden');
    await page.locator('#tourbtn').click();
    const stepText = async () => (await page.locator('#tourstep').textContent()).trim();
    const bodyText = async () => (await page.locator('#tourtext').textContent()).replace(/\s+/g, ' ');
    ok(await page.locator('#tourbar').isVisible() && (await stepText()) === 'Step 1 of 6', 'tour opens on Step 1 of 6: ' + await stepText());
    const tb = await page.evaluate(() => {
      const bar = document.getElementById('tourbar'), row = bar.querySelector('.tourrow'), kids = [...row.children].map((e) => e.getBoundingClientRect());
      const buttons = [...row.querySelectorAll('button')].map((b) => { const r = b.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(b); return { h: r.height, right: r.right, lines: range.getClientRects().length }; });
      return { buttons, over: bar.scrollWidth - bar.clientWidth, edge: bar.getBoundingClientRect().right, rows: new Set(kids.map((r) => Math.round(r.top + r.height / 2))).size };
    });
    report.push(name + ' index: tour buttons ' + tb.buttons.map((b) => Math.round(b.h) + 'px').join(', ') + ' in ' + tb.rows + ' row(s)');
    ok(tb.buttons.length === 3 && tb.buttons.every((b) => b.h >= 43.5 && b.lines === 1 && b.right <= tb.edge), 'tour buttons are 44px, unwrapped and inside the bar: ' + JSON.stringify(tb));
    ok(tb.rows === 1 && tb.over <= 0, 'tour button row stays on one line without overflow: ' + JSON.stringify(tb));
    ok(/Speaker Lock/.test(await bodyText()) && /Unclear/.test(await bodyText()), 'tour step 1 text: ' + await bodyText());
    ok(await page.locator('#tournext').isEnabled(), 'Next is enabled on step 1');
    const tourWant = [null, null, /Dispute Stress-Test/, /conflict/i, /Approve and seal[\s\S]*Shielded/, /Tamper Spotlight/, /Scope Change Guard/];
    for (let n = 2; n <= 6; n++) {
      await page.locator('#tournext').click();
      ok((await stepText()) === 'Step ' + n + ' of 6', 'tour reaches Step ' + n + ': ' + await stepText());
      ok(tourWant[n].test(await bodyText()), 'tour step ' + n + ' text: ' + await bodyText());
      if (n === 5) {
        await page.waitForFunction(() => /Client ECDSA signature does not match this brief/.test(document.getElementById('tourtext').textContent), null, { timeout: 15000 });
        const t5 = await bodyText();
        ok(/Tamper Spotlight/.test(t5) && /Re-sealing/.test(t5) && /Client ECDSA P-256 Verified/.test(t5), 'tour step 5 shows Tamper Spotlight and the ECDSA re-seal failure: ' + t5);
      }
      await overflow('tour step ' + n);
    }
    ok(await page.locator('#tournext').isDisabled(), 'Next is disabled on step 6');
    ok(/Safe to Quote|Wait before quoting|Ready to quote/.test(await page.locator('#quoterisk').textContent()) && await page.locator('#results').isVisible(), 'the tour drives the real review on the page');
    await page.locator('#tourrestart').click();
    ok((await stepText()) === 'Step 1 of 6' && await page.locator('#tournext').isEnabled(), 'Restart returns to Step 1 with Next enabled: ' + await stepText());
    await page.locator('#tournext').click(); await page.locator('#tournext').click();
    ok((await stepText()) === 'Step 3 of 6', 'Next works again after a restart');
    ok((await page.evaluate(() => localStorage.getItem('briefready'))) === null, 'the tour never writes a saved copy');
    await page.locator('#tourexit').click();
    ok(await page.locator('#tourbar').isHidden() && await page.locator('#results').isVisible(), 'Exit hides the tour bar and keeps the demo open');
    ok(await page.evaluate(() => !document.querySelector('.tour-spot') && !document.documentElement.classList.contains('touring')), 'Exit clears the spotlight');
    await page.locator('#tourbtn').click(); await page.keyboard.press('Escape');
    ok(await page.locator('#tourbar').isHidden() || (await stepText()) === 'Step 1 of 6', 'tour can be started again');
    if (await page.locator('#tourbar').isVisible()) await page.locator('#tourexit').click();
    report.push(name + ' index: guided tour Steps 1-6, Restart and Exit checked');
    /* Phone: a WhatsApp thread with a very long link, a sealed brief and a tamper verdict, all open at once. */
    if (vp.width <= 640) {
      const small = async (label) => {
        const list = await page.evaluate(() => [...document.querySelectorAll('button, select, summary, a.btn, input:not([type=checkbox]):not([type=radio]):not([type=file]), label.check, label.choice')]
          .filter((e) => e.getClientRects().length && !e.closest('#printview') && e.getBoundingClientRect().height < 43.5).map((e) => e.id || e.textContent.slice(0, 20)));
        report.push(name + ' ' + label + ': ' + list.length + ' controls under 44px'); ok(!list.length, label + ' controls under 44px: ' + list.slice(0, 8).join(', '));
      };
      const fits = async (label) => {
        const w = await page.evaluate(() => document.documentElement.scrollWidth);
        report.push(name + ' ' + label + ': page width ' + w + 'px on a ' + vp.width + 'px screen'); ok(w <= vp.width, label + ' is ' + w + 'px wide');
      };
      const long = 'x'.repeat(300);
      await page.goto(url('index.html'));
      await page.locator('#request').fill('[10/12/2026, 9:14 PM] Bartholomew Vanderschmidt: Website like https://example.com/' + long + ' please. Budget Rs 40,000.\n[10/12/2026, 9:15 PM] Me: Add a blog ' + long + '?');
      await page.locator('#go').click();
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await page.locator('#sealsample').click(); await page.locator('#seal').click();
      if (await page.locator('#sealopen').isVisible()) { await page.locator('#sealack').check(); await page.locator('#seal').click(); }
      const sealed = await page.locator('#sealout').inputValue();
      await page.locator('#sealcheck').fill(sealed.replace('40,000', '99,000')); await page.locator('#verify').click();
      ok(await page.locator('#threadbar').isVisible() && await page.locator('#sealout').isVisible() && /Altered after sealing/.test(await page.locator('#verdict').textContent()), 'thread, seal and tamper verdict are all open');
      await fits('index with thread, seal and verdict'); await small('index with thread, seal and verdict');
      /* A chat whose sender name is too long to be read as a header, with a long link: this one widened the whole page. */
      await page.goto(url('index.html'));
      await page.locator('#request').fill('[10/12/2026, 9:14 PM] Bartholomew Vanderschmidt-Okonkwo Raghunathan: Website like https://example.com/' + long + ' please. Budget Rs 40,000\n[10/12/2026, 9:15 PM] Me: blog ' + long + '?');
      await page.locator('#go').click();
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await fits('index with a long unbroken chat'); await small('index with a long unbroken chat');
      await page.goto(url('client.html', E.shareFragment(qs, [long])));
      await fits('client with a long token'); await small('client with a long token');
    }
    await ctx.close();
  }
  await browser.close();
  console.log(report.join('\n'));
  console.log('External network requests: ' + external.length + (external.length ? '\n' + external.join('\n') : ''));
  console.log('Console errors: ' + problems.filter((p) => /console|pageerror/.test(p)).length);
  if (problems.length || external.length) { console.log('\nPROBLEMS\n' + problems.join('\n')); process.exit(1); }
  console.log('\nRender check passed.');
})().catch((e) => { console.error(e); process.exit(1); });
