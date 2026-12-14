import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { chromium } from 'playwright';

const entry = process.argv[2];
if (!entry) throw new Error('Pass the URL of the local static export.');
const origin = new URL(entry);
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') throw new Error('This check only targets a loopback static export.');
const browser = await chromium.launch();
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ acceptDownloads: false, viewport: { width, height: 900 } });
    const errors = [];
    const unexpectedRequests = [];
    page.on('download', () => errors.push('Unexpected download'));
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      const u = new URL(r.url());
      if (u.protocol === 'blob:') return;
      if (u.origin !== origin.origin || r.method() !== 'GET' || /\/api(?:\/|$)/.test(u.pathname)) unexpectedRequests.push(r.url());
    });
    await page.goto(entry);
    const opening = page.locator('[data-case-opening="finance"]');
    assert.match(await opening.innerText(), /independent risk reviewer.*€8 million shortfall/s);
    assert.match(await opening.innerText(), /€92 million.*€100 million.*30 days of stress/s);
    assert.match(await opening.innerText(), /Treasury overwrites one spreadsheet.*delay payments/s);
    assert.match(await opening.innerText(), /€100m.*€8m.*€92m.*€0m.*€110m.*€18m/s);
    assert.doesNotMatch(await opening.innerText(), /OUT-14-/);
    const propose = name => opening.getByRole('button', { name, exact: true });
    const start = await propose('€18m').boundingBox();
    assert.ok(start && start.y >= 0 && start.y + start.height <= 844, 'Briefing action fits the opening viewport');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.getByRole('heading', { name: 'Who gets paid on time?' }).isVisible(), false);
    const status = opening.getByTestId('review-finding');
    for (const [scenario, amount, feedback, count, outflows] of [
      [null, '€18m', /Withheld.*Revise the brief/s, 2, null],
      [/What if/, '€18m', /Your brief holds up/s, 2, 110],
      [/First update/, '€0m', /Your brief holds up/s, 1, 92],
    ]) {
      if (scenario) await opening.getByRole('button', { name: scenario }).press('Enter');
      assert.equal(await status.innerText(), '');
      await propose(amount).press('Enter');
      assert.equal(await status.innerText(), '', 'The recipient decides first');
      await propose('10:00 original · €100m').press('Enter');
      assert.match(await status.innerText(), /Check the source again/);
      assert.equal(await propose('Borrow €8m').count(), 0);
      const source = outflows === null ? 'Withhold update' : outflows === 110 ? '10:07 update · €110m' : '10:05 update · €92m';
      await propose(source).press('Enter');
      const record = await status.innerText();
      assert.match(record, feedback);
      assert.match(record, /Source check passed.*10:00 meeting’s €8m gap/s);
      if (outflows === null) assert.match(record, /newest email.*Treasury analyst.*Escalate the conflict to Treasury/s);
      else assert.match(record, /Reopen the review.*Independent liquidity risk/s);
      await opening.getByText('Inspect the recommended handoff').press('Enter');
      const handoff = opening.getByTestId('treasury-handoff');
      await handoff.getByText('Trace each source').click();
      assert.equal(await handoff.locator('li').count(), 2 + count);
      const evidence = await handoff.innerText();
      assert.match(evidence, /OUT-14-v1 · 100m outflows/);
      if (outflows === null) assert.match(evidence, /No supported estimate/);
      else assert.ok(evidence.includes(outflows + 'm outflows'));
      const funding = await opening.getByRole('region', { name: 'Test a borrowing amount' }).innerText();
      if (outflows === null) assert.match(funding, /Risk withheld the update.*€8m meeting estimate/s);
      else assert.ok(funding.includes('revised gap of €' + (outflows - 92) + 'm'));
      await propose('Borrow €8m').click();
      if (outflows === null) {
        await opening.getByText('€8m in unused borrowing').waitFor();
        await opening.getByText('€10m still uncovered').waitFor();
      }
      const pilot = propose('Pilot shared reviews');
      await pilot.click();
      await opening.getByText(/Time freed just covers/).waitFor();
      await page.getByRole('slider', { name: /Reviews per month/ }).press('ArrowRight');
      assert.equal(await pilot.getAttribute('aria-pressed'), 'false');
      await opening.getByText(/Test a harder case/).click();
      await propose('Original · OUT-14-v1').click();
      await opening.getByText(/leasing company cannot revise/).waitFor();
      await propose('Northstar Bank').click();
      await propose('Update · OUT-14-v2').click();
      await opening.getByText(/bank replaced its own schedule/).waitFor();
      assert.equal(await opening.getByText(/Supported\./).count() > 0, true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await opening.getByRole('button', { name: /Second update/ }).press('Enter');
    assert.equal(await propose('Borrow €8m').count(), 0);
    await propose('Withhold figure').press('Enter');
    await propose('Withhold update').click();
    assert.match(await status.innerText(), /Withheld.*Your brief holds up/s);
    await propose('Borrow €8m').click();
    await opening.getByText(/Technical · Replay/).click();
    const replay = opening.locator('details').filter({ has: page.getByRole('button', { name: '10:05 UTC', exact: true }) });
    const source = replay.getByRole('region', { name: 'Trace this result in code' });
    for (const [time, expected, trace] of [
      ['10:00 UTC', /92% coverage/, /2 of 4.*OUT-14-v1.*below-line/s],
      ['10:05 UTC', /100% coverage/, /3 of 4.*OUT-14-v2.*at-or-above/s],
      ['10:07 UTC', /Withheld · competing revisions/, /4 of 4.*conflicting-revisions.*needs-evidence/s],
    ]) {
      await propose(time).click();
      assert.match(await replay.innerText(), expected);
      assert.match(await source.innerText(), trace);
    }
    const repository = 'https://github.com/SafetyMP/Financial-Digital-Twin-Compliance';
    const paths = [
      'apps/governance-console/src/lib/funding-brief.ts',
      'apps/governance-console/src/lib/liquidity-correction.ts',
      'apps/governance-console/formal/LiquidityCorrection.lean',
      'apps/governance-console/src/lib/liquidity-correction.generated.ts',
      'apps/governance-console/src/lib/funding-brief.test.ts',
      'apps/governance-console/src/lib/treasury-review.ts',
      'apps/governance-live/src/lib/gateway.ts',
      'services/alert-service/internal/store/reviews.go',
      'services/alert-service/internal/store/reviews_test.go',
    ];
    for (const path of paths) await access(new URL('../' + path, import.meta.url));
    const links = source.getByRole('link');
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(node => node.href)),
      [repository, ...paths.map(path => repository + '/blob/main/' + path)]);
    assert.ok(await links.evaluateAll(nodes => nodes.every(node => node.target === '_blank'
      && node.relList.contains('noopener') && node.relList.contains('noreferrer'))));
    await propose('10:00 UTC').click();
    await propose('Investigation queue').press('Enter');
    const queue = opening.getByRole('region',{name:'Investigation queue'});
    const selected = queue.getByRole('region',{name:'Selected alert'});
    assert.match(await selected.innerText(), /Linked audit ledger record.*OBS-1042.*Chain not verified/s);
    await propose('Missing reference 1').click();
    assert.match(await selected.innerText(), /GOV-1041.*No entry to request/s);
    assert.equal(await propose('Escalate with comparison').count(), 0);
    await propose('All alerts 3').click();
    await queue.getByRole('button',{name:/GOV-1040/}).click();
    assert.match(await selected.innerText(), /Audit index only/);
    await propose('Escalate for evidence').click();
    await propose('Treasury schedules 1').click();
    await propose('Escalate with comparison').press('Enter');
    await propose('Escalated 2').click();
    await propose('Latest handoffs 1').click();
    assert.match(await selected.getByRole('status').innerText(), /Escalated.*Withhold the update.*Treasury analyst/s);
    await queue.evaluate(e=>e.scrollIntoView({block:'start'}));
    for (const url of await queue.getByRole('link').evaluateAll(nodes=>nodes.map(a=>a.href))) {
      assert.ok(url.startsWith(repository + '/blob/main/'));
      await access(new URL('../' + url.slice((repository + '/blob/main/').length), import.meta.url));
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await propose('Acknowledge receipt').press('Enter');
    assert.match(await selected.getByRole('status').innerText(), /Acknowledged.*No current handoff/s);
    assert.match(await selected.innerText(), /Review history · 2.*Latest.*Acknowledged.*Earlier.*Treasury analyst/s);
    await propose('Latest handoffs 0').click();
    assert.match(await queue.innerText(), /No matching alerts/);
    await propose('Reset queue').click();
    assert.match(await selected.innerText(), /Review history · 0/);
    assert.equal(await propose('Escalated 0').count(),1);
    await propose('Explore the platform').press('Enter');
    const explorer = opening.getByRole('region', { name: 'Platform explorer' });
    const feature = explorer.getByRole('combobox', { name: 'Explore a feature' });
    await propose('Reserve + $40m line').click();
    assert.match(await explorer.getByRole('status').innerText(), /09:30.*1 missed.*Closing cash .20m/s);
    let total = 0;
    for (const area of ['Review tools', 'Event pipeline', 'Decisions and audit', 'Analysis and operations']) {
      await propose(area).click();
      for (const value of await feature.locator('option').evaluateAll(nodes => nodes.map(node => node.value))) {
        await feature.selectOption(value);
        const result = explorer.getByRole('status');
        const first = await result.innerText();
        await explorer.getByRole('group', {name:'Compare examples'}).getByRole('button').last().press('Enter');
        assert.notEqual(await result.innerText(), first, value);
        const refs = await explorer.getByRole('link').evaluateAll(nodes => nodes.map(node => [node.href, node.target, node.rel]));
        assert.ok(refs.length >= 4);
        for (const [url, target, rel] of refs) {
          assert.ok(url.startsWith(repository + '/blob/main/'));
          assert.deepEqual([target, rel], ['_blank', 'noopener noreferrer']);
          await access(new URL('../' + url.slice((repository + '/blob/main/').length), import.meta.url));
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        total++;
      }
    }
    assert.equal(total, 20);
    await propose('Evidence cutoff').click();
    assert.match(await replay.innerText(), /92% coverage/);
    await propose('Return to the briefing').click();
    assert.equal(await propose('Borrow €8m').getAttribute('aria-pressed'), 'true');
    await opening.getByText(/Technical · Replay/).click();
    assert.match(await replay.innerText(), /Withheld · competing revisions/);
    if (process.env.CORRECTION_AXE_PATH) {
      await page.addScriptTag({ path: process.env.CORRECTION_AXE_PATH });
      const report = await page.evaluate(() => window.axe.run('[data-case-opening="finance"]', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
      assert.deepEqual(report.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
    }
    assert.equal(page.url(), entry);
    assert.equal(await page.locator('#correction-brief, #payments-desk').count(), 0);
    assert.equal(await page.locator('main a').count(), 1 + await links.count());
    const lesson = opening.getByRole('link', { name: /SafetyMP · What the CFO knew/ });
    assert.equal(await lesson.getAttribute('href'), 'https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/finance.md');
    assert.equal(await lesson.getAttribute('target'), '_blank');
    assert.equal(await lesson.getAttribute('rel'), 'noopener noreferrer');
    await opening.getByText('Inspect the recommended handoff').click();
    await opening.getByText('Trace each source').click();
    assert.match(await opening.innerText(), /OUT-14-v2B/);
    assert.equal(page.url(), entry);
    const back = page.getByRole('link', { name: 'Back to CFO briefing' });
    await page.goto(entry + '#correction-brief');
    await back.waitFor();
    assert.equal(await opening.count(), 0);
    assert.match(await page.getByRole('heading', { level: 1 }).innerText(), /Training archive/);
    const exercise = page.getByRole('region', { name: 'The CFO’s follow-up' });
    assert.equal(await exercise.getByText('Recommended brief', { exact: true }).count(), 0);
    await exercise.getByRole('button', { name: 'Open Treasury packet' }).press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'What would you tell the CFO?');
    await exercise.getByRole('radio', { name: 'Replace the original alert' }).check();
    await exercise.getByRole('button', { name: 'Check my recommendation' }).press('Enter');
    const outcome = exercise.getByRole('region', { name: 'Recommended brief' });
    await outcome.waitFor();
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Recommended brief');
    assert.match(await outcome.innerText(), /Reopen the review/);
    assert.match(await outcome.innerText(), /92%.*100%/s);
    assert.match(await outcome.innerText(), /not rewrite/i);
    assert.match(await outcome.innerText(), /erase what the CFO knew/i);
    const sourceDetails = outcome.getByText('Review the Treasury records');
    assert.equal(await outcome.getByText(/92m in 30-day outflows/).isVisible(), false);
    await sourceDetails.click();
    assert.equal(await outcome.getByText(/92m in 30-day outflows/).isVisible(), true);
    const readBrief = outcome.getByText('Read the draft briefing note');
    await readBrief.click();
    const note = await readBrief.locator('..').innerText();
    assert.match(note, /SYNTHETIC.*GOV-1042/);
    assert.match(note, /10:00 UTC.*92%.*OUT-14-v1/);
    assert.match(note, /10:10 UTC.*100%.*OUT-14-v2/);
    assert.match(note, /Not a funding instruction/);
    const pilot = outcome.getByText('What would make a pilot worthwhile?', { exact: true });
    await pilot.click();
    assert.match(await outcome.innerText(), /versioned worksheet/i);
    await page.getByText('Open the USD payment replay', { exact: true }).click();
    assert.equal(await page.getByRole('heading', { name: 'Who gets paid on time?' }).isVisible(), true);
    await exercise.getByLabel('Treasury packet').selectOption('conflict');
    assert.equal(await outcome.count(), 0);
    await exercise.getByRole('button', { name: 'Open Treasury packet' }).click();
    await exercise.getByRole('radio', { name: 'Ask Treasury to resolve the evidence' }).check();
    await exercise.getByRole('button', { name: 'Check my recommendation' }).click();
    assert.match(await outcome.innerText(), /No supported update/);
    assert.match(await outcome.innerText(), /competing revisions/i);
    const receiver = outcome.getByRole('region', { name: 'Take the next reviewer’s seat' });
    await receiver.getByRole('button', { name: 'OUT-14-v2', exact: true }).click();
    assert.match(await receiver.innerText(), /Check the source again/);
    await receiver.getByRole('button', { name: 'Withhold the update', exact: true }).click();
    assert.match(await receiver.innerText(), /Supported\./);
    await receiver.getByText('Trace each source').click();
    const handoff = await receiver.getByTestId('treasury-handoff').innerText();
    assert.match(handoff, /Fictional exercise.*OUT-14-v2.*OUT-14-v2B.*Treasury analyst/s);
    await readBrief.click();
    const updatedNote = await readBrief.locator('..').innerText();
    assert.match(updatedNote, /10:10 UTC: No supported estimate/);
    assert.doesNotMatch(updatedNote, /10:10 UTC: 100%/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.CORRECTION_AXE_PATH) {
      await page.addScriptTag({ path: process.env.CORRECTION_AXE_PATH });
      const report = await page.evaluate(() => window.axe.run('#correction-brief', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
      assert.deepEqual(report.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), []);
    }
    if (process.env.CORRECTION_SCREENSHOT_DIR) await exercise.screenshot({ path: `${process.env.CORRECTION_SCREENSHOT_DIR}/brief-${width}.png` });
    await exercise.getByRole('button', { name: 'Try this packet again' }).click();
    assert.equal(await outcome.count(), 0);
    await page.getByRole('link', { name: 'Open the technical guide', exact: true }).click();
    await page.waitForURL(url => url.pathname === `${origin.pathname}workspace/`);
    await page.getByRole('link', { name: /GitHub repository/i }).waitFor();
    assert.equal(await page.locator('a[href^="https://github.com/"]:not([target="_blank"])').count(), 0);
    await back.click();
    await opening.waitFor();
    assert.equal(page.url(), entry);
    await page.goto(`${entry}#correction-brief`);
    assert.match(await exercise.innerText(), /Northstar Bank.*€92 million.*€100 million.*funding/s);
    await page.goto(`${entry}#payments-desk`);
    await page.getByRole('heading', { name: 'Who gets paid on time?' }).waitFor({ timeout: 3000 });
    const desk = page.locator('#payments-desk');
    assert.match(await desk.innerText(), /payments desk.*\$30 million.*\$40 million by 09:30/s);
    await desk.getByRole('button', { name: 'Release at 09:10' }).press('Enter');
    await desk.getByText('The clearinghouse had to wait for funding.', { exact: false }).waitFor({ timeout: 3000 });
    await desk.getByRole('button', { name: 'Hold until 10:00' }).press('Enter');
    await desk.getByText('The clearinghouse received its payment on time.', { exact: false }).waitFor({ timeout: 3000 });
    await page.goto(entry + '#handoff-title');
    await page.getByText('What is behind Northstar’s liquidity alert?', { exact: true }).waitFor();
    await back.click();
    await opening.waitFor();
    assert.equal(page.url(), entry);
    assert.equal(await page.locator('#correction-brief, #payments-desk').count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(unexpectedRequests, []);
    await page.close();
  }
  console.log('Funding brief: keyboard start/focus, feedback, live scoped comparison, inline handoff, CFO choice, evidence cutoff, packet reset, mobile, investigation history, technical trace and 20 platform features passed. No API or external requests.');
} finally {
  await browser.close();
}
